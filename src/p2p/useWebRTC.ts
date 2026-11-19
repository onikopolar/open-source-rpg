// src/p2p/useWebRTC.ts
// Hook React para integração do sistema P2P WebRTC.
//
// Uso típico:
//   const webrtc = useWebRTC({ socket, tabletopId });
//   webrtc.sendAssetToAll(assetId, blob, metadata);
//
// Arquitetura:
//   SignalingService → Socket.io (relay de ofertas/respostas/ICE)
//   PeerManager       → RTCPeerConnection por peer
//   AssetTransfer     → DataChannel + chunking de arquivos

import { useEffect, useRef, useCallback, useState } from 'react';
import type { Socket } from 'socket.io-client';
import {
  SignalingService,
  PeerManager,
  AssetTransfer,
} from './index';
import type {
  AssetMetadata,
  AssetReceivedCallback,
  ProgressCallback,
  WebRTCConfig,
} from './types';

export interface UseWebRTCOptions {
  socket: Socket | null;
  /** Se fornecido, gerencia peers automaticamente na sala */
  tabletopId?: string;
  /** Configuração WebRTC (STUN servers, chunk size, etc.) */
  config?: Partial<WebRTCConfig>;
  /** Callback quando um asset é recebido completamente */
  onAssetReceived?: AssetReceivedCallback;
  /** Callback de progresso de transferência */
  onProgress?: ProgressCallback;
  /** Callback quando peers conectam/desconectam */
  onPeersChanged?: (peers: string[]) => void;
}

export interface UseWebRTCReturn {
  /** Envia um asset para um peer específico */
  sendAssetTo: (
    peerId: string,
    assetId: string,
    blob: Blob,
    metadata: AssetMetadata
  ) => Promise<void>;

  /** Envia um asset para todos os peers conectados */
  sendAssetToAll: (
    assetId: string,
    blob: Blob,
    metadata: AssetMetadata
  ) => Promise<void>;

  /** Lista de peers conectados */
  connectedPeers: string[];

  /** Conecta manualmente a um peer (se não usar tabletopId) */
  connectTo: (peerId: string) => Promise<void>;

  /** Desconecta de um peer */
  disconnect: (peerId: string) => void;

  /** Desconecta de todos os peers */
  disconnectAll: () => void;

  /** Se o WebRTC está pronto */
  isReady: boolean;
}

