import { useCallback } from "react";
import { TOLERANCIA_CLIQUE } from "./ConstantesMesa";
import { anguloRotacaoCanvas } from "./useRotacaoToken";

// Tipos locais (substituir por tipos reais quando os hooks forem convertidos)
type TokenOriginal = any;
type TokenComInfo = {
    indice: number;
    posicaoTela: { x: number; y: number };
    tamanhoTela: { larguraTela: number; alturaTela: number };
    zIndex?: number;
    bloqueado?: boolean;
    [key: string]: any;
};
type AreaSelecao = {
    ativo: boolean;
    inicioX: number;
    inicioY: number;
    fimX: number;
    fimY: number;
};
type ItemSelecionado = {
    posicaoTela: { x: number; y: number };
    tamanhoTela: { larguraTela: number; alturaTela: number };
};

export const CONFIG_BOLINHAS = {
    TAMANHO_BOLINHA_TELA: 32,
    DISTANCIA_EXTERNA_TELA: 4,
    PADDING_DETECCAO_TELA: 12
};

export function calcularPosicoesBolinhas(
    tokenTelaX: number,
    tokenTelaY: number,
    larguraTela: number,
    alturaTela: number,
    zoom: number,
    rotacao: number = 0
): {
    posicoes: { nome: string; x: number; y: number }[];
    raioBolinha: number;
    raioDetecao: number;
    distanciaExternaTela: number;
    tamanhoBolinhaTela: number;
} {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const escalaZoom = Math.min(2.0, Math.max(0.5, Math.sqrt(zoom)));
    const TAMANHO_BOLINHA_TELA = (isMobile ? 24 : 18) * escalaZoom;
    const DISTANCIA_EXTERNA_TELA = isMobile
        ? Math.max(12, TAMANHO_BOLINHA_TELA * 0.6)
        : CONFIG_BOLINHAS.DISTANCIA_EXTERNA_TELA;

    const raioBolinha = TAMANHO_BOLINHA_TELA / 2;
    const distanciaExternaTela = DISTANCIA_EXTERNA_TELA;
    const raioDetecao = isMobile ? raioBolinha + 8 : raioBolinha + 4;

    const posicoes = [
        { nome: 'SE', x: tokenTelaX + larguraTela + distanciaExternaTela, y: tokenTelaY + alturaTela + distanciaExternaTela },
        { nome: 'SW', x: tokenTelaX - distanciaExternaTela, y: tokenTelaY + alturaTela + distanciaExternaTela },
        { nome: 'NE', x: tokenTelaX + larguraTela + distanciaExternaTela, y: tokenTelaY - distanciaExternaTela },
        { nome: 'NW', x: tokenTelaX - distanciaExternaTela, y: tokenTelaY - distanciaExternaTela }
    ];

    if (rotacao !== 0 && rotacao !== undefined) {
        const cx = tokenTelaX + larguraTela / 2;
        const cy = tokenTelaY + alturaTela / 2;
        const angulo = anguloRotacaoCanvas(rotacao, 'selecao');
        const cos = Math.cos(angulo);
        const sin = Math.sin(angulo);
        for (const p of posicoes) {
            const dx = p.x - cx;
            const dy = p.y - cy;
            p.x = cx + dx * cos - dy * sin;
            p.y = cy + dx * sin + dy * cos;
        }
    }

    return {
        posicoes,
        raioBolinha,
        raioDetecao,
        distanciaExternaTela,
        tamanhoBolinhaTela: TAMANHO_BOLINHA_TELA
    };
}

export function calcularBoundingBoxGrupo(itensSelecionados: ItemSelecionado[]): { x: number; y: number; largura: number; altura: number } | null {
    if (!itensSelecionados || itensSelecionados.length === 0) return null;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

    itensSelecionados.forEach((item) => {
        minX = Math.min(minX, item.posicaoTela.x);
        minY = Math.min(minY, item.posicaoTela.y);
        maxX = Math.max(maxX, item.posicaoTela.x + item.tamanhoTela.larguraTela);
        maxY = Math.max(maxY, item.posicaoTela.y + item.tamanhoTela.alturaTela);
    });

    return {
        x: minX,
        y: minY,
        largura: maxX - minX,
        altura: maxY - minY
    };
}

export function useSelecaoToken(
    tokensState: TokenOriginal[],
    tokensComInfo: TokenComInfo[],
    uiState: any, // ainda não usado, mantido por compatibilidade
    calcularSeMouseEstaDentro: (mouseX: number, mouseY: number, elemX: number, elemY: number, largura: number, altura: number) => boolean
) {
    const verificarSeMouseSobreToken = useCallback((
        mouseX: number,
        mouseY: number,
        modo: string = 'esquerdo'
    ): { token: TokenOriginal; indice: number; larguraTela: number; alturaTela: number; telaX: number; telaY: number; bloqueado?: boolean } | null => {
        const ordenado = [...tokensComInfo].sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0));

        for (const token of ordenado) {
            if (modo === 'esquerdo' && token.bloqueado) continue;

            const dentro = calcularSeMouseEstaDentro(
                mouseX, mouseY,
                token.posicaoTela.x, token.posicaoTela.y,
                token.tamanhoTela.larguraTela, token.tamanhoTela.alturaTela
            );

            if (dentro) {
                return {
                    token: tokensState[token.indice],
                    indice: token.indice,
                    larguraTela: token.tamanhoTela.larguraTela,
                    alturaTela: token.tamanhoTela.alturaTela,
                    telaX: token.posicaoTela.x,
                    telaY: token.posicaoTela.y,
                    bloqueado: token.bloqueado
                };
            }
        }
        return null;
    }, [tokensComInfo, tokensState, calcularSeMouseEstaDentro]);

    const tokenEstaNaAreaSelecao = useCallback((token: TokenComInfo, area: AreaSelecao): boolean => {
        if (!area.ativo) return false;

        const x1 = Math.min(area.inicioX, area.fimX);
        const x2 = Math.max(area.inicioX, area.fimX);
        const y1 = Math.min(area.inicioY, area.fimY);
        const y2 = Math.max(area.inicioY, area.fimY);

        const tokenX1 = token.posicaoTela.x;
        const tokenY1 = token.posicaoTela.y;
        const tokenX2 = token.posicaoTela.x + token.tamanhoTela.larguraTela;
        const tokenY2 = token.posicaoTela.y + token.tamanhoTela.alturaTela;

        return !(tokenX2 < x1 || tokenX1 > x2 || tokenY2 < y1 || tokenY1 > y2);
    }, []);

    return {
        verificarSeMouseSobreToken,
        tokenEstaNaAreaSelecao,
        calcularBoundingBoxGrupo
    };
}