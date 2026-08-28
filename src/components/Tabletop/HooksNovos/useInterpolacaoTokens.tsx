// src/components/Tabletop/HooksNovos/useInterpolacaoTokens.ts
import { useRef, useCallback } from 'react';

// Tipos para as animações
interface TokenAnimation {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  startTime: number;
  duration: number;
}

const SNAP_THRESHOLD = 0.5;
const ANIMATION_DURATION = 80;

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
      const now = performance.now();
      const fromX = displaySnapshotRef.current.get(tokenId)?.x ?? x;
      const fromY = displaySnapshotRef.current.get(tokenId)?.y ?? y;

      anims.set(tokenId, {
        fromX,
        fromY,
        toX: x,
        toY: y,
        startTime: now,
        duration: ANIMATION_DURATION,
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
      const elapsed = now - anim.startTime;
      const progress = elapsed / anim.duration;

      if (progress >= 1) {
        snapshot.set(tokenId, { x: anim.toX, y: anim.toY });
        toDelete.push(tokenId);
      } else {
        const t = 1 - (1 - progress) * (1 - progress);
        const displayX = anim.fromX + (anim.toX - anim.fromX) * t;
        const displayY = anim.fromY + (anim.toY - anim.fromY) * t;

        const dx = anim.toX - displayX;
        const dy = anim.toY - displayY;
        if (Math.sqrt(dx * dx + dy * dy) < SNAP_THRESHOLD) {
          snapshot.set(tokenId, { x: anim.toX, y: anim.toY });
          toDelete.push(tokenId);
        } else {
          snapshot.set(tokenId, { x: displayX, y: displayY });
        }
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

  return {
    animateTo,
    cancelAnimation,
    tick,
    getDisplayPosition,
  };
}