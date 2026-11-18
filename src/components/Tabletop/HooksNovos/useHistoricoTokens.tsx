import { useCallback, useEffect, useRef } from 'react';
import { useDesfazerRefazer } from '../useDesfazerRefazer';

// Tipos temporários (substituir quando os tipos reais estiverem disponíveis)
type Token = any;

interface HistoricoTokensProps {
  isMaster: boolean;
  socket: any;
  tabletopId: string;
  tokensState: Token[];
  tokensRef: { current: Token[] };
  despacharUI: (action: any) => void;
  setTokensDirect: React.Dispatch<React.SetStateAction<Token[]>>;
  atualizarToken: (tokenId: string, dados: any, expectedUpdatedAt?: string) => Promise<any>;
  emitirTokenMoved: (tokenId: string, dados: any) => void;
  emitirTokenCreated: (token: Token) => void;
  emitirTokenDeleted: (tokenId: string) => void;
  emitirTokenVisibilityChanged: (tokenId: string, oculto: boolean) => void;
  emitirTokenLockChanged: (tokenId: string, bloqueado: boolean) => void;
  emitirTokenInverted: (tokenId: string, invertido: boolean) => void;
  emitirTokenZIndexChanged: (tokenId: string, zIndex: number) => void;

}

const assinatura = (tokens: Token[]) => JSON.stringify(tokens.map(({ updatedAt, ...resto }: any) => resto));

