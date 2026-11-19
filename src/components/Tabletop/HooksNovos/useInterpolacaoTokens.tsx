// src/components/Tabletop/HooksNovos/useInterpolacaoTokens.ts
import { useRef, useCallback, useMemo } from 'react';

// Tipos para as animações
interface TokenAnimation {
  curX: number;
  curY: number;
  toX: number;
  toY: number;
  lastTime: number;
}

const SNAP_THRESHOLD = 0.5;
// Constante de tempo da suavizacao exponencial (ms). Menor = mais colado
// no alvo; maior = mais suave. Funciona para qualquer taxa de pacotes.
const TAU_MS = 50;

export function useInterpolacaoTokens() {
  const animationsRef = useRef<Map<string, TokenAnimation>>(new Map());
  const displaySnapshotRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  const animateTo = useCallback((tokenId: string, x: number, y: number, snap: boolean = false) => {
    const anims = animationsRef.current;

    if (snap) {
      anims.delete(tokenId);
      displaySnapshotRef.current.delete(tokenId);
      return;
    }

    const existing = anims.get(tokenId);

    if (existing) {
      existing.toX = x;
      existing.toY = y;
    } else {
      const curX = displaySnapshotRef.current.get(tokenId)?.x ?? x;
      const curY = displaySnapshotRef.current.get(tokenId)?.y ?? y;

      anims.set(tokenId, {
        curX,
        curY,
        toX: x,
        toY: y,
        lastTime: performance.now(),
      });
    }
  }, []);

  const cancelAnimation = useCallback((tokenId: string) => {
    animationsRef.current.delete(tokenId);
    displaySnapshotRef.current.delete(tokenId);
  }, []);

  const tick = useCallback((now: number): Map<string, { x: number; y: number }> => {
    const anims = animationsRef.current;
    const snapshot = displaySnapshotRef.current;

    if (anims.size === 0) {
      if (snapshot.size > 0) {
        snapshot.clear();
      }
      return snapshot;
    }

    const toDelete: string[] = [];

    for (const [tokenId, anim] of anims) {
      // dt limitado: aba em segundo plano nao pode causar salto gigante
      const dt = Math.min(Math.max(now - anim.lastTime, 0), 100);
      anim.lastTime = now;
      const k = 1 - Math.exp(-dt / TAU_MS);

      anim.curX += (anim.toX - anim.curX) * k;
      anim.curY += (anim.toY - anim.curY) * k;

      const dx = anim.toX - anim.curX;
      const dy = anim.toY - anim.curY;
      if (Math.sqrt(dx * dx + dy * dy) < SNAP_THRESHOLD) {
        snapshot.set(tokenId, { x: anim.toX, y: anim.toY });
        toDelete.push(tokenId);
      } else {
        snapshot.set(tokenId, { x: anim.curX, y: anim.curY });
      }
    }

    for (const id of toDelete) {
      anims.delete(id);
    }

    return snapshot;
  }, []);

  const getDisplayPosition = useCallback((tokenId: string): { x: number; y: number } | null => {
    return displaySnapshotRef.current.get(tokenId) ?? null;
  }, []);

  const temAnimacoes = useCallback(() => animationsRef.current.size > 0, []);

  return useMemo(
    () => ({
      animateTo,
      temAnimacoes,
      cancelAnimation,
      tick,
      getDisplayPosition,
    }),
    [animateTo, temAnimacoes, cancelAnimation, tick, getDisplayPosition]
  );
}