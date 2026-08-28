import { useCallback } from "react";
import { TOLERANCIA_CLIQUE } from "./ConstantesMesa";
import {
  calcularPosicoesBolinhas,
  calcularBoundingBoxGrupo,
  rectIntersect,
} from "./UtilitariosToken";

// Tipos locais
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

export function useSelecaoToken(
  tokensState: TokenOriginal[],
  tokensComInfo: TokenComInfo[],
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

    const tokenRect = {
      x: token.posicaoTela.x,
      y: token.posicaoTela.y,
      width: token.tamanhoTela.larguraTela,
      height: token.tamanhoTela.alturaTela,
    };
    const areaRect = {
      x: x1,
      y: y1,
      width: x2 - x1,
      height: y2 - y1,
    };

    return rectIntersect(tokenRect, areaRect);
  }, []);

  return {
    verificarSeMouseSobreToken,
    tokenEstaNaAreaSelecao,
    calcularBoundingBoxGrupo, // reexporta para compatibilidade
    calcularPosicoesBolinhas, // reexporta se necessário
  };
}