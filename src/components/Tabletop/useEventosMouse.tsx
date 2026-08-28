import { useCallback } from "react";
import { clamp, MIN_ZOOM, MAX_ZOOM } from "./ConstantesMesa";

interface UseEventosMouseProps {
  uiState: any; // temporário até definirmos o tipo real
  uiDispatch: React.Dispatch<any>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  dragStartRef: React.MutableRefObject<{ x: number; y: number }>;
  restringirPosicao: (x: number, y: number) => { x: number; y: number };
}

export function useEventosMouse(
  uiState: UseEventosMouseProps['uiState'],
  uiDispatch: UseEventosMouseProps['uiDispatch'],
  containerRef: UseEventosMouseProps['containerRef'],
  dragStartRef: UseEventosMouseProps['dragStartRef'],
  restringirPosicao: UseEventosMouseProps['restringirPosicao']
) {
  const handleWheel = useCallback(
    (event: React.WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const mouseX = event.clientX - rect.left;
      const mouseY = event.clientY - rect.top;

      const worldXBefore = (mouseX - uiState.position.x) / uiState.zoom;
      const worldYBefore = (mouseY - uiState.position.y) / uiState.zoom;

      const zoomSpeed = 0.1;
      const zoomFactor = event.deltaY < 0 ? 1 + zoomSpeed : 1 - zoomSpeed;
      const newZoom = clamp(uiState.zoom * zoomFactor, MIN_ZOOM, MAX_ZOOM);

      if (uiState.zoom !== newZoom) {
        const worldXAfter = (mouseX - uiState.position.x) / newZoom;
        const worldYAfter = (mouseY - uiState.position.y) / newZoom;

        uiDispatch({ type: 'SET_ZOOM', payload: newZoom });
        uiDispatch({
          type: 'SET_POSITION',
          payload: restringirPosicao(
            uiState.position.x + ((worldXAfter - worldXBefore) * newZoom),
            uiState.position.y + ((worldYAfter - worldYBefore) * newZoom)
          )
        });
      }
    },
    [uiState.zoom, uiState.position, uiDispatch, containerRef, restringirPosicao]
  );

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
  }, []);

  return { handleWheel, handleDragOver };
}