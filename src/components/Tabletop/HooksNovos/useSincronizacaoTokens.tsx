import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getCorSheet } from '../../TabletopDesign';

// Tipos temporários (substituir quando os tipos reais estiverem disponíveis)
type Token = any;
type TokenUpdateData = { id: string; [key: string]: any };
type UIUpdateAction = { type: string; payload?: any };

interface SincronizacaoTokensProps {
  socket: any; // substituir por tipo do socket quando definido
  tabletopId: string;
  isMaster: boolean;
  sheetId: string | null;
  playerName: string | null;
  tokensLocalRef: React.MutableRefObject<Token[]>;
  onTokenUpdate?: (data: any, transform: (prev: Token[]) => Token[]) => void;
  onUIUpdate?: (action: UIUpdateAction) => void;
  onAnimateTarget?: (tokenId: string, x: number, y: number, snap?: boolean) => void;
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
}: SincronizacaoTokensProps) {
  const [arrastosRemotos, setArrastosRemotos] = useState<{ [tokenId: string]: any }>({});
  const arrastosRemotosRef = useRef<{ [tokenId: string]: any }>({});
  const userId = socket?.id;

  useEffect(() => {
    arrastosRemotosRef.current = arrastosRemotos;
  }, [arrastosRemotos]);

  const emitirEvento = useCallback(
    (evento: string, dados: any) => {
      if (!socket || !socket.connected) return;
      socket.emit(`tabletop:${evento}`, dados);
    },
    [socket]
  );

  const emitirSelecao = useCallback(
    (tokenId: string) => {
      const nomeUsuario = isMaster ? 'Mestre' : playerName || `Player ${sheetId}`;
      const cor = getCorSheet(sheetId);
      emitirEvento('tokenSelected', {
        tabletopId,
        tokenId,
        userId,
        nome: nomeUsuario,
        color: cor,
        sheetId,
      });
    },
    [socket, tabletopId, isMaster, sheetId, playerName, emitirEvento, userId]
  );

  const emitirDeselecao = useCallback(
    (tokenId: string) => {
      emitirEvento('tokenDeselected', { tabletopId, tokenId, userId });
    },
    [socket, tabletopId, emitirEvento, userId]
  );

  const emitirDragStart = useCallback(
    (tokenId: string) => {
      const nomeUsuario = isMaster ? 'Mestre' : playerName || `Player ${sheetId}`;
      emitirEvento('tokenDragStart', {
        tabletopId,
        tokenId,
        userId,
        nome: nomeUsuario,
        sheetId,
      });
    },
    [socket, tabletopId, isMaster, sheetId, playerName, emitirEvento, userId]
  );

  const emitirDragEnd = useCallback(
    (tokenId: string) => {
      emitirEvento('tokenDragEnd', { tabletopId, tokenId, userId });
    },
    [socket, tabletopId, emitirEvento, userId]
  );

  const emitirTokenMoved = useCallback(
    (tokenId: string, dados: any) => {
      emitirEvento('tokenMoved', { tabletopId, id: tokenId, userId, ...dados });
    },
    [socket, tabletopId, emitirEvento, userId]
  );

  const emitirTokenCreated = useCallback(
    (token: Token) => {
      if (!socket || !socket.connected) return;
      const { imageBase64, ...tokenSemBase64 } = token;
      emitirEvento('tokenCreated', { tabletopId, ...tokenSemBase64, userId });
    },
    [socket, tabletopId, emitirEvento, userId]
  );

  const emitirTokenDeleted = useCallback(
    (tokenId: string) => {
      emitirEvento('tokenDeleted', { tabletopId, id: tokenId, userId });
    },
    [socket, tabletopId, emitirEvento, userId]
  );

  const emitirTokenVisibilityChanged = useCallback(
    (tokenId: string, oculto: boolean) => {
      emitirEvento('tokenVisibilityChanged', { tabletopId, id: tokenId, oculto, userId });
    },
    [socket, tabletopId, emitirEvento, userId]
  );

  const emitirTokenLockChanged = useCallback(
    (tokenId: string, bloqueado: boolean) => {
      emitirEvento('tokenLockChanged', { tabletopId, id: tokenId, bloqueado, userId });
    },
    [socket, tabletopId, emitirEvento, userId]
  );

  const emitirTokenInverted = useCallback(
    (tokenId: string, invertido: boolean) => {
      emitirEvento('tokenInverted', { tabletopId, id: tokenId, invertido, userId });
    },
    [socket, tabletopId, emitirEvento, userId]
  );

  const emitirTokenZIndexChanged = useCallback(
    (tokenId: string, zIndex: number) => {
      emitirEvento('tokenUpdated', { tabletopId, id: tokenId, zIndex, userId });
    },
    [socket, tabletopId, emitirEvento, userId]
  );

  useEffect(() => {
    if (!socket) return;

    const joinRoom = () => {
      socket.emit('tabletop:join', { tabletopId });
    };

    if (!socket.connected) {
      socket.on('connect', joinRoom);
      socket.on('reconnect', joinRoom);
      return;
    }

    joinRoom();

    socket.on('reconnect', joinRoom);

    return () => {
      socket.off('connect', joinRoom);
      socket.off('reconnect', joinRoom);
    };
  }, [tabletopId, socket]);

  useEffect(() => {
    if (!socket) return;

    const handleTokenUpdated = (data: TokenUpdateData) => {
      if (data.userId === userId) return;

      const sendoArrastadoRemotamente = !!arrastosRemotosRef.current[data.id];

      if (onAnimateTarget && data.x !== undefined && data.y !== undefined) {
        if (sendoArrastadoRemotamente) {
          onAnimateTarget(data.id, data.x, data.y, true);
        } else {
          onAnimateTarget(data.id, data.x, data.y);
        }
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
          onUIUpdate({
            type: 'SET_TOKEN_VISIBILITY',
            payload: { tokenId: data.id, oculto: data.oculto },
          });
        }
        if (data.bloqueado !== undefined) {
          onUIUpdate({
            type: 'SET_TOKEN_BLOCK',
            payload: { tokenId: data.id, bloqueado: data.bloqueado },
          });
        }
        if (data.invertido !== undefined) {
          onUIUpdate({
            type: 'SET_TOKEN_INVERT',
            payload: { tokenId: data.id, invertido: data.invertido },
          });
        }
      }
    };

    const handleTokenCreated = (data: TokenUpdateData) => {
      if (data.userId === userId) return;

      if (tokensLocalRef?.current && tokensLocalRef.current.some((t) => t.id === data.id)) {
        return;
      }

      if (onTokenUpdate) {
        onTokenUpdate(data, (prev) => {
          const novos = [...prev, data];
          return novos;
        });
      }
    };

    const handleTokenDeleted = (data: { id: string; userId?: string }) => {
      if (data.userId === userId) return;

      if (onTokenUpdate) {
        onTokenUpdate(data, (prev) => prev.filter((t) => t.id !== data.id));
      }
    };

    const handleTokenDragStart = (data: { tokenId: string; nome: string; sheetId?: string; userId?: string }) => {
      if (data.userId === userId) return;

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
      if (data.userId === userId) return;

      setArrastosRemotos((prev) => {
        const newState = { ...prev };
        delete newState[data.tokenId];
        return newState;
      });
    };

    const handleTokensMoved = (data: { userId?: string; tokens?: { id: string; x: number; y: number }[] }) => {
      if (data.userId === userId) return;

      if (onAnimateTarget && data.tokens) {
        data.tokens.forEach(({ id, x, y }) => {
          if (x !== undefined && y !== undefined) {
            onAnimateTarget(id, x, y);
          }
        });
      }

      if (onTokenUpdate && data.tokens) {
        onTokenUpdate(data, (prev) => {
          const novos = [...prev];
          data.tokens?.forEach(({ id, x, y }) => {
            const index = novos.findIndex((t) => t.id === id);
            if (index !== -1) {
              novos[index] = { ...novos[index], x, y };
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
  }, [socket, onTokenUpdate, onUIUpdate, tokensLocalRef, userId, onAnimateTarget]);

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