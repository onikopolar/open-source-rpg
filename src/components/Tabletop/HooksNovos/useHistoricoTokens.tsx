import { useCallback, useEffect, useRef } from 'react';
import { useDesfazerRefazer } from '../useDesfazerRefazer';

// Tipos temporários (substituir quando os tipos reais estiverem disponíveis)
type Token = any;

interface HistoricoTokensProps {
  isMaster: boolean;
  socket: any;
  tabletopId: string;
  tokensState: Token[];
  setTokensDirect: (tokens: Token[]) => void;
  atualizarToken: (tokenId: string, dados: any) => Promise<any>;
  emitirTokenMoved: (tokenId: string, dados: any) => void;
  emitirTokenCreated: (token: Token) => void;
  emitirTokenDeleted: (tokenId: string) => void;
  emitirTokenVisibilityChanged: (tokenId: string, oculto: boolean) => void;
  emitirTokenLockChanged: (tokenId: string, bloqueado: boolean) => void;
  emitirTokenInverted: (tokenId: string, invertido: boolean) => void;
  emitirTokenZIndexChanged: (tokenId: string, zIndex: number) => void;
}

export function useHistoricoTokens({
  isMaster,
  socket,
  tabletopId,
  tokensState,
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
      console.log('[DEBUG] handleUndo, estadoAnterior length:', estadoAnterior?.length, 'tokensState length:', tokensState.length);
    if (estadoAnterior) {
      const estadoAtual = tokensState;
      ignorarProximoPushRef.current = true;
      emOperacaoRef.current = true;

      aplicarEstadoLocal(estadoAnterior);

      sincronizarMudancasComSocket(estadoAtual, estadoAnterior);

      return estadoAnterior;
    }
    return null;
  }, [isMaster, canUndoTokens, undoTokens, aplicarEstadoLocal, tokensState, sincronizarMudancasComSocket]);

  const handleRedo = useCallback(() => {
    if (!isMaster || !canRedoTokens) return null;

    const proximoEstado = redoTokens();
    if (proximoEstado) {
      const estadoAtual = tokensState;
      ignorarProximoPushRef.current = true;
      emOperacaoRef.current = true;

      aplicarEstadoLocal(proximoEstado);

      sincronizarMudancasComSocket(estadoAtual, proximoEstado);

      return proximoEstado;
    }
    return null;
  }, [isMaster, canRedoTokens, redoTokens, aplicarEstadoLocal, tokensState, sincronizarMudancasComSocket]);

  const iniciarCapturaArrasto = useCallback(() => {
      console.log("[DEBUG] iniciarCapturaArrasto tokensState.length:", tokensState.length, "ultimoEstadoRef:", ultimoEstadoRef.current.length);
    if (!isMaster) return;
    emCapturaArrastoRef.current = true;
    estadoInicialArrastoRef.current = [...tokensState];

    if (JSON.stringify(tokensState) !== JSON.stringify(ultimoEstadoRef.current)) {
      console.log('[DEBUG] pushTokensHistory, tokensState length:', tokensState.length);
      pushTokensHistory(tokensState);
      ultimoEstadoRef.current = tokensState;
    }
  }, [isMaster, tokensState, pushTokensHistory]);

  const finalizarCapturaArrasto = useCallback(() => {
      console.log("[DEBUG] finalizarCapturaArrasto tokensState.length:", tokensState.length, "estadoInicialArrastoRef:", estadoInicialArrastoRef.current?.length);
    emCapturaArrastoRef.current = false;
    if (!isMaster || !estadoInicialArrastoRef.current) return;

    if (JSON.stringify(tokensState) !== JSON.stringify(estadoInicialArrastoRef.current)) {
      pushTokensHistory(tokensState);
      ultimoEstadoRef.current = tokensState;
    }

    estadoInicialArrastoRef.current = null;
  }, [isMaster, tokensState, pushTokensHistory]);

  const capturarAcaoDiscreta = useCallback((descricao = 'Ação') => {
      console.log("[DEBUG] capturarAcaoDiscreta:", descricao);
    if (!isMaster || emCapturaArrastoRef.current) return;

    if (JSON.stringify(tokensState) !== JSON.stringify(ultimoEstadoRef.current)) {
      pushTokensHistory(tokensState);
      ultimoEstadoRef.current = tokensState;
    }
  }, [isMaster, tokensState, pushTokensHistory]);

  const atualizarTokenComHistorico = useCallback(async (tokenId: string, dados: any) => {
    if (typeof tokenId === 'string' && tokenId.startsWith('temp-')) return null;
    const resultado = await atualizarToken(tokenId, dados);
    capturarAcaoDiscreta('Atualização de token');
    return resultado;
  }, [atualizarToken, capturarAcaoDiscreta]);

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