// Hook de páginas deslizantes (swipe): toque via scroll-snap nativo,
// arrasto com mouse e setas do teclado. Reutilizável em qualquer lugar.
// O "passo" entre páginas é medido no DOM, então funciona com páginas
// que não ocupam 100% da largura (próxima página à mostra).
// Ao montar, rola direto (sem animação) para a página indicada em indiceInicial.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const LIMITE_ARRASTO = 6;
const SELETOR_INTERATIVO =
  'input, textarea, select, button, a, label, [contenteditable="true"], [role="button"]';

export function useSwipePaginas({ total, indiceInicial = 0 } = {}) {
  const containerRef = useRef(null);
  const [indice, setIndice] = useState(indiceInicial);
  const indiceRef = useRef(indiceInicial);
  const rafRef = useRef(null);
  const ignorarCliqueRef = useRef(false);
  const arrastoRef = useRef({ ativo: false, iniciou: false, startX: 0, startScroll: 0, pointerId: null });

  const medirPasso = useCallback(() => {
    const el = containerRef.current;
    if (!el) return 0;
    const filhos = el.children;
    if (filhos.length > 1) {
      const passo = filhos[1].offsetLeft - filhos[0].offsetLeft;
      if (passo > 0) return passo;
    }
    return el.clientWidth;
  }, []);

  const irPara = useCallback((i, suave = true) => {
    const el = containerRef.current;
    if (!el) return;
    const alvo = Math.max(0, Math.min(total - 1, i));
    el.scrollTo({ left: alvo * medirPasso(), behavior: suave ? 'smooth' : 'auto' });
  }, [total, medirPasso]);

  const onScroll = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const el = containerRef.current;
      const passo = medirPasso();
      if (!el || !passo) return;
      const novo = Math.max(0, Math.min(total - 1, Math.round(el.scrollLeft / passo)));
      if (novo !== indiceRef.current) {
        indiceRef.current = novo;
        setIndice(novo);
      }
    });
  }, [medirPasso, total]);

  // Posiciona na página inicial uma única vez, ao montar.
  useLayoutEffect(() => {
    if (indiceInicial > 0) irPara(indiceInicial, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const realinhar = () => irPara(indiceRef.current, false);
    window.addEventListener('resize', realinhar);
    return () => {
      window.removeEventListener('resize', realinhar);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [irPara]);

  const onPointerDown = useCallback((e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (e.target.closest(SELETOR_INTERATIVO)) return;
    const el = containerRef.current;
    if (!el) return;
    arrastoRef.current = {
      ativo: true,
      iniciou: false,
      startX: e.clientX,
      startScroll: el.scrollLeft,
      pointerId: e.pointerId,
    };
  }, []);

  const onPointerMove = useCallback((e) => {
    const a = arrastoRef.current;
    const el = containerRef.current;
    if (!a.ativo || !el) return;
    const dx = e.clientX - a.startX;
    if (!a.iniciou) {
      if (Math.abs(dx) < LIMITE_ARRASTO) return;
      a.iniciou = true;
      el.style.scrollSnapType = 'none';
      el.style.cursor = 'grabbing';
      el.style.userSelect = 'none';
      try { el.setPointerCapture(a.pointerId); } catch (_) { /* ignora */ }
    }
    el.scrollLeft = a.startScroll - dx;
  }, []);

  const finalizarArrasto = useCallback(() => {
    const a = arrastoRef.current;
    const el = containerRef.current;
    if (!a.ativo) return;
    a.ativo = false;
    if (!a.iniciou || !el) return;
    a.iniciou = false;
    ignorarCliqueRef.current = true;
    setTimeout(() => { ignorarCliqueRef.current = false; }, 0);
    el.style.scrollSnapType = '';
    el.style.cursor = '';
    el.style.userSelect = '';
    try { el.releasePointerCapture(a.pointerId); } catch (_) { /* ignora */ }
    const passo = medirPasso();
    irPara(passo ? Math.round(el.scrollLeft / passo) : 0);
  }, [irPara, medirPasso]);

  const onClickCapture = useCallback((e) => {
    if (ignorarCliqueRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  const onKeyDown = useCallback((e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); irPara(indiceRef.current + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); irPara(indiceRef.current - 1); }
  }, [irPara]);

  return {
    containerRef,
    indice,
    irPara,
    propsContainer: {
      onScroll,
      onPointerDown,
      onPointerMove,
      onPointerUp: finalizarArrasto,
      onPointerCancel: finalizarArrasto,
      onClickCapture,
      onKeyDown,
      tabIndex: 0,
    },
  };
}

export default useSwipePaginas;
