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

export function useRenderizacaoToken(
  uiState: any,
  imageCache: React.MutableRefObject<Map<string, HTMLImageElement>>,
  getCanvasContext: () => CanvasRenderingContext2D | null,
  scheduleRender: () => void,
  desenharFallbackToken: (context: CanvasRenderingContext2D, x: number, y: number, zoom: number, nome: string) => void,
  desenharBordaDeArrasto: (context: CanvasRenderingContext2D, x: number, y: number, largura: number, altura: number, nome: string, cor?: string, rotacao?: number) => void,
  desenharSelecao: (...args: any[]) => void,
  getDisplayPosition?: (tokenId: string) => { x: number; y: number } | null
) {
  // Posição de tela do token, considerando override de interpolação (mundo -> tela)
  const calcularPosicaoTela = useCallback(
    (token: TokenComInfo, displayOverride: { x: number; y: number } | null): { x: number; y: number } => {
      return displayOverride
        ? worldToScreen(displayOverride.x, displayOverride.y, uiState.zoom, uiState.position)
        : { x: token.posicaoTela.x, y: token.posicaoTela.y };
    },
    [uiState.zoom, uiState.position]
  );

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
      const { x: screenX, y: screenY } = calcularPosicaoTela(token, displayOverride);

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

      const largura = token.tamanhoTela.larguraTela;
      const altura = token.tamanhoTela.alturaTela;
      const precisaTransformar = !!token.invertido || (!!token.rotacao && token.rotacao !== 0);

      // save/restore SEMPRE em par (try/finally) — protege transform e globalAlpha
      // mesmo se o drawImage lançar erro.
      context.save();
      try {
        // Aplica transparência se o token estiver oculto
        if (token.oculto) {
          context.globalAlpha = 0.3;
        }

        if (precisaTransformar) {
          context.translate(screenX + largura / 2, screenY + altura / 2);

          // PRIMEIRO rotaciona, DEPOIS inverte.
          // Se inverter primeiro, a rotação acontece no eixo local invertido,
          // fazendo a imagem girar no sentido contrário da caixa de seleção.
          if (token.rotacao && token.rotacao !== 0) {
            context.rotate(anguloRotacaoCanvas(token.rotacao, 'token'));
          }
          if (token.invertido) context.scale(-1, 1);

          context.translate(-largura / 2, -altura / 2);
          context.drawImage(img, 0, 0, largura, altura);
        } else {
          context.drawImage(img, screenX, screenY, largura, altura);
        }
      } catch (error) {
        context.restore();
        // Em caso de erro no draw, desenha fallback (já com estado limpo)
        return desenharFallback(context, screenX, screenY, token);
      }

      context.restore();
      return true;
    },
    [calcularPosicaoTela, scheduleRender, desenharFallback, imageCache]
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
          // Usa a mesma posição do token desenhado (inclui interpolação)
          const { x, y } = calcularPosicaoTela(token, displayOverride);
          desenharBordaDeArrasto(
            context,
            x,
            y,
            token.tamanhoTela.larguraTela,
            token.tamanhoTela.alturaTela,
            nomeUsuario,
            undefined,
            token.rotacao || 0
          );
        }
      }
    },
    [uiState, getCanvasContext, drawSingleToken, desenharBordaDeArrasto, calcularPosicaoTela]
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