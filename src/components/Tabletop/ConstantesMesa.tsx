// CONSTANTES DO SISTEMA
export const BASE_GRID_SIZE = 50;
export const CELLS_X = 247;
export const CELLS_Y = 247;
export const WORLD_WIDTH = BASE_GRID_SIZE * CELLS_X;
export const WORLD_HEIGHT = BASE_GRID_SIZE * CELLS_Y;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;
export const TOLERANCIA_CLIQUE = 0.1;
export const RENDER_INTERVAL = 8; // 8ms ≈ 120fps

export interface GridConfig {
    zoomThreshold: number;
    sizeMultiplier: number;
    alpha: number;
}

export const GRID_CONFIGS: GridConfig[] = [
    { zoomThreshold: 0, sizeMultiplier: 8, alpha: 0.08 },
    { zoomThreshold: 0.125, sizeMultiplier: 4, alpha: 0.06 },
    { zoomThreshold: 0.4, sizeMultiplier: 2, alpha: 0.08 },
    { zoomThreshold: 0.25, sizeMultiplier: 1, alpha: 0.10 },
    { zoomThreshold: 2.0, sizeMultiplier: 0.5, alpha: 0.07 },
    { zoomThreshold: 3.0, sizeMultiplier: 0.25, alpha: 0.05 }
];

// FUNÇÕES UTILITÁRIAS

export const clamp = (valor: number, minimo: number, maximo: number): number => {
    return Math.min(Math.max(valor, minimo), maximo);
};

/** Detecta se o dispositivo atual é mobile */
export const isMobileDevice = (): boolean => {
    if (typeof window === 'undefined') return false;
    const mobileRegex = /Mobi|Android|iPhone|iPad|iPod|BlackBerry|Windows Phone/i;
    return mobileRegex.test(navigator.userAgent) || (window.innerWidth < 768 && navigator.maxTouchPoints > 0);
};

/** Gera chave de localStorage para salvar o estado da view */
export const getStorageKey = (
    tabletopId: string,
    isMaster: boolean,
    sheetId: string | null,
    playerName: string | null
): string => {
    const userPart = isMaster ? 'master' : `player_${sheetId || playerName || 'anon'}`;
    return `tabletop_view_${tabletopId}_${userPart}`;
};

/** Carrega view salva do localStorage, com fallback */
export const loadSavedView = (
    tabletopId: string,
    isMaster: boolean,
    sheetId: string | null,
    playerName: string | null
): { zoom: number; position: { x: number; y: number } } => {
    try {
        const key = getStorageKey(tabletopId, isMaster, sheetId, playerName);
        const saved = localStorage.getItem(key);
        if (saved) {
            const { zoom, position } = JSON.parse(saved);
            return { zoom: zoom ?? 1, position: position ?? { x: 0, y: 0 } };
        }
    } catch (e) {
        /* ignora erros de parse */
    }
    return { zoom: 1, position: { x: 0, y: 0 } };
};

/**
 * Converte coordenadas da tela (viewport) para coordenadas do mundo.
 * @param mouseX - Posição X relativa ao container
 * @param mouseY - Posição Y relativa ao container
 * @param zoom - Nível de zoom atual
 * @param position - Posição do mundo (pan)
 */
export const screenToWorld = (
    mouseX: number,
    mouseY: number,
    zoom: number,
    position: { x: number; y: number }
): { x: number; y: number } => {
    return {
        x: (mouseX - position.x) / zoom,
        y: (mouseY - position.y) / zoom,
    };
};

/**
 * Converte coordenadas do mundo para coordenadas de tela (viewport).
 * @param x - Coordenada X do mundo
 * @param y - Coordenada Y do mundo
 * @param zoom - Nível de zoom atual
 * @param position - Posição do mundo (pan)
 */
export const worldToScreen = (
    x: number,
    y: number,
    zoom: number,
    position: { x: number; y: number }
): { x: number; y: number } => {
    return {
        x: x * zoom + position.x,
        y: y * zoom + position.y,
    };
};

/**
 * Calcula informações de renderização na tela para um item (token ou camada de névoa).
 * Evita duplicação entre tokensInfo e camadasInfo.
 */
export const computeScreenInfo = (
    item: any, // tipo genérico até definirmos uma interface para Token/Camada
    indice: number,
    zoom: number,
    position: { x: number; y: number },
    bloqueadoMap: { [key: string]: boolean } | undefined,
    tipo: string
): any => {
    const larguraOriginal = item.larguraOriginal || 50;
    const alturaOriginal = item.alturaOriginal || 50;
    const escala = item.escala || 1;

    const posicaoTela = worldToScreen(item.x, item.y, zoom, position);

    const larguraMundo = larguraOriginal * escala;
    const alturaMundo = alturaOriginal * escala;

    return {
        ...item,
        indice,
        posicaoTela,
        larguraOriginal,
        alturaOriginal,
        tamanhoTela: {
            larguraOriginal,
            alturaOriginal,
            larguraMundo,
            alturaMundo,
            larguraTela: larguraMundo * zoom,
            alturaTela: alturaMundo * zoom,
        },
        bloqueado: bloqueadoMap?.[item.id] === true,
        tipo,
    };
};

export const calcularZoomNoPonto = (
    mouseX: number,
    mouseY: number,
    oldZoom: number,
    newZoom: number,
    position: { x: number; y: number }
): { newPosition: { x: number; y: number }; newZoom: number } => {
    const worldBefore = screenToWorld(mouseX, mouseY, oldZoom, position);
    const worldAfter = screenToWorld(mouseX, mouseY, newZoom, position);
    return {
        newPosition: {
            x: position.x + (worldAfter.x - worldBefore.x) * newZoom,
            y: position.y + (worldAfter.y - worldBefore.y) * newZoom,
        },
        newZoom,
    };
};

/** Exibe feedback visual e limpa após o timeout padrão */
export const showFeedback = (
    dispatch: (action: any) => void,
    message: string,
    type: string = 'info'
): void => {
    dispatch({ type: 'SET_FEEDBACK', payload: { message, type } });
    setTimeout(() => dispatch({ type: 'RESET_UI_FEEDBACK' }), 1000);
};