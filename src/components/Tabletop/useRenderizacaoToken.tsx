import { useCallback } from "react";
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
    uiState: any; // estadoUI completo, usaremos campos específicos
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
    const drawSingleToken = useCallback((
        token: TokenComInfo,
        context: CanvasRenderingContext2D,
        displayOverride: { x: number; y: number } | null
    ): boolean => {
        const imagemUrl = token.imageBase64 || token.imageUrl;

        const screenX = displayOverride
            ? displayOverride.x * uiState.zoom + uiState.position.x
            : token.posicaoTela.x;
        const screenY = displayOverride
            ? displayOverride.y * uiState.zoom + uiState.position.y
            : token.posicaoTela.y;

        if (!imagemUrl) {
            desenharFallbackToken(context, screenX, screenY, uiState.zoom, token.nome);
            return false;
        }

        let img = imageCache.current.get(token.id);

        if (img && (img as any)._failed) {
            desenharFallbackToken(context, screenX, screenY, uiState.zoom, token.nome);
            return false;
        }

        if (!img) {
            img = new Image();
            img.onload = () => {
                scheduleRender();
            };
            img.onerror = () => {
                (img as any)._failed = true;
            };
            img.src = imagemUrl;
            imageCache.current.set(token.id, img);

            desenharFallbackToken(context, screenX, screenY, uiState.zoom, token.nome);
            return false;
        }

        if (!img.complete || img.naturalWidth === 0) {
            desenharFallbackToken(context, screenX, screenY, uiState.zoom, token.nome);
            return false;
        }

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
            desenharFallbackToken(context, screenX, screenY, uiState.zoom, token.nome);
        }

        context.globalAlpha = 1.0;
        return true;
    }, [uiState.zoom, uiState.position, scheduleRender, desenharFallbackToken, imageCache]);

    const drawTokenWithCache = useCallback((
        token: TokenComInfo,
        indice: number,
        context: CanvasRenderingContext2D | null,
        displayOverride: { x: number; y: number } | null
    ): void => {
        if (!context) {
            context = getCanvasContext();
            if (!context) return;
        }

        drawSingleToken(token, context, displayOverride);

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
    }, [uiState, getCanvasContext, drawSingleToken, desenharBordaDeArrasto]);

    const renderizarTokens = useCallback((
        contexto: CanvasRenderingContext2D | null,
        todosItens: ItemTela[],
        tokensInfo: TokenComInfo[],
        isMaster: boolean
    ): void => {
        if (!contexto) return;

        const ordenado = [...todosItens].sort((a, b) => {
            if (a.tipo !== 'token' && b.tipo !== 'token') return 0;
            if (a.tipo !== 'token') return 1;
            if (b.tipo !== 'token') return -1;
            return (a.zIndex || 0) - (b.zIndex || 0);
        });

        for (let i = 0; i < ordenado.length; i++) {
            const item = ordenado[i];
            if (item.tipo === 'token') {
                if (!isMaster && item.oculto) continue;
                const displayOverride = getDisplayPosition ? getDisplayPosition(item.id) : null;
                drawTokenWithCache(item, item.indice, contexto, displayOverride);
            }
        }
    }, [drawTokenWithCache, getDisplayPosition]);

    return {
        drawTokenWithCache,
        renderizarTokens
    };
}