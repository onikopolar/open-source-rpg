import { useEffect, useCallback, useRef, useState } from 'react';
import DragDropSystem from '../../../utils/DragDropSystem';

const MAX_DIMENSION = 800;

type TokenCriado = any; // substituir pelo tipo real quando disponível
type PosicaoTela = { clientX: number; clientY: number };

interface ImageDropPasteProps {
  isMaster: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  criarToken: (token: any) => Promise<TokenCriado | null>;
  telaParaMundo: (mouseX: number, mouseY: number) => { x: number; y: number };
  emitirTokenCreated: (token: TokenCriado) => void;
  socket: any;
  onTokenCreated: (token: TokenCriado) => void;
  onTokenConfirmed: (tempId: string, tokenReal: TokenCriado | null) => void;
  onTokenImageReady: (tokenId: string, imageSource: string) => void;
}

function extrairNomeDoArquivo(fileName: string): string {
  const ultimoPonto = fileName.lastIndexOf('.');
  const nomeSemExtensao = ultimoPonto > 0 ? fileName.substring(0, ultimoPonto) : fileName;
  return nomeSemExtensao
    .replace(/[_\-]+/g, ' ')
    .replace(/^\d+[\s._\-]+/, '')
    .trim() || 'Token';
}

function blobParaBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Erro ao ler arquivo como base64'));
    reader.readAsDataURL(blob);
  });
}

function obterDimensoesImagem(srcUrl: string): Promise<{ largura: number; altura: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ largura: img.naturalWidth, altura: img.naturalHeight });
    img.onerror = () => reject(new Error('Erro ao carregar imagem para obter dimensoes'));
    img.src = srcUrl;
  });
}

function redimensionarSeNecessario(
  base64: string,
  largura: number,
  altura: number,
  mimeType: string
): Promise<{ base64: string; largura: number; altura: number; mimeType: string }> {
  if (largura <= MAX_DIMENSION && altura <= MAX_DIMENSION) {
    return Promise.resolve({ base64, largura, altura, mimeType });
  }

  const scale = MAX_DIMENSION / Math.max(largura, altura);
  const novaLargura = Math.round(largura * scale);
  const novaAltura = Math.round(altura * scale);

  const formatoSaida = mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const qualidade = formatoSaida === 'image/jpeg' ? 0.9 : undefined;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = novaLargura;
      canvas.height = novaAltura;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        // fallback caso não consiga contexto
        resolve({ base64, largura: novaLargura, altura: novaAltura, mimeType: formatoSaida });
        return;
      }
      ctx.drawImage(img, 0, 0, novaLargura, novaAltura);
      resolve({
        base64: canvas.toDataURL(formatoSaida, qualidade),
        largura: novaLargura,
        altura: novaAltura,
        mimeType: formatoSaida,
      });
    };
    img.onerror = () => resolve({ base64, largura: novaLargura, altura: novaAltura, mimeType: formatoSaida });
    img.src = base64;
  });
}

function base64paraBlob(base64: string): Blob {
  const parts = base64.split(',');
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
  const bytes = atob(parts[1]);
  const buffer = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    buffer[i] = bytes.charCodeAt(i);
  }
  return new Blob([buffer], { type: mime });
}

async function uploadImagem(blobOrFile: Blob | File, fileName: string = 'image.png'): Promise<string> {
  const formData = new FormData();
  // O 3º parâmetro define o nome real do arquivo no servidor
  formData.append('file', blobOrFile, fileName);
  formData.append('imagem', blobOrFile, fileName);

  const response = await fetch('/api/upload/token', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Erro ao fazer upload da imagem');
  }

  const data = await response.json();
  return data.url;
}

