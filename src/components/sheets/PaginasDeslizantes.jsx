// Páginas em cards com a próxima à mostra, título e pontos no topo.
// Uso: <PaginasDeslizantes paginas={[{ chave, titulo, conteudo, ajustar? }, ...]} />
//   ajustar: true  -> o conteúdo é escalado para caber no card e centralizado
//   ajustar: false -> o conteúdo rola normalmente dentro do card
//   estiloCard: estilo (sx) do card, definido por cada ficha. Sem ele o card é transparente.
// Com mouse, uma barra de rolagem horizontal fina aparece embaixo como dica de que
// dá para ir para o lado. Em telas de toque ela fica escondida.
import React from 'react';
import { Box } from '@mui/material';
import { useSwipePaginas } from '../../hooks/useSwipePaginas';
import AjustarAoEspaco from './AjustarAoEspaco';

function PaginasDeslizantes({ paginas, indiceInicial = 0, altura = '100%', estiloCard = {} }) {
  const { containerRef, indice, irPara, propsContainer } = useSwipePaginas({
    total: paginas.length,
    indiceInicial,
  });

  return (
    <Box sx={{ width: '100%', height: altura, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          px: '14px',
          py: 1,
        }}
      >
        <Box component="span" sx={{ fontSize: '0.9rem', fontWeight: 600 }}>
          {paginas[indice]?.titulo}
        </Box>
        <Box role="tablist" sx={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {paginas.map((p, i) => (
            <Box
              key={p.chave}
              component="button"
              type="button"
              role="tab"
              aria-label={p.titulo}
              aria-selected={i === indice}
              onClick={() => irPara(i)}
              sx={{
                p: 0,
                border: 0,
                height: '6px',
                width: i === indice ? '16px' : '6px',
                borderRadius: '3px',
                bgcolor: i === indice ? 'primary.main' : 'text.disabled',
                cursor: 'pointer',
                transition: 'width 150ms',
              }}
            />
          ))}
        </Box>
      </Box>

      <Box
        ref={containerRef}
        {...propsContainer}
        sx={{
          position: 'relative',
          display: 'flex',
          flex: 1,
          minHeight: 0,
          pb: '12px',
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollSnapType: 'x mandatory',
          scrollPaddingLeft: '12px',
          overscrollBehaviorX: 'contain',
          WebkitOverflowScrolling: 'touch',
          outline: 'none',
          // Telas de toque: sem barra, o gesto de arrastar já é a dica.
          '@media (hover: none), (pointer: coarse)': {
            scrollbarWidth: 'none',
            '&::-webkit-scrollbar': { display: 'none' },
          },
          // Mouse: barra fina visível embaixo, no mesmo estilo da barra vertical da ficha.
          '@media (hover: hover) and (pointer: fine)': {
            scrollbarWidth: 'thin',
            scrollbarColor: 'rgba(255, 255, 255, 0.3) rgba(255, 255, 255, 0.08)',
            '&::-webkit-scrollbar': { height: '10px' },
            '&::-webkit-scrollbar-track': {
              background: 'rgba(255, 255, 255, 0.08)',
              borderRadius: '5px',
            },
            '&::-webkit-scrollbar-thumb': {
              background: 'rgba(255, 255, 255, 0.3)',
              borderRadius: '5px',
            },
            '&::-webkit-scrollbar-thumb:hover': {
              background: 'rgba(255, 255, 255, 0.5)',
            },
          },
        }}
      >
        {paginas.map((p) => (
          <Box
            key={p.chave}
            role="tabpanel"
            sx={{
              flex: '0 0 calc(100% - 40px)',
              ml: '12px',
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '12px',
              overflowX: 'hidden',
              overflowY: p.ajustar ? 'hidden' : 'auto',
              scrollSnapAlign: 'start',
              scrollSnapStop: 'always',
              ...estiloCard,
            }}
          >
            {p.ajustar ? <AjustarAoEspaco>{p.conteudo}</AjustarAoEspaco> : p.conteudo}
          </Box>
        ))}
        <Box sx={{ flex: '0 0 28px' }} />
      </Box>
    </Box>
  );
}

export default React.memo(PaginasDeslizantes);
