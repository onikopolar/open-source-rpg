import { useEffect, useRef, useState } from 'react';
import DragDropSystem from '../../../utils/DragDropSystem';

// Tipos temporários
type Token = any; // substituir pelo tipo real quando disponível
type DadosJson = {
  tipo?: string;
  id?: string;
  nome?: string;
  imageUrl?: string;
  imagemUrl?: string;
  imageBase64?: string;
  imagemBase64?: string;
  parentId?: string;
  larguraOriginal?: number;
  alturaOriginal?: number;
  mimeType?: string;
  [key: string]: any;
};

interface DragDropTokenProps {
  isMaster: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  setModalTokenAberto: React.Dispatch<React.SetStateAction<boolean>>;
  criarToken: (token: any) => Promise<Token | null>;
  telaParaMundo: (mouseX: number, mouseY: number) => { x: number; y: number };
  emitirTokenCreated: (token: Token) => void;
  socket: any;
  onTokenCreated?: (token: Token) => void;
  onTokenImageReady?: (tokenId: string, imageSource: string) => void;
}

export function useDragDropToken({
  isMaster,
  containerRef,
  setModalTokenAberto,
  criarToken,
  telaParaMundo,
  emitirTokenCreated,
  socket,
  onTokenCreated,
  onTokenImageReady,
}: DragDropTokenProps) {
  const setupDoneRef = useRef<boolean>(false);
  const callbacksRef = useRef({
    criarToken,
    telaParaMundo,
    emitirTokenCreated,
    onTokenCreated,
    onTokenImageReady,
    setModalTokenAberto,
  });

  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (el !== containerEl) {
      setContainerEl(el);
    }
  });

  callbacksRef.current = {
    criarToken,
    telaParaMundo,
    emitirTokenCreated,
    onTokenCreated,
    onTokenImageReady,
    setModalTokenAberto,
  };

  useEffect(() => {
    if (!isMaster) return;
    if (!containerEl) return;
    if (setupDoneRef.current) return;

    const container = containerEl;

    DragDropSystem.connectListeners(container);
    DragDropSystem.registerZone('TabletopGrid', container, {
      onJsonDrop: async (dados: DadosJson, event: DragEvent) => {
        const cb = callbacksRef.current;

        if (dados.tipo !== 'token') return;

        cb.setModalTokenAberto(false);

        const rect = container.getBoundingClientRect();
        const mouseX = event.clientX - rect.left;
        const mouseY = event.clientY - rect.top;
        const mundo = cb.telaParaMundo(mouseX, mouseY);

        const imageUrl = dados.imageUrl || dados.imagemUrl || null;
        const imageBase64 = dados.imageBase64 || dados.imagemBase64 || null;

        const parentIdFinal = dados.parentId || dados.id || null;

        const novoToken: any = {
          tokenId: `${dados.id}-${Date.now()}`,
          nome: dados.nome || 'Token',
          x: mundo.x - (dados.larguraOriginal || 50) / 2,
          y: mundo.y - (dados.alturaOriginal || 50) / 2,
          escala: 1.0,
          larguraOriginal: dados.larguraOriginal || 50,
          alturaOriginal: dados.alturaOriginal || 50,
          invertido: false,
          oculto: false,
          bloqueado: false,
          imageUrl,
          imageBase64,
          mimeType: dados.mimeType || null,
          parentId: parentIdFinal,
        };

        const tokenCriado = await cb.criarToken(novoToken);

        if (tokenCriado) {
          if (cb.onTokenCreated) cb.onTokenCreated(tokenCriado);
          const sourceParaP2P = imageBase64 || imageUrl;
          if (cb.onTokenImageReady && sourceParaP2P) {
            cb.onTokenImageReady(tokenCriado.id || tokenCriado.tokenId, sourceParaP2P);
          }
          if (socket?.connected) cb.emitirTokenCreated(tokenCriado);
        }
      },
    });

    setupDoneRef.current = true;

    return () => {
      DragDropSystem.disconnectListeners(container);
      DragDropSystem.unregisterZone('TabletopGrid');
      setupDoneRef.current = false;
    };
  }, [isMaster, containerEl, socket]);
}