export function useWebRTC(options: UseWebRTCOptions): UseWebRTCReturn {
  const {
    socket,
    tabletopId,
    config,
    onAssetReceived,
    onProgress,
    onPeersChanged,
  } = options;

  const signalingRef = useRef<SignalingService | null>(null);
  const peerManagerRef = useRef<PeerManager | null>(null);
  const assetTransferRef = useRef<AssetTransfer | null>(null);
  const connectedPeersRef = useRef<Set<string>>(new Set());
  const pendingConnectionsRef = useRef<Set<string>>(new Set());

  const [isReady, setIsReady] = useState(false);
  const [connectedPeers, setConnectedPeers] = useState<string[]>([]);

  // ─── Inicialização ─────────────────────────────────────

  useEffect(() => {
    if (!socket) return;

    const userId = socket.id;
    if (!userId) {
      // Socket ainda não conectado — espera
      const onConnect = () => {
        initWebRTC(socket, socket.id!);
      };
      socket.once('connect', onConnect);
      return () => {
        socket.off('connect', onConnect);
      };
    }

    initWebRTC(socket, userId);

    return () => {
      // Cleanup
      peerManagerRef.current?.disconnectAll();
      assetTransferRef.current?.cancelAll();
      signalingRef.current?.unregisterHandlers();
      signalingRef.current = null;
      peerManagerRef.current = null;
      assetTransferRef.current = null;
      setIsReady(false);
    };
  }, [socket?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function initWebRTC(socket: Socket, userId: string): void {
    const signaling = new SignalingService(socket);
    signalingRef.current = signaling;

    const assetTransfer = new AssetTransfer();
    assetTransferRef.current = assetTransfer;

    if (onProgress) {
      // Repassa direto: o consumidor decide o que fazer com o progresso.
      // Sem estado local de transfers (ninguém lia, e o `new Map(prev)`
      // por chunk seria churn de CPU no dia em que passassem um callback).
      assetTransfer.setOnProgress(onProgress);
    }

    if (onAssetReceived) {
      assetTransfer.setOnAssetReceived(onAssetReceived);
    }

    const peerManager = new PeerManager(signaling, userId, {
      onPeerConnected: (peerId) => {
        connectedPeersRef.current.add(peerId);
        const peers = Array.from(connectedPeersRef.current);
        setConnectedPeers(peers);
        onPeersChanged?.(peers);
      },
      onPeerDisconnected: (peerId) => {
        // Libera os buffers de chunk pendentes desse peer. Sem isso,
        // um transfer interrompido pela queda do peer ficaria no
        // `AssetTransfer` para sempre.
        assetTransfer.cancelPeer(peerId);
        connectedPeersRef.current.delete(peerId);
        pendingConnectionsRef.current.delete(peerId);
        const peers = Array.from(connectedPeersRef.current);
        setConnectedPeers(peers);
        onPeersChanged?.(peers);
      },
      onDataChannel: (peerId, channel) => {
        // Redireciona mensagens do DataChannel para o AssetTransfer
        // Passa o próprio channel como sender de ACKs
        channel.onmessage = (event) => {
          assetTransfer.handleMessage(peerId, event, (msg: string) => {
            if (channel.readyState === 'open') {
              channel.send(msg);
            }
          });
        };
      },
      onError: (peerId, error) => {
        console.error(`[useWebRTC] Peer ${peerId} error:`, error);
        // DataChannel error não é recuperável: descarta os transfers
        // pendentes desse peer junto com a conexão.
        assetTransfer.cancelPeer(peerId);
        connectedPeersRef.current.delete(peerId);
        pendingConnectionsRef.current.delete(peerId);
        const peers = Array.from(connectedPeersRef.current);
        setConnectedPeers(peers);
        onPeersChanged?.(peers);
      },
    }, config);
    peerManagerRef.current = peerManager;

    setIsReady(true);
  }

  // ─── Gerenciamento de peers na sala ────────────────────

  useEffect(() => {
    if (!socket || !tabletopId || !isReady) return;

    // Detecta peers na sala e conecta automaticamente
    const handleUserJoined = (data: { userId: string }) => {
      if (data.userId !== socket.id) {
        connectIfNew(data.userId);
      }
    };

    const handleRoomUsers = (data: { userIds: string[] }) => {
      for (const userId of data.userIds) {
        if (userId !== socket.id) {
          connectIfNew(userId);
        }
      }
    };

    // Peer saiu da sala: limpa imediatamente em vez de esperar
    // o timeout de ICE (~30s). Dispara em `disconnecting` no servidor.
    const handleUserLeft = (data: { userId: string }) => {
      if (data.userId === socket.id) return;
      peerManagerRef.current?.disconnect(data.userId);
      assetTransferRef.current?.cancelPeer(data.userId);
      connectedPeersRef.current.delete(data.userId);
      pendingConnectionsRef.current.delete(data.userId);
      setConnectedPeers(Array.from(connectedPeersRef.current));
    };

    // connectionStateRecovery preserva socket.id: o efeito de
    // [socket?.id] não re-roda e o P2P local fica dessincronizado
    // dos peers que nos derrubaram via webrtc:user-left. Resync
    // explícito, idempotente (connectIfNew/connectTo já são).
    const resyncOnRecovery = () => {
      if (!socket.recovered) return;
      connectedPeersRef.current.clear();
      socket.emit('webrtc:get-users', { tabletopId });
    };

    // Solicita lista de usuários na sala
    socket.emit('webrtc:get-users', { tabletopId });

    socket.on('webrtc:user-joined', handleUserJoined);
    socket.on('webrtc:room-users', handleRoomUsers);
    socket.on('webrtc:user-left', handleUserLeft);
    socket.on('connect', resyncOnRecovery);

    return () => {
      socket.off('webrtc:user-joined', handleUserJoined);
      socket.off('webrtc:room-users', handleRoomUsers);
      socket.off('webrtc:user-left', handleUserLeft);
      socket.off('connect', resyncOnRecovery);
    };
  }, [socket, tabletopId, isReady]);

  async function connectIfNew(peerId: string): Promise<void> {
    if (
      connectedPeersRef.current.has(peerId) ||
      pendingConnectionsRef.current.has(peerId)
    ) {
      return;
    }

    pendingConnectionsRef.current.add(peerId);
    try {
      await peerManagerRef.current?.connectTo(peerId);
    } catch (err) {
      console.warn(`[useWebRTC] Failed to connect to ${peerId}:`, err);
    } finally {
      pendingConnectionsRef.current.delete(peerId);
    }
  }

  // ─── API de envio ──────────────────────────────────────

  const sendAssetTo = useCallback(
    async (
      peerId: string,
      assetId: string,
      blob: Blob,
      metadata: AssetMetadata
    ): Promise<void> => {
      const channel = peerManagerRef.current?.getChannel(peerId);
      if (!channel || channel.readyState !== 'open') {
        // Tenta conectar primeiro
        const newChannel = await peerManagerRef.current?.connectTo(peerId);
        if (!newChannel) {
          throw new Error(`Cannot connect to peer ${peerId}`);
        }
        // Espera o channel abrir. `addEventListener` com `once` em vez
        // de `newChannel.onopen =` para não sobrescrever o handler que
        // `setupDataChannel` registrou (que dispara onPeerConnected).
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(
            () => reject(new Error('Connection timeout')),
            15000
          );
          const onOpen = () => {
            clearTimeout(timeout);
            resolve();
          };
          if (newChannel.readyState === 'open') {
            clearTimeout(timeout);
            resolve();
            return;
          }
          newChannel.addEventListener('open', onOpen, { once: true });
        });
        await assetTransferRef.current?.sendAsset(
          peerId,
          newChannel,
          assetId,
          blob,
          metadata
        );
      } else {
        await assetTransferRef.current?.sendAsset(
          peerId,
          channel,
          assetId,
          blob,
          metadata
        );
      }
    },
    []
  );

  const sendAssetToAll = useCallback(
    async (
      assetId: string,
      blob: Blob,
      metadata: AssetMetadata
    ): Promise<void> => {
      const peers = Array.from(connectedPeersRef.current);
      const results = await Promise.allSettled(
        peers.map((peerId) => sendAssetTo(peerId, assetId, blob, metadata))
      );

      const failed = results.filter((r) => r.status === 'rejected');
      if (failed.length > 0) {
        console.warn(
          `[useWebRTC] Failed to send to ${failed.length}/${peers.length} peers`
        );
      }
    },
    [sendAssetTo]
  );

  const connectTo = useCallback(async (peerId: string) => {
    await peerManagerRef.current?.connectTo(peerId);
  }, []);

  const disconnect = useCallback((peerId: string) => {
    peerManagerRef.current?.disconnect(peerId);
    assetTransferRef.current?.cancelPeer(peerId);
    connectedPeersRef.current.delete(peerId);
    setConnectedPeers(Array.from(connectedPeersRef.current));
  }, []);

  const disconnectAll = useCallback(() => {
    peerManagerRef.current?.disconnectAll();
    assetTransferRef.current?.cancelAll();
    connectedPeersRef.current.clear();
    setConnectedPeers([]);
  }, []);

  return {
    sendAssetTo,
    sendAssetToAll,
    connectedPeers,
    connectTo,
    disconnect,
    disconnectAll,
    isReady,
  };
}