export function useHistoricoTokens({
  isMaster,
  socket,
  tabletopId,
  tokensState,
  tokensRef,
  despacharUI,
  setTokensDirect,
  atualizarToken,
  emitirTokenMoved,
  emitirTokenCreated,
  emitirTokenDeleted,
  emitirTokenVisibilityChanged,
  emitirTokenLockChanged,
  emitirTokenInverted,
  emitirTokenZIndexChanged
}: HistoricoTokensProps) {
  const {
    state: tokensHistorico,
    push: pushTokensHistory,
    undo: undoTokens,
    redo: redoTokens,
    canUndo: canUndoTokens,
    canRedo: canRedoTokens,
    setStateDirect: setTokensHistoricoDirect,
    resetHistory: resetTokensHistorico
  } = useDesfazerRefazer<Token[]>([]);

  const ignorarProximoPushRef = useRef<boolean>(false);
  const ultimoEstadoRef = useRef<Token[]>([]);
  const emOperacaoRef = useRef<boolean>(false);
  const estadoInicialArrastoRef = useRef<Token[] | null>(null);
  const emCapturaArrastoRef = useRef<boolean>(false);
  const pendingMutationsRef = useRef<Map<string, Promise<any>>>(new Map());

  useEffect(() => {
    if (tokensState.length > 0 && tokensHistorico.length === 0) {
      const tokensOrdenados = [...tokensState].sort(
        (a, b) => (a.zIndex || 0) - (b.zIndex || 0)
      );
      resetTokensHistorico(tokensOrdenados);
      ultimoEstadoRef.current = tokensOrdenados;
    }
  }, [tokensState, tokensHistorico, setTokensHistoricoDirect]);

  const aplicarEstadoLocal = useCallback((novoTokens: Token[]) => {
    emOperacaoRef.current = true;
    setTokensDirect(novoTokens);
    ultimoEstadoRef.current = novoTokens;
  }, [setTokensDirect]);

  // Os mapas visibilidadeTokens/tokensBloqueados no estadoUI são fontes paralelas
  // de verdade usadas por computeScreenInfo e isTokenBlocked. Restaurar só o array
  // de tokens no undo/redo não basta — precisamos reconstruir os mapas a partir
  // do snapshot restaurado, senão o canvas continua lendo o estado antigo.
  const sincronizarMapasUI = useCallback((tokens: Token[]) => {
    despacharUI({ type: 'SYNC_BLOQUEADOS_FROM_TOKENS', payload: tokens });
    despacharUI({ type: 'SYNC_VISIBILIDADE_FROM_TOKENS', payload: tokens });
  }, [despacharUI]);

  const sincronizarMudancasComSocket = useCallback((estadoAnterior: Token[], estadoNovo: Token[]) => {
    if (!socket?.connected || !isMaster) return;

    estadoNovo.forEach((tokenNovo: Token) => {
      const tokenAntigo = estadoAnterior.find(t => t.id === tokenNovo.id);
      if (!tokenAntigo) {
        emitirTokenCreated(tokenNovo);
      } else {
        if (tokenNovo.x !== tokenAntigo.x || tokenNovo.y !== tokenAntigo.y) {
          emitirTokenMoved(tokenNovo.id, { x: tokenNovo.x, y: tokenNovo.y });
        }
        if (tokenNovo.escala !== tokenAntigo.escala) {
          emitirTokenMoved(tokenNovo.id, { escala: tokenNovo.escala });
        }
        if (tokenNovo.oculto !== tokenAntigo.oculto) {
          emitirTokenVisibilityChanged(tokenNovo.id, tokenNovo.oculto);
        }
        if (tokenNovo.bloqueado !== tokenAntigo.bloqueado) {
          emitirTokenLockChanged(tokenNovo.id, tokenNovo.bloqueado);
        }
        if (tokenNovo.invertido !== tokenAntigo.invertido) {
          emitirTokenInverted(tokenNovo.id, tokenNovo.invertido);
        }
        if (tokenNovo.zIndex !== tokenAntigo.zIndex) {
          emitirTokenZIndexChanged(tokenNovo.id, tokenNovo.zIndex);
        }
      }
    });

    estadoAnterior.forEach((tokenAntigo: Token) => {
      const tokenNovo = estadoNovo.find(t => t.id === tokenAntigo.id);
      if (!tokenNovo) {
        emitirTokenDeleted(tokenAntigo.id);
      }
    });
  }, [socket, isMaster, emitirTokenMoved, emitirTokenCreated, emitirTokenDeleted,
    emitirTokenVisibilityChanged, emitirTokenLockChanged, emitirTokenInverted, emitirTokenZIndexChanged]);

  const handleUndo = useCallback(() => {
    console.log("[DEBUG] handleUndo chamado");
    if (!isMaster || !canUndoTokens) return null;

    const estadoAnterior = undoTokens();
    console.log('[DEBUG] handleUndo, estadoAnterior length:', estadoAnterior?.length, 'tokensRef length:', tokensRef.current.length);
    if (estadoAnterior) {
      const estadoAtual = tokensRef.current;
      ignorarProximoPushRef.current = true;
      emOperacaoRef.current = true;

      aplicarEstadoLocal(estadoAnterior);
      sincronizarMapasUI(estadoAnterior);
      sincronizarMudancasComSocket(estadoAtual, estadoAnterior);

      return estadoAnterior;
    }
    return null;
  }, [isMaster, canUndoTokens, undoTokens, aplicarEstadoLocal, sincronizarMapasUI, tokensRef, sincronizarMudancasComSocket]);

  const handleRedo = useCallback(() => {
    if (!isMaster || !canRedoTokens) return null;

    const proximoEstado = redoTokens();
    if (proximoEstado) {
      const estadoAtual = tokensRef.current;
      ignorarProximoPushRef.current = true;
      emOperacaoRef.current = true;

      aplicarEstadoLocal(proximoEstado);
      sincronizarMapasUI(proximoEstado);
      sincronizarMudancasComSocket(estadoAtual, proximoEstado);

      return proximoEstado;
    }
    return null;
  }, [isMaster, canRedoTokens, redoTokens, aplicarEstadoLocal, sincronizarMapasUI, tokensRef, sincronizarMudancasComSocket]);

  const iniciarCapturaArrasto = useCallback(() => {
    const estadoAtual = tokensRef.current;
    console.log("[DEBUG] iniciarCapturaArrasto tokensRef.length:", estadoAtual.length, "ultimoEstadoRef:", ultimoEstadoRef.current.length);
    if (!isMaster) return;
    emCapturaArrastoRef.current = true;
    estadoInicialArrastoRef.current = [...estadoAtual];

    if (assinatura(estadoAtual) !== assinatura(ultimoEstadoRef.current)) {
      console.log('[DEBUG] pushTokensHistory, tokensRef length:', estadoAtual.length);
      pushTokensHistory(estadoAtual);
      ultimoEstadoRef.current = estadoAtual;
    }
  }, [isMaster, tokensRef, pushTokensHistory]);

  const finalizarCapturaArrasto = useCallback(() => {
    const estadoAtual = tokensRef.current;
    console.log("[DEBUG] finalizarCapturaArrasto tokensRef.length:", estadoAtual.length, "estadoInicialArrastoRef:", estadoInicialArrastoRef.current?.length);
    emCapturaArrastoRef.current = false;
    if (!isMaster || !estadoInicialArrastoRef.current) return;

    if (assinatura(estadoAtual) !== assinatura(estadoInicialArrastoRef.current)) {
      pushTokensHistory(estadoAtual);
      ultimoEstadoRef.current = estadoAtual;
    }

    estadoInicialArrastoRef.current = null;
  }, [isMaster, tokensRef, pushTokensHistory]);

  const capturarAcaoDiscreta = useCallback((descricao = 'Ação') => {
    const estadoAtual = tokensRef.current;
    console.log("[DEBUG] capturarAcaoDiscreta:", descricao, 'tokensRef.length:', estadoAtual.length);
    if (!isMaster || emCapturaArrastoRef.current) return;

    if (assinatura(estadoAtual) !== assinatura(ultimoEstadoRef.current)) {
      pushTokensHistory(estadoAtual);
      ultimoEstadoRef.current = estadoAtual;
    }
  }, [isMaster, tokensRef, pushTokensHistory]);

  const atualizarTokenComHistorico = useCallback(async (tokenId: string, dados: any, hint?: string) => {
    if (typeof tokenId === 'string' && tokenId.startsWith('temp-')) {
      return { ok: true, data: null };
    }

    const prevPromise = pendingMutationsRef.current.get(tokenId) ?? Promise.resolve();

    const nextPromise = prevPromise.then(async () => {
      // Lê updatedAt FRESCO do ref no momento da execução.
      // Se uma mutação anterior deste mesmo token bumpou a versão,
      // já pegamos a nova — sem race condition.
      const currentToken = tokensRef.current.find(
        (t: Token) => t.id === tokenId || t.tokenId === tokenId
      );
      const doRef = currentToken?.updatedAt;
      // Usa a versao mais nova entre o estado e a confirmada pelo chamador.
      const expectedUpdatedAt =
        hint && (!doRef || new Date(hint).getTime() > new Date(doRef).getTime())
          ? hint
          : doRef;

      const resultado = await atualizarToken(tokenId, dados, expectedUpdatedAt);

      if (resultado?.ok) {
        if (resultado.data?.updatedAt) {
          setTokensDirect((prev: Token[]) => prev.map((t: Token) =>
            (t.id === tokenId || t.tokenId === tokenId)
              ? { ...t, updatedAt: resultado.data.updatedAt }
              : t
          ));
        }
        capturarAcaoDiscreta('Atualização de token');
      } else if (resultado?.code === 'STALE_WRITE' && resultado.current) {
        // Versão do servidor diverge: aplica o estado real.
        // A próxima mutação da fila já vai ler esse updatedAt fresco.
        setTokensDirect((prev: Token[]) => prev.map((t: Token) =>
          (t.id === tokenId || t.tokenId === tokenId)
            ? { ...t, ...resultado.current }
            : t
        ));
      }

      return resultado;
    }).finally(() => {
      if (pendingMutationsRef.current.get(tokenId) === nextPromise) {
        pendingMutationsRef.current.delete(tokenId);
      }
    });

    pendingMutationsRef.current.set(tokenId, nextPromise);
    return nextPromise;
  }, [tokensRef, atualizarToken, setTokensDirect, capturarAcaoDiscreta]);

  const emitirTokenMovedComHistorico = useCallback((tokenId: string, dados: any) => {
    if (typeof tokenId === 'string' && tokenId.startsWith('temp-')) return;
    emitirTokenMoved(tokenId, dados);
  }, [emitirTokenMoved]);

  const emitirTokenCreatedComHistorico = useCallback((token: Token) => {
    emitirTokenCreated(token);
    capturarAcaoDiscreta('Criação de token');
  }, [emitirTokenCreated, capturarAcaoDiscreta]);

  const emitirTokenDeletedComHistorico = useCallback((tokenId: string) => {
    if (typeof tokenId === 'string' && tokenId.startsWith('temp-')) return;
    emitirTokenDeleted(tokenId);
    capturarAcaoDiscreta('Exclusão de token');
  }, [emitirTokenDeleted, capturarAcaoDiscreta]);

  const emitirTokenVisibilityChangedComHistorico = useCallback((tokenId: string, oculto: boolean) => {
    if (typeof tokenId === 'string' && tokenId.startsWith('temp-')) return;
    emitirTokenVisibilityChanged(tokenId, oculto);
    capturarAcaoDiscreta(`Visibilidade alterada: ${oculto ? 'oculto' : 'visível'}`);
  }, [emitirTokenVisibilityChanged, capturarAcaoDiscreta]);

  const emitirTokenLockChangedComHistorico = useCallback((tokenId: string, bloqueado: boolean) => {
    if (typeof tokenId === 'string' && tokenId.startsWith('temp-')) return;
    emitirTokenLockChanged(tokenId, bloqueado);
    capturarAcaoDiscreta(`Bloqueio alterado: ${bloqueado ? 'bloqueado' : 'desbloqueado'}`);
  }, [emitirTokenLockChanged, capturarAcaoDiscreta]);

  const emitirTokenInvertedComHistorico = useCallback((tokenId: string, invertido: boolean) => {
    if (typeof tokenId === 'string' && tokenId.startsWith('temp-')) return;
    emitirTokenInverted(tokenId, invertido);
    capturarAcaoDiscreta(`Inversao alterada: ${invertido ? 'invertido' : 'normal'}`);
  }, [emitirTokenInverted, capturarAcaoDiscreta]);

  const emitirTokenZIndexChangedComHistorico = useCallback((tokenId: string, zIndex: number) => {
    if (typeof tokenId === 'string' && tokenId.startsWith('temp-')) return;
    emitirTokenZIndexChanged(tokenId, zIndex);
    capturarAcaoDiscreta('Z-index alterado');
  }, [emitirTokenZIndexChanged, capturarAcaoDiscreta]);

  const limparHistorico = useCallback(() => {
    setTokensHistoricoDirect([]);
    ultimoEstadoRef.current = [];
  }, [setTokensHistoricoDirect]);

  return {
    tokensHistorico,
    canUndo: canUndoTokens,
    canRedo: canRedoTokens,
    handleUndo,
    handleRedo,
    capturarAcao: capturarAcaoDiscreta,
    iniciarCapturaArrasto,
    finalizarCapturaArrasto,
    limparHistorico,
    atualizarToken: atualizarTokenComHistorico,
    emitirTokenMoved: emitirTokenMovedComHistorico,
    emitirTokenCreated: emitirTokenCreatedComHistorico,
    emitirTokenDeleted: emitirTokenDeletedComHistorico,
    emitirTokenVisibilityChanged: emitirTokenVisibilityChangedComHistorico,
    emitirTokenLockChanged: emitirTokenLockChangedComHistorico,
    emitirTokenInverted: emitirTokenInvertedComHistorico,
    emitirTokenZIndexChanged: emitirTokenZIndexChangedComHistorico,
    _ignorarProximoPushRef: ignorarProximoPushRef,
    _emOperacaoRef: emOperacaoRef
  };
}