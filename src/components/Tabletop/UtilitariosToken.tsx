import { clamp } from "./ConstantesMesa";
import { anguloRotacaoCanvas } from "./useRotacaoToken";

// Tipo genérico para Token (substituir quando definirmos interface real)
type Token = any;
type TokenComInfo = any; // token com informações de tela (posicaoTela, tamanhoTela)

interface TamanhoInicial {
  largura: number;
  altura: number;
  escala: number;
}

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

export function rectIntersect(
  rect1: { x: number; y: number; width: number; height: number },
  rect2: { x: number; y: number; width: number; height: number }
): boolean {
  const rect1Right = rect1.x + rect1.width;
  const rect1Bottom = rect1.y + rect1.height;
  const rect2Right = rect2.x + rect2.width;
  const rect2Bottom = rect2.y + rect2.height;

  return !(rect1Right < rect2.x || rect1.x > rect2Right || rect1Bottom < rect2.y || rect1.y > rect2Bottom);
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

/**
 * Calcula o bounding box de um grupo de tokens usando coordenadas de mundo.
 * Recebe tokens crus com {x, y, larguraOriginal, alturaOriginal, escala}.
 */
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

/**
 * Move token para o final do array (camada superior).
 * Útil para trazer token para frente.
 */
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

/**
 * Converte posição de mundo do token para coordenadas de tela (viewport).
 * @param token - Token com {x, y}
 * @param zoom - Nível de zoom atual
 * @param position - Posição do mundo (pan)
 */
export const getTokenScreenPos = (
  token: Token,
  zoom: number,
  position: { x: number; y: number }
): { x: number; y: number } => {
  return {
    x: token.x * zoom + position.x,
    y: token.y * zoom + position.y,
  };
};

/**
 * Calcula as dimensões do token em pixels de tela.
 * @param token - Token com {larguraOriginal, alturaOriginal, escala}
 * @param zoom - Nível de zoom atual
 */
export const getTokenScreenSize = (
  token: Token,
  zoom: number
): { largura: number; altura: number } => {
  const larguraMundo = (token.larguraOriginal || 50) * (token.escala || 1);
  const alturaMundo = (token.alturaOriginal || 50) * (token.escala || 1);
  return {
    largura: larguraMundo * zoom,
    altura: alturaMundo * zoom,
  };
};

/**
 * Detecta se o mouse está sobre uma das bolinhas de redimensionamento.
 * Retorna o nome do canto (ex.: 'nw', 'se') ou null.
 */
export const detectarResizeHandle = (
  mouseX: number,
  mouseY: number,
  tokenTelaX: number,
  tokenTelaY: number,
  larguraTela: number,
  alturaTela: number,
  zoom: number,
  rotacao: number = 0
): string | null => {
  const { posicoes, raioDetecao } = calcularPosicoesBolinhas(
    tokenTelaX,
    tokenTelaY,
    larguraTela,
    alturaTela,
    zoom,
    rotacao
  );

  for (const bolinha of posicoes) {
    const dx = mouseX - bolinha.x;
    const dy = mouseY - bolinha.y;
    if (Math.sqrt(dx * dx + dy * dy) <= raioDetecao) {
      return bolinha.nome;
    }
  }
  return null;
};

/**
 * Calcula bounding box de um grupo de tokens usando suas posições de tela.
 * Recebe tokens já com informação de tela (posicaoTela, tamanhoTela).
 */
export const calcularBoundingBoxTela = (
  tokensComInfo: TokenComInfo[]
): { x: number; y: number; largura: number; altura: number } | null => {
  if (!tokensComInfo || tokensComInfo.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  tokensComInfo.forEach((token: TokenComInfo) => {
    if (!token || !token.posicaoTela || !token.tamanhoTela) return;
    minX = Math.min(minX, token.posicaoTela.x);
    minY = Math.min(minY, token.posicaoTela.y);
    maxX = Math.max(maxX, token.posicaoTela.x + token.tamanhoTela.larguraTela);
    maxY = Math.max(maxY, token.posicaoTela.y + token.tamanhoTela.alturaTela);
  });

  return {
    x: minX,
    y: minY,
    largura: maxX - minX,
    altura: maxY - minY,
  };
};

/**
 * Calcula bounding box de um grupo de tokens usando coordenadas de mundo originais.
 * Recebe tokens com informação de tela, mas usa propriedades x, y, larguraOriginal, escala.
 */
export const calcularBoundingBoxMundo = (
  tokensComInfo: TokenComInfo[]
): { x: number; y: number; largura: number; altura: number; larguraBase: number; alturaBase: number } | null => {
  if (!tokensComInfo || tokensComInfo.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  tokensComInfo.forEach((token: TokenComInfo) => {
    if (!token) return;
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
    alturaBase: maxY - minY,
  };
};

/**
 * Verifica se o token está bloqueado (por flag local ou por estar sob névoa para jogador).
 * Função pura: recebe todos os dados necessários.
 */
export const isTokenBlocked = (
  tokenId: string,
  token: Token,
  tokensBloqueados: { [key: string]: boolean },
  isMaster: boolean,
  fov: any
): boolean => {
  if (tokensBloqueados[tokenId] === true) return true;
  if (!isMaster && token && fov?.retanguloCoberto) {
    const largura = (token.larguraOriginal || 50) * (token.escala || 1);
    const altura = (token.alturaOriginal || 50) * (token.escala || 1);
    if (fov.retanguloCoberto(token.x, token.y, largura, altura)) return true;
  }
  return false;
};

export const getMaxZIndex = (tokens: any[]): number => {
  return Math.max(...tokens.map((t: any) => t.zIndex || 0), 0);
};
export const podeEmitir = (ultimoRef: React.MutableRefObject<number>, throttleMs: number): boolean => { const agora = Date.now(); if (agora - ultimoRef.current >= throttleMs) { ultimoRef.current = agora; return true; } return false; };

export const encontrarBolinhaSobMouse = (
  mouseX: number,
  mouseY: number,
  itensSelecionados: any[],
  zoom: number,
  isMaster: boolean
): { item: any; canto: string; indice: number; tipo: string } | null => {
  for (const item of itensSelecionados) {
    if (!item || item.bloqueado) continue;
    if (!isMaster && item.oculto) continue;
    const canto = detectarResizeHandle(
      mouseX,
      mouseY,
      item.posicaoTela.x,
      item.posicaoTela.y,
      item.tamanhoTela.larguraTela,
      item.tamanhoTela.alturaTela,
      zoom,
      item.rotacao || 0
    );
    if (canto) {
      return {
        item,
        canto,
        indice: item.indice,
        tipo: item.tipo,
      };
    }
  }
  return null;
};

export const excluirTokensEmLote = (
  ids: string[],
  isMaster: boolean,
  deletarToken: (id: string) => Promise<any>,
  setTokensLocal: React.Dispatch<React.SetStateAction<any[]>> | undefined,
  socket: any,
  emitirTokenDeleted: ((id: string) => void) | undefined,
  despacharUI: React.Dispatch<any>,
  onFechar?: () => void
): void => {
  console.log("[DEBUG] excluirTokensEmLote entrada, ids:", ids);
  if (!isMaster || ids.length === 0) {
    onFechar?.();
    return;
  }
  console.log('[DEBUG] ids valido, excluindo');

  Promise.all(ids.map(id => deletarToken(id)))
    .then((resultados) => {
      // deletarToken não lança erro: devolve false quando falha.
      // Só trata como apagado o que o servidor confirmou.
      const apagados = ids.filter((_, i) => resultados[i] === true);
      const falhas = ids.length - apagados.length;

      if (apagados.length > 0) {
        setTokensLocal?.(prev => prev.filter(t => !apagados.includes(t.id)));
        apagados.forEach(id => {
          if (socket?.connected && emitirTokenDeleted) emitirTokenDeleted(id);
        });
        despacharUI({ type: 'SELECT_TOKEN', payload: null });
      }

      let message = `${apagados.length} tokens deletados`;
      let type = 'success';
      if (apagados.length === 0) {
        message = 'Erro ao deletar tokens';
        type = 'error';
      } else if (falhas > 0) {
        message = `${apagados.length} deletados, ${falhas} falharam`;
        type = 'warning';
      }
      despacharUI({ type: 'SET_FEEDBACK', payload: { message, type } });
    })
    .catch(() => despacharUI({ type: 'SET_FEEDBACK', payload: { message: 'Erro ao deletar tokens', type: 'error' } }));

  onFechar?.();
};
