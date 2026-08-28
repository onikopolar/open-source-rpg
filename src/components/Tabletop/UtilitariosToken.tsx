import { clamp } from "./ConstantesMesa";

// Tipo genérico para Token (substituir quando definirmos interface real)
type Token = any;

interface TamanhoInicial {
  largura: number;
  altura: number;
  escala: number;
}

export const calcularNovaEscalaToken = (
  mouseWorldX: number,
  mouseWorldY: number,
  tokenX: number,
  tokenY: number,
  larguraBase: number,
  alturaBase: number,
  modo: string,
  tamanhoInicial: TamanhoInicial,
  escalaMaxima: number = Infinity
): number => {
  const escalaAtual = tamanhoInicial.escala || 1;
  const larguraAtual = tamanhoInicial.largura * escalaAtual;
  const alturaAtual = tamanhoInicial.altura * escalaAtual;

  let novaLargura = larguraAtual;
  let novaAltura = alturaAtual;

  if (modo === 'se') {
    novaLargura = Math.max(10, mouseWorldX - tokenX);
    novaAltura = Math.max(10, mouseWorldY - tokenY);
  } else if (modo === 'sw') {
    novaLargura = Math.max(10, (tokenX + larguraAtual) - mouseWorldX);
    novaAltura = Math.max(10, mouseWorldY - tokenY);
  } else if (modo === 'ne') {
    novaLargura = Math.max(10, mouseWorldX - tokenX);
    novaAltura = Math.max(10, (tokenY + alturaAtual) - mouseWorldY);
  } else if (modo === 'nw') {
    novaLargura = Math.max(10, (tokenX + larguraAtual) - mouseWorldX);
    novaAltura = Math.max(10, (tokenY + alturaAtual) - mouseWorldY);
  }

  const escalaX = novaLargura / (tamanhoInicial.largura || larguraBase);
  const escalaY = novaAltura / (tamanhoInicial.altura || alturaBase);
  const menorEscala = Math.min(escalaX, escalaY);
  const resultado = clamp(menorEscala, 0.1, escalaMaxima);

  return resultado;
};

export const calcularBoundingBoxGrupo = (
  tokens: Token[]
): { x: number; y: number; largura: number; altura: number; larguraBase: number; alturaBase: number } | null => {
  if (!tokens || tokens.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  tokens.forEach((token: Token) => {
    minX = Math.min(minX, token.x);
    minY = Math.min(minY, token.y);
    maxX = Math.max(maxX, token.x + (token.larguraOriginal * token.escala));
    maxY = Math.max(maxY, token.y + (token.alturaOriginal * token.escala));
  });

  return {
    x: minX,
    y: minY,
    largura: maxX - minX,
    altura: maxY - minY,
    larguraBase: maxX - minX,
    alturaBase: maxY - minY
  };
};

export const trazerTokenParaFrente = (
  tokens: Token[],
  tokenId: string
): Token[] => {
  console.log('[trazerTokenParaFrente] Chamada', { tokenId, totalTokens: tokens.length });

  const indiceToken = tokens.findIndex(t => t.id === tokenId);
  console.log('[trazerTokenParaFrente] indiceToken encontrado:', indiceToken);

  if (indiceToken < 0 || indiceToken >= tokens.length) {
    console.log('[trazerTokenParaFrente] índice inválido, retornando tokens original');
    return tokens;
  }

  const novosTokens = [...tokens];
  const [tokenSelecionado] = novosTokens.splice(indiceToken, 1);
  novosTokens.push(tokenSelecionado);

  return novosTokens;
};