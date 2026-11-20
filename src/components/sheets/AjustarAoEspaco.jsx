// Escala o conteúdo para caber no espaço disponível e o centraliza.
// Mede as "folhas" do conteúdo (elementos sem filhos), então funciona com
// layouts absolutos e com escalas internas. Compensa também escalas aplicadas
// por elementos de fora (ex.: scale(0.9) de um painel), medindo a proporção
// entre o tamanho na tela e o tamanho de layout. Reutilizável em qualquer ficha.
import React, { useCallback, useLayoutEffect, useRef } from 'react';
import { Box } from '@mui/material';

function AjustarAoEspaco({ children, escalaMax = 1.6, margem = 8 }) {
  const areaRef = useRef(null);
  const palcoRef = useRef(null);
  const rafRef = useRef(null);

  const ajustar = useCallback(() => {
    const area = areaRef.current;
    const palco = palcoRef.current;
    if (!area || !palco) return;
    const larguraArea = area.clientWidth;
    const alturaArea = area.clientHeight;
    if (!larguraArea || !alturaArea) return;

    palco.style.transform = 'none';
    const origem = palco.getBoundingClientRect();

    // Escala aplicada pelos elementos de fora: tamanho na tela / tamanho de layout.
    const k = palco.offsetWidth ? origem.width / palco.offsetWidth : 1;
    const ext = k > 0 ? k : 1;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    palco.querySelectorAll('*').forEach((el) => {
      if (el.childElementCount > 0) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 && r.height <= 1) return;
      minX = Math.min(minX, (r.left - origem.left) / ext);
      minY = Math.min(minY, (r.top - origem.top) / ext);
      maxX = Math.max(maxX, (r.right - origem.left) / ext);
      maxY = Math.max(maxY, (r.bottom - origem.top) / ext);
    });

    if (minX === Infinity) {
      palco.style.transform = '';
      return;
    }

    const largura = maxX - minX;
    const altura = maxY - minY;
    const escala = Math.min(
      (larguraArea - 2 * margem) / largura,
      (alturaArea - 2 * margem) / altura,
      escalaMax
    );
    const tx = (larguraArea - largura * escala) / 2 - minX * escala;
    const ty = (alturaArea - altura * escala) / 2 - minY * escala;
    palco.style.transform = `translate(${tx}px, ${ty}px) scale(${escala})`;
  }, [escalaMax, margem]);

  useLayoutEffect(() => {
    ajustar();
    const agendar = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(ajustar);
    };
    const observer = new ResizeObserver(agendar);
    if (areaRef.current) observer.observe(areaRef.current);
    if (palcoRef.current) observer.observe(palcoRef.current);
    return () => {
      observer.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [ajustar]);

  return (
    <Box ref={areaRef} sx={{ position: 'relative', flex: 1, minHeight: 0, width: '100%', overflow: 'hidden' }}>
      <Box ref={palcoRef} sx={{ position: 'absolute', top: 0, left: 0, width: '100%', transformOrigin: '0 0' }}>
        {children}
      </Box>
    </Box>
  );
}

export default React.memo(AjustarAoEspaco);
