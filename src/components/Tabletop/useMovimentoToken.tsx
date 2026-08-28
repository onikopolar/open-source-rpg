import { useCallback } from "react";
import { WORLD_WIDTH, WORLD_HEIGHT, screenToWorld, clamp } from "./ConstantesMesa";

type ItemArrastavel = {
  id: string;
  x: number;
  y: number;
  larguraOriginal?: number;
  alturaOriginal?: number;
  escala?: number;
  tipo?: string;
  [key: string]: any;
};

type ItemSendoArrastado = {
  token?: ItemArrastavel;
  camada?: ItemArrastavel;
  indice: number;
  isGroupDrag?: boolean;
  [key: string]: any;
};

type OffsetArrasto = {
  x: number;
  y: number;
};

type Posicao = {
  x: number;
  y: number;
};

export function useMovimentoToken() {
  const limitarPosicaoAoMundo = useCallback((
    x: number,
    y: number,
    item: ItemArrastavel | null
  ): Posicao => {
    if (!item) return { x, y };

    const larguraOriginal = item.larguraOriginal || 50;
    const alturaOriginal = item.alturaOriginal || 50;
    const escala = item.escala || 1;
    const larguraItem = larguraOriginal * escala;
    const alturaItem = alturaOriginal * escala;

    const xLimitado = clamp(x, 0, WORLD_WIDTH - larguraItem);
    const yLimitado = clamp(y, 0, WORLD_HEIGHT - alturaItem);

    return { x: xLimitado, y: yLimitado };
  }, []);

  const processarArrastoToken = useCallback((
    mouseX: number,
    mouseY: number,
    itemSendoArrastado: ItemSendoArrastado | null,
    offsetArrasto: OffsetArrasto,
    itemsAtuais: ItemArrastavel[],
    zoom: number,
    position: Posicao,
    isGroupDrag: boolean = false,
    indicesGrupo: number[] = []
  ): ItemArrastavel[] => {
    if (!itemSendoArrastado) return itemsAtuais;

    const item = itemSendoArrastado.token || itemSendoArrastado.camada;
    const indice = itemSendoArrastado.indice;

    if (!item) return itemsAtuais;

    if (typeof offsetArrasto.x !== 'number' || typeof offsetArrasto.y !== 'number' ||
        isNaN(offsetArrasto.x) || isNaN(offsetArrasto.y)) {
      return itemsAtuais;
    }

    const mundo = screenToWorld(mouseX, mouseY, zoom, position);
    if (isNaN(mundo.x) || isNaN(mundo.y)) return itemsAtuais;

    const offsetMundoX = offsetArrasto.x / zoom;
    const offsetMundoY = offsetArrasto.y / zoom;

    const posX = mundo.x - offsetMundoX;
    const posY = mundo.y - offsetMundoY;

    if (isNaN(posX) || isNaN(posY)) return itemsAtuais;

    const novosItems = [...itemsAtuais];
    const itemReferencia = novosItems[indice];

    if (!itemReferencia) return itemsAtuais;

    if (isGroupDrag && indicesGrupo.length > 0) {
      const deltaX = posX - itemReferencia.x;
      const deltaY = posY - itemReferencia.y;

      if (Math.abs(deltaX) > 0.1 || Math.abs(deltaY) > 0.1) {
        indicesGrupo.forEach((idx) => {
          if (novosItems[idx]) {
            const itemAtual = novosItems[idx];
            const novaX = itemAtual.x + deltaX;
            const novaY = itemAtual.y + deltaY;
            const posicaoLimitada = limitarPosicaoAoMundo(novaX, novaY, itemAtual);
            novosItems[idx] = { ...itemAtual, x: posicaoLimitada.x, y: posicaoLimitada.y };
          }
        });
      }
    } else {
      const posicaoLimitada = limitarPosicaoAoMundo(posX, posY, itemReferencia);
      novosItems[indice] = { ...itemReferencia, x: posicaoLimitada.x, y: posicaoLimitada.y };
    }

    return novosItems;
  }, [limitarPosicaoAoMundo]);

  return { processarArrastoToken };
}