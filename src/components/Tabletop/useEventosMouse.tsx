import { useCallback } from "react";
import { clamp, MIN_ZOOM, MAX_ZOOM, calcularZoomNoPonto } from "./ConstantesMesa";

interface UseEventosMouseProps {
  uiState: any;
  uiDispatch: React.Dispatch<any>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  dragStartRef: React.MutableRefObject<{ x: number; y: number }>;
  restringirPosicao: (x: number, y: number, zoom?: number) => { x: number; y: number };
  getZoomMinimo?: () => number;
}
export function useEventosMouse(
  uiState: UseEventosMouseProps['uiState'],
  uiDispatch: UseEventosMouseProps['uiDispatch'],
  containerRef: UseEventosMouseProps['containerRef'],
  dragStartRef: UseEventosMouseProps['dragStartRef'],
  restringirPosicao: UseEventosMouseProps['restringirPosicao'],
  getZoomMinimo?: UseEventosMouseProps['getZoomMinimo']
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

      const zoomSpeed = 0.1;
      const zoomFactor = event.deltaY < 0 ? 1 + zoomSpeed : 1 - zoomSpeed;

      // Zoom mínimo dinâmico: o mundo nunca fica menor que o container
      const zoomMin = getZoomMinimo ? getZoomMinimo() : MIN_ZOOM;
      const newZoom = clamp(uiState.zoom * zoomFactor, zoomMin, MAX_ZOOM);

      if (uiState.zoom !== newZoom) {
        const { newPosition } = calcularZoomNoPonto(
          mouseX,
          mouseY,
          uiState.zoom,
          newZoom,
          uiState.position
        );
        const constrained = restringirPosicao(newPosition.x, newPosition.y, newZoom);

        uiDispatch({ type: 'SET_ZOOM', payload: newZoom });
        uiDispatch({ type: 'SET_POSITION', payload: constrained });
      }
    },
    [uiState.zoom, uiState.position, uiDispatch, containerRef, restringirPosicao, getZoomMinimo]
  );

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
  }, []);

  return { handleWheel, handleDragOver };
}