export function useImageDropPaste({
  isMaster,
  containerRef,
  criarToken,
  telaParaMundo,
  emitirTokenCreated,
  socket,
  onTokenCreated,
  onTokenConfirmed,
  onTokenImageReady,
}: ImageDropPasteProps) {
  const processarImagem = useCallback(async (file: Blob | File, nome: string, posicaoTela?: PosicaoTela) => {
    try {
      const blobUrl = URL.createObjectURL(file);

      // 1. Apenas LÊ a imagem e o base64, SEM fazer upload ainda
      const [dimensoes, base64Original] = await Promise.all([
        obterDimensoesImagem(blobUrl).finally(() => URL.revokeObjectURL(blobUrl)),
        blobParaBase64(file),
      ]);

      let { largura, altura } = dimensoes;
      let base64 = base64Original;
      let mimeType = file.type || 'image/png';

      // 2. Se precisar redimensionar, redimensiona o base64 primeiro
      if (largura > MAX_DIMENSION || altura > MAX_DIMENSION) {
        const redimensionada = await redimensionarSeNecessario(base64, largura, altura, mimeType);
        base64 = redimensionada.base64;
        largura = redimensionada.largura;
        altura = redimensionada.altura;
        mimeType = redimensionada.mimeType;
      }

      // 3. Só agora, com a imagem no tamanho FINAL, faz o upload ÚNICO
      const blobFinal = base64paraBlob(base64);
      const extensao = mimeType === 'image/jpeg' ? '.jpg' : '.png';
      const nomeArquivo = (nome || 'token') + extensao;
      
      const imageUrl = await uploadImagem(blobFinal, nomeArquivo).catch((e: any) => { console.error('[useImageDropPaste] upload falhou:', e?.message); return null; });
      if (!imageUrl) {
        console.error('[useImageDropPaste] sem imageUrl (upload falhou); token nao criado');
        return;
      }
      const rect = containerRef.current?.getBoundingClientRect();
      const clientX = posicaoTela?.clientX ?? (rect ? rect.left + rect.width / 2 : 400);
      const clientY = posicaoTela?.clientY ?? (rect ? rect.top + rect.height / 2 : 300);
      const mouseX = clientX - (rect?.left ?? 0);
      const mouseY = clientY - (rect?.top ?? 0);
      const mundo = telaParaMundo(mouseX, mouseY);

      const tempId = `temp-paste-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const realTokenId = `direct-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const tokenOtimista: any = {
        id: tempId,
        tokenId: tempId,
        nome: nome || null,
        x: mundo.x - largura / 2,
        y: mundo.y - altura / 2,
        escala: 1.0,
        larguraOriginal: largura,
        alturaOriginal: altura,
        invertido: false,
        oculto: false,
        bloqueado: false,
        imageUrl: imageUrl,
        mimeType: mimeType,
        parentId: '__direct__',
        zIndex: 999999,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        _otimista: true,
      };

      if (onTokenCreated) {
        onTokenCreated(tokenOtimista);
      }

      const tokenParaServidor = {
        tokenId: realTokenId,
        nome: nome || null,
        x: tokenOtimista.x,
        y: tokenOtimista.y,
        escala: 1.0,
        larguraOriginal: largura,
        alturaOriginal: altura,
        invertido: false,
        oculto: false,
        bloqueado: false,
        imageUrl: imageUrl,
        mimeType: mimeType,
        parentId: '__direct__',
      };

      const tokenCriado = await criarToken(tokenParaServidor);

      if (tokenCriado) {
        if (onTokenConfirmed) {
          onTokenConfirmed(tempId, tokenCriado);
        }

        if (onTokenImageReady) {
          onTokenImageReady(tokenCriado.id || tokenCriado.tokenId, base64 || imageUrl || '');
        }

        if (socket?.connected) {
          emitirTokenCreated(tokenCriado);
        }
      } else {
        if (onTokenConfirmed) {
          onTokenConfirmed(tempId, null);
        }
      }
    } catch (err: any) {
      console.error('[useImageDropPaste] Erro ao processar imagem:', err.message);
    }
  }, [containerRef, criarToken, telaParaMundo, emitirTokenCreated, socket, onTokenCreated, onTokenConfirmed, onTokenImageReady]);

  const processarImagemRef = useRef(processarImagem);
  processarImagemRef.current = processarImagem;
  const containerRefStable = useRef(containerRef);
  containerRefStable.current = containerRef;

  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = containerRef.current;
    if (el !== containerEl) setContainerEl(el);
  });

  useEffect(() => {
    if (!isMaster) return;
    if (!containerEl) return;

    const container = containerEl;
    DragDropSystem.connectListeners(container);
    DragDropSystem.registerZone('TabletopFileDrop', container, {
      onFileDrop: (file: File, event: DragEvent) => {
        const posicaoTela = { clientX: event.clientX, clientY: event.clientY };
        const nome = extrairNomeDoArquivo(file.name);
        processarImagemRef.current(file, nome, posicaoTela);
      }
    });

    return () => {
      DragDropSystem.unregisterZone('TabletopFileDrop');
    };
  }, [isMaster, containerEl]);

  useEffect(() => {
    if (!isMaster) return;
    if (typeof document === 'undefined') return;

    const handlePaste = async (e: ClipboardEvent) => {
      const activeEl = document.activeElement;
      const isInputFocused = activeEl && (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        (activeEl as HTMLElement).isContentEditable
      );

      if (isInputFocused) {
        return;
      }

      const container = containerRefStable.current?.current;
      if (!container) return;

      const items = e.clipboardData?.items;
      if (!items) return;

      for (const item of items) {
        if (!item.type.startsWith('image/')) continue;

        e.preventDefault();

        const blob = item.getAsFile();
        if (!blob) continue;

        const nome = '';

        const rect = container.getBoundingClientRect();
        const posicaoTela = {
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
        };

        await processarImagemRef.current(blob, nome, posicaoTela);
        break;
      }
    };

    document.addEventListener('paste', handlePaste);

    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [isMaster]);
}