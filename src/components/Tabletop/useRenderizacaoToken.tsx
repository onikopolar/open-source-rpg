import { useCallback } from "react";
import { worldToScreen } from "./ConstantesMesa";
import { anguloRotacaoCanvas } from "./useRotacaoToken";

// Tipos locais temporários (substituir quando os módulos reais forem convertidos)
type Token = any;
type TokenComInfo = {
  indice: number;
  id: string;
  posicaoTela: { x: number; y: number };
  tamanhoTela: { larguraTela: number; alturaTela: number };
  imageBase64?: string | null;
  imageUrl?: string;
  nome: string;
  oculto: boolean;
  bloqueado: boolean;
  zIndex?: number;
  rotacao?: number;
  invertido?: boolean;
  tipo: string;
  [key: string]: any;
};
type ItemTela = TokenComInfo & { tipo: string };

interface RenderizacaoProps {
  uiState: any;
  imageCache: React.MutableRefObject<Map<string, HTMLImageElement>>;
  getCanvasContext: () => CanvasRenderingContext2D | null;
  scheduleRender: () => void;
  desenharFallbackToken: (context: CanvasRenderingContext2D, x: number, y: number, zoom: number, nome: string) => void;
  desenharBordaDeArrasto: (context: CanvasRenderingContext2D, x: number, y: number, largura: number, altura: number, nome: string, cor?: string) => void;
  desenharSelecao: (...args: any[]) => void;
  getDisplayPosition?: (tokenId: string) => { x: number; y: number } | null;
}

export function useRenderizacaoToken(
  uiState: any,
  imageCache: React.MutableRefObject<Map<string, HTMLImageElement>>,
  getCanvasContext: () => CanvasRenderingContext2D | null,
  scheduleRender: () => void,
  desenharFallbackToken: (context: CanvasRenderingContext2D, x: number, y: number, zoom: number, nome: string) => void,
  desenharBordaDeArrasto: (context: CanvasRenderingContext2D, x: number, y: number, largura: number, altura: number, nome: string, cor?: string) => void,
  desenharSelecao: (...args: any[]) => void,
  getDisplayPosition?: (tokenId: string) => { x: number; y: number } | null
) {
  // Função local para desenhar fallback e retornar false
  const desenharFallback = useCallback(
    (context: CanvasRenderingContext2D, x: number, y: number, token: TokenComInfo): boolean => {
      desenharFallbackToken(context, x, y, uiState.zoom, token.nome);
      return false;
    },
    [uiState.zoom, desenharFallbackToken]
  );

  const drawSingleToken = useCallback(
    (token: TokenComInfo, context: CanvasRenderingContext2D, displayOverride: { x: number; y: number } | null): boolean => {
      const imagemUrl = token.imageBase64 || token.imageUrl;

      // Se houver override de posição (interpolação), converte de mundo para tela
      const { x: screenX, y: screenY } = displayOverride
        ? worldToScreen(displayOverride.x, displayOverride.y, uiState.zoom, uiState.position)
        : { x: token.posicaoTela.x, y: token.posicaoTela.y };

      if (!imagemUrl) {
        return desenharFallback(context, screenX, screenY, token);
      }

      let img = imageCache.current.get(token.id);

      // Se a imagem já falhou anteriormente, usa fallback
      if (img && (img as any)._failed) {
        return desenharFallback(context, screenX, screenY, token);
      }

      // Se a imagem ainda não foi carregada, cria e registra callbacks
      if (!img) {
        img = new Image();
        img.onload = () => {
          scheduleRender();
        };
        img.onerror = () => {
          (img as any)._failed = true; // marca como falha para não tentar novamente
        };
        img.src = imagemUrl;
        imageCache.current.set(token.id, img);

        return desenharFallback(context, screenX, screenY, token);
      }

      // Se a imagem está carregando ou não tem dimensões, usa fallback
      if (!img.complete || img.naturalWidth === 0) {
        return desenharFallback(context, screenX, screenY, token);
      }

      // Aplica transparência se o token estiver oculto
      if (token.oculto) {
        context.globalAlpha = 0.3;
      }

      const largura = token.tamanhoTela.larguraTela;
      const altura = token.tamanhoTela.alturaTela;

      try {
        const precisaTransformar = token.invertido || (token.rotacao && token.rotacao !== 0);

        if (precisaTransformar) {
          context.save();
          context.translate(screenX + largura / 2, screenY + altura / 2);

          if (token.invertido) context.scale(-1, 1);
          if (token.rotacao && token.rotacao !== 0) {
            context.rotate(anguloRotacaoCanvas(token.rotacao, 'token'));
          }

          context.translate(-largura / 2, -altura / 2);
          context.drawImage(img, 0, 0, largura, altura);
          context.restore();
        } else {
          context.drawImage(img, screenX, screenY, largura, altura);
        }
      } catch (error) {
        // Em caso de erro no draw, desenha fallback
        return desenharFallback(context, screenX, screenY, token);
      }

      context.globalAlpha = 1.0;
      return true;
    },
    [uiState.zoom, uiState.position, scheduleRender, desenharFallbackToken, desenharFallback, imageCache, worldToScreen]
  );

  const drawTokenWithCache = useCallback(
    (token: TokenComInfo, indice: number, context: CanvasRenderingContext2D | null, displayOverride: { x: number; y: number } | null): void => {
      if (!context) {
        context = getCanvasContext();
        if (!context) return;
      }

      drawSingleToken(token, context, displayOverride);

      // Se este token está sendo arrastado localmente, desenha borda com nome do usuário
      if (uiState.tokenSendoArrastado?.indice === indice) {
        const nomeUsuario = uiState.ui.usuarioInteragindo;
        if (nomeUsuario) {
          desenharBordaDeArrasto(
            context,
            token.posicaoTela.x,
            token.posicaoTela.y,
            token.tamanhoTela.larguraTela,
            token.tamanhoTela.alturaTela,
            nomeUsuario
          );
        }
      }
    },
    [uiState, getCanvasContext, drawSingleToken, desenharBordaDeArrasto]
  );

  const renderizarTokens = useCallback(
    (contexto: CanvasRenderingContext2D | null, todosItens: ItemTela[], tokensInfo: TokenComInfo[], isMaster: boolean): void => {
      if (!contexto) return;

      // Ordena itens: tokens primeiro, depois névoa; dentro dos tokens, por zIndex
      const ordenado = [...todosItens].sort((a, b) => {
        if (a.tipo !== 'token' && b.tipo !== 'token') return 0;
        if (a.tipo !== 'token') return 1;
        if (b.tipo !== 'token') return -1;
        return (a.zIndex || 0) - (b.zIndex || 0);
      });

      for (const item of ordenado) {
        if (item.tipo !== 'token') continue;
        if (!isMaster && item.oculto) continue;

        const displayOverride = getDisplayPosition ? getDisplayPosition(item.id) : null;
        drawTokenWithCache(item, item.indice, contexto, displayOverride);
      }
    },
    [drawTokenWithCache, getDisplayPosition]
  );

  return {
    drawTokenWithCache,
    renderizarTokens
  };
}