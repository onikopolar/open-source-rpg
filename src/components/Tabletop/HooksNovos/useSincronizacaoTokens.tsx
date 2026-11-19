import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getCorSheet } from '../../TabletopDesign';

// Tipos temporários (substituir quando os tipos reais estiverem disponíveis)
type Token = any;
type TokenUpdateData = { id: string;[key: string]: any };
type UIUpdateAction = { type: string; payload?: any };

interface SincronizacaoTokensProps {
  socket: any;
  tabletopId: string;
  isMaster: boolean;
  sheetId: string | null;
  playerName: string | null;
  tokensLocalRef: React.MutableRefObject<Token[]>;
  onTokenUpdate?: (data: any, transform: (prev: Token[]) => Token[]) => void;
  onUIUpdate?: (action: UIUpdateAction) => void;
  onAnimateTarget?: (tokenId: string, x: number, y: number, snap?: boolean) => void;
  onStateSnapshot?: (state: { tokens: any[]; nevoa?: any[]; serverTime?: string }) => void;
}

export function useSincronizacaoTokens({
  socket,
  tabletopId,
  isMaster,
  sheetId,
  playerName,
  tokensLocalRef,
  onTokenUpdate,
  onUIUpdate,
  onAnimateTarget,
  onStateSnapshot,
}: SincronizacaoTokensProps) {
  const [arrastosRemotos, setArrastosRemotos] = useState<{ [tokenId: string]: any }>({});
  const arrastosRemotosRef = useRef<{ [tokenId: string]: any }>({});
  const userId = socket?.id;
  const arrastosTsRef = useRef<Record<string, number>>({});

  useEffect(() => {
    arrastosRemotosRef.current = arrastosRemotos;
  }, [arrastosRemotos]);

  // Rede de seguranca: se o DragEnd se perder (queda, aba fechada), a aura
  // some sozinha apos 15s sem nenhum sinal de movimento do token.
  useEffect(() => {
    const LIMITE_MS = 15000;
    const timer = setInterval(() => {
      const agora = Date.now();
      const velhos = Object.keys(arrastosRemotosRef.current).filter(
        (id) => agora - (arrastosTsRef.current[id] ?? 0) > LIMITE_MS
      );
      if (velhos.length === 0) return;
      console.log('[AURA] timer derrubou', velhos.map((id) => id.slice(-6) + ' idade=' + (Date.now() - (arrastosTsRef.current[id] ?? 0)) + 'ms'));
      setArrastosRemotos((prev) => {
        const novo = { ...prev };
        velhos.forEach((id) => {
          delete novo[id];
          delete arrastosTsRef.current[id];
        });
        return novo;
      });
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  const emitirEvento = useCallback(
    (evento: string, dados: any) => {
      if (!socket || !socket.connected) return;
      if (evento === 'tokenMoved') {
        const w: any = window;
        const t = performance.now();
        const g = t - (w.__emitUlt ?? t);
        w.__emitUlt = t;
        if (g > 90 || (g > 0 && g < 15)) console.log('[EMIT-GAP]', Math.round(g) + 'ms');
      }
      socket.emit(`tabletop:${evento}`, { ...dados, userId: socket.id });
    },
    [socket]
  );

  // Função local para obter nome de usuário padronizado
  const getNomeUsuario = useCallback(() => {
    return isMaster ? 'Mestre' : playerName || `Player ${sheetId}`;
  }, [isMaster, playerName, sheetId]);

  const emitirSelecao = useCallback(
    (tokenId: string) => {
      emitirEvento('tokenSelected', {
        tabletopId,
        tokenId,
        userId,
        nome: getNomeUsuario(),
        color: getCorSheet(sheetId),
        sheetId,
      });
    },
    [tabletopId, userId, getNomeUsuario, sheetId, emitirEvento]
  );

  const emitirDeselecao = useCallback(
    (tokenId: string) => {
      emitirEvento('tokenDeselected', { tabletopId, tokenId, userId });
    },
    [tabletopId, userId, emitirEvento]
  );

  const emitirDragStart = useCallback(
    (tokenId: string) => {
      emitirEvento('tokenDragStart', {
        tabletopId,
        tokenId,
        userId,
        nome: getNomeUsuario(),
        sheetId,
      });
    },
    [tabletopId, userId, getNomeUsuario, sheetId, emitirEvento]
  );

  const emitirDragEnd = useCallback(
    (tokenId: string) => {
      emitirEvento('tokenDragEnd', { tabletopId, tokenId, userId });
    },
    [tabletopId, userId, emitirEvento]
  );

  const emitirTokenMoved = useCallback(
    (tokenId: string, dados: any) => {
      emitirEvento('tokenMoved', { tabletopId, id: tokenId, userId, ...dados });
    },
    [tabletopId, userId, emitirEvento]
  );

  const emitirTokenCreated = useCallback(
    (token: Token) => {
      const { imageBase64, ...tokenSemBase64 } = token;
      emitirEvento('tokenCreated', { tabletopId, ...tokenSemBase64, userId });
    },
    [tabletopId, userId, emitirEvento]
  );

  const emitirTokenDeleted = useCallback(
    (tokenId: string) => {
      emitirEvento('tokenDeleted', { tabletopId, id: tokenId, userId });
    },
    [tabletopId, userId, emitirEvento]
  );

  const emitirTokenVisibilityChanged = useCallback(
    (tokenId: string, oculto: boolean) => {
      emitirEvento('tokenVisibilityChanged', { tabletopId, id: tokenId, oculto, userId });
    },
    [tabletopId, userId, emitirEvento]
  );

  const emitirTokenLockChanged = useCallback(
    (tokenId: string, bloqueado: boolean) => {
      emitirEvento('tokenLockChanged', { tabletopId, id: tokenId, bloqueado, userId });
    },
    [tabletopId, userId, emitirEvento]
  );

  const emitirTokenInverted = useCallback(
    (tokenId: string, invertido: boolean) => {
      emitirEvento('tokenInverted', { tabletopId, id: tokenId, invertido, userId });
    },
    [tabletopId, userId, emitirEvento]
  );

  const emitirTokenZIndexChanged = useCallback(
    (tokenId: string, zIndex: number) => {
      emitirEvento('tokenUpdated', { tabletopId, id: tokenId, zIndex, userId });
    },
    [tabletopId, userId, emitirEvento]
  );

  useEffect(() => {
    if (!socket) return;

    const joinRoom = () => {
      socket.emit('tabletop:join', { tabletopId });
    };

    // O evento 'connect' no Socket.IO v4 dispara tanto no mount inicial
    // quanto em TODA reconexão (o antigo 'reconnect' foi removido na v4).
    // Registrar sempre garante que o servidor reenviará o snapshot de estado
    // (tabletop:state) quando o jogador voltar de uma queda de rede.
    socket.on('connect', joinRoom);

    // Se já estava conectado no momento da montagem, faz o join imediato.
    if (socket.connected) {
      joinRoom();
    }

    return () => {
      socket.off('connect', joinRoom);
    };
  }, [socket, tabletopId]);

  // Função para ignorar eventos do próprio usuário
  const deveIgnorarEvento = useCallback((data: any) => {
    const atual = socket?.id;
    return !!atual && data.userId === atual;
  }, [socket]);

  useEffect(() => {
    if (!socket) return;

    const handleTokenUpdated = (data: TokenUpdateData) => {
      if (deveIgnorarEvento(data)) return;
      if (data.x !== undefined) {
        const w: any = window;
        const agoraGap = performance.now();
        const ult = (w.__gapUlt = w.__gapUlt || {});
        const gap = agoraGap - (ult[data.id] ?? agoraGap);
        ult[data.id] = agoraGap;
        if (gap > 90 || (gap > 0 && gap < 15)) console.log('[GAP]', Math.round(gap) + 'ms');
      }

      const sendoArrastadoRemotamente = !!arrastosRemotosRef.current[data.id];
      if (sendoArrastadoRemotamente) arrastosTsRef.current[data.id] = Date.now();

      if (onAnimateTarget && data.x !== undefined && data.y !== undefined) {
        onAnimateTarget(data.id, data.x, data.y);
      }

      if (onTokenUpdate) {
        onTokenUpdate(data, (prev) => {
          const index = prev.findIndex((t) => t.id === data.id);
          if (index === -1) return prev;
          const novos = [...prev];
          novos[index] = { ...novos[index], ...data };
          return novos;
        });
      }

      if (onUIUpdate) {
        if (data.oculto !== undefined) {
          onUIUpdate({ type: 'SET_TOKEN_VISIBILITY', payload: { tokenId: data.id, oculto: data.oculto } });
        }
        if (data.bloqueado !== undefined) {
          onUIUpdate({ type: 'SET_TOKEN_BLOCK', payload: { tokenId: data.id, bloqueado: data.bloqueado } });
        }
        if (data.invertido !== undefined) {
          onUIUpdate({ type: 'SET_TOKEN_INVERT', payload: { tokenId: data.id, invertido: data.invertido } });
        }
      }
    };

    const handleTokenCreated = (data: TokenUpdateData) => {
      if (deveIgnorarEvento(data)) return;

      if (tokensLocalRef?.current && tokensLocalRef.current.some((t) => t.id === data.id)) {
        return;
      }

      if (onTokenUpdate) {
        onTokenUpdate(data, (prev) => [...prev, data]);
      }
    };

    const handleTokenDeleted = (data: { id: string; userId?: string }) => {
      if (deveIgnorarEvento(data)) return;

      if (onTokenUpdate) {
        onTokenUpdate(data, (prev) => prev.filter((t) => t.id !== data.id));
      }
    };

    const handleTokenDragStart = (data: { tokenId: string; nome: string; sheetId?: string; userId?: string }) => {
      if (deveIgnorarEvento(data)) return;

      arrastosTsRef.current[data.tokenId] = Date.now();
      setArrastosRemotos((prev) => ({
        ...prev,
        [data.tokenId]: {
          nome: data.nome,
          cor: getCorSheet(data.sheetId),
          userId: data.userId,
        },
      }));
    };

    const handleTokenDragEnd = (data: { tokenId: string; userId?: string }) => {
      console.log('[AURA] DragEnd recebido', data.tokenId.slice(-6), 'de', data.userId, new Date().toISOString().slice(11, 23));
      if (deveIgnorarEvento(data)) return;

      setArrastosRemotos((prev) => {
        const atual = prev[data.tokenId];
        if (!atual) return prev;
        // Fim de arrasto de OUTRO jogador nao derruba a aura de quem segue arrastando.
        if (atual.userId && data.userId && atual.userId !== data.userId) return prev;
        delete arrastosTsRef.current[data.tokenId];
        const newState = { ...prev };
        delete newState[data.tokenId];
        return newState;
      });
    };

    const handleTokensMoved = (data: { userId?: string; tokens?: { id: string; x: number; y: number; escala?: number }[] }) => {
      if (deveIgnorarEvento(data)) return;

      if (onAnimateTarget && data.tokens) {
        data.tokens.forEach(({ id, x, y }) => {
          if (arrastosRemotosRef.current[id]) arrastosTsRef.current[id] = Date.now();
          if (x !== undefined && y !== undefined) {
            onAnimateTarget(id, x, y);
          }
        });
      }

      if (onTokenUpdate && data.tokens) {
        onTokenUpdate(data, (prev) => {
          const novos = [...prev];
          data.tokens?.forEach(({ id, x, y, escala }) => {
            const index = novos.findIndex((t) => t.id === id);
            if (index !== -1) {
              novos[index] = escala !== undefined
                ? { ...novos[index], x, y, escala }
                : { ...novos[index], x, y };
            }
          });
          return novos;
        });
      }
    };

    socket.on('tabletop:tokenUpdated', handleTokenUpdated);
    socket.on('tabletop:tokensMoved', handleTokensMoved);
    socket.on('tabletop:tokenCreated', handleTokenCreated);
    socket.on('tabletop:tokenDeleted', handleTokenDeleted);
    socket.on('tabletop:tokenDragStart', handleTokenDragStart);
    socket.on('tabletop:tokenDragEnd', handleTokenDragEnd);

    return () => {
      socket.off('tabletop:tokenUpdated', handleTokenUpdated);
      socket.off('tabletop:tokensMoved', handleTokensMoved);
      socket.off('tabletop:tokenCreated', handleTokenCreated);
      socket.off('tabletop:tokenDeleted', handleTokenDeleted);
      socket.off('tabletop:tokenDragStart', handleTokenDragStart);
      socket.off('tabletop:tokenDragEnd', handleTokenDragEnd);
    };
  }, [socket, onTokenUpdate, onUIUpdate, tokensLocalRef, userId, onAnimateTarget, deveIgnorarEvento]);


  // Snapshot de estado vindo do servidor (tabletop:state).
  // Emitido pelo socket-server em todo `tabletop:join` (e sob demanda via
  // `tabletop:request-state`). Aqui só repassamos ao consumidor — a aplicação
  // real (substituir tokensLocal, guarda de drag em andamento) é
  // responsabilidade do caller via onStateSnapshot.
  useEffect(() => {
    if (!socket || !onStateSnapshot) return;

    const handler = (state: any) => {
      if (!state || !Array.isArray(state.tokens)) return;
      onStateSnapshot(state);
    };

    socket.on('tabletop:state', handler);
    return () => socket.off('tabletop:state', handler);
  }, [socket, onStateSnapshot]);


  return {
    arrastosRemotos,
    emitirSelecao,
    emitirDeselecao,
    emitirDragStart,
    emitirDragEnd,
    emitirTokenMoved,
    emitirTokenCreated,
    emitirTokenDeleted,
    emitirTokenVisibilityChanged,
    emitirTokenLockChanged,
    emitirTokenInverted,
    emitirTokenZIndexChanged,
  };
}