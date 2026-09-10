// Arquivo: RadiationTracker.jsx
// Versão: 1.1.0 - FIX: Tamanhos responsivos em mobile (compacta título, botões, paddings)

import React, { useState, useEffect, memo } from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';
import { Warning as WarningIcon } from '@mui/icons-material';

const PALETA_PRINCIPAL = {
  atributo: '#ff6b35',
  habilidade: '#1976d2',
  fundo: 'rgba(18, 23, 33, 0.98)',
  texto: 'rgba(255, 255, 255, 0.95)',
  borda: 'rgba(255, 107, 53, 0.3)',
  destaque: '#ff8c5a',
  fundo_input: 'rgba(25, 30, 40, 0.9)'
};

const RadiationTracker = memo(({ 
  radiationSquares = [], 
  onRadiationUpdate,
  isMobile = false
}) => {
  const [localSquares, setLocalSquares] = useState(() => 
    radiationSquares.length === 10 ? radiationSquares : Array(10).fill(false)
  );

  useEffect(() => {
    if (radiationSquares.length === 10) {
      setLocalSquares([...radiationSquares]);
    }
  }, [radiationSquares]);

  const handleSquareClick = (index) => {
    if (!onRadiationUpdate) return;
    
    const newSquares = [...localSquares];
    const isCurrentlyActive = newSquares[index];
    
    if (isCurrentlyActive) {
      for (let i = index; i < newSquares.length; i++) {
        newSquares[i] = false;
      }
    } else {
      for (let i = 0; i <= index; i++) {
        newSquares[i] = true;
      }
    }
    
    setLocalSquares(newSquares);
    onRadiationUpdate(newSquares);
  };

  const getActiveCount = (squares) => squares.filter(s => s).length;

  // Tamanhos responsivos
  const squareSize = isMobile ? 16 : 20;
  const squareFontSize = isMobile ? '0.55rem' : '0.65rem';
  const squareRowHeight = isMobile ? 38 : 51;
  const gridColumnGap = isMobile ? '2px' : '4px';
  const gridRowGap = '2px';
  const gridPadding = isMobile ? 0 : '0 4px';

  const renderSquares = () => {
    return localSquares.map((isActive, index) => {
      const squareNumber = index + 1;
      const isHighRadiation = squareNumber >= 8;
      
      return (
        <Box key={index} 
          sx={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center',
            justifyContent: 'center',
            height: squareRowHeight
          }}
        >
          <Box 
            sx={{
              width: squareSize,
              height: squareSize,
              border: `1.5px solid ${isActive ? '#9c27b0' : 'rgba(255, 255, 255, 0.2)'}`,
              borderRadius: '1px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'border-color 0.15s ease',
              backgroundColor: isActive ? '#9c27b0' : 'transparent',
              position: 'relative',
              '&:hover': {
                borderColor: '#9c27b0',
              },
              ...(isHighRadiation && !isActive && {
                '&::before': {
                  content: '""',
                  position: 'absolute',
                  top: 2,
                  right: 2,
                  width: 4,
                  height: 4,
                  backgroundColor: '#ff4757',
                  borderRadius: '50%',
                }
              })
            }}
            onClick={() => handleSquareClick(index)}
          >
            <Typography 
              sx={{ 
                color: isActive ? '#fff' : 'rgba(255, 255, 255, 0.5)',
                fontWeight: isActive ? 800 : 500,
                fontSize: squareFontSize,
              }}
            >
              {squareNumber}
            </Typography>
          </Box>
        </Box>
      );
    });
  };

  return (
    <Box 
      sx={{ 
        width: '100%',
        maxWidth: 360,
        margin: '0 auto',
        fontFamily: '"Segoe UI", Roboto, sans-serif'
      }}
    >
      <Box 
        sx={{ 
          p: isMobile ? 0.75 : 1.5,
          backgroundColor: PALETA_PRINCIPAL.fundo,
          border: `1px solid ${PALETA_PRINCIPAL.borda}`,
          borderRadius: '1px',
          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.4)',
          backdropFilter: 'blur(4px)',
          position: 'relative',
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '1px',
            background: `linear-gradient(90deg, ${PALETA_PRINCIPAL.atributo}, ${PALETA_PRINCIPAL.habilidade})`,
          }
        }}
      >
        <Box sx={{ textAlign: 'center', mb: isMobile ? 0.75 : 1.5 }}>
          <Typography 
            sx={{
              fontWeight: 800,
              letterSpacing: isMobile ? '0.4px' : '1px',
              textTransform: 'uppercase',
              color: PALETA_PRINCIPAL.texto,
              fontSize: isMobile ? '0.7rem' : '0.9rem',
              borderBottom: `1px solid ${PALETA_PRINCIPAL.atributo}`,
              display: 'inline-block',
              pb: 0.3
            }}
          >
            Radiação
          </Typography>
        </Box>

        <Box 
          sx={{ 
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}
        >
          <Box 
            sx={{ 
              display: 'flex',
              alignItems: 'center',
              mb: isMobile ? 0.5 : 1,
              width: '100%',
              justifyContent: 'center',
              gap: 0.5
            }}
          >
            <Box 
              sx={{ 
                width: 4,
                height: 4,
                borderRadius: '50%',
                backgroundColor: '#9c27b0',
              }} 
            />
            <WarningIcon sx={{ 
              fontSize: isMobile ? 12 : 14,
              color: '#9c27b0',
              mr: 0.3
            }} />
            <Typography 
              sx={{ 
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: isMobile ? '0.4px' : '0.8px',
                color: '#9c27b0',
                fontSize: isMobile ? '0.65rem' : '0.75rem',
              }}
            >
              Radiação
            </Typography>
            <Typography 
              sx={{ 
                fontSize: isMobile ? '0.6rem' : '0.65rem',
                fontWeight: 700,
                color: 'rgba(255, 255, 255, 0.6)',
                ml: 0.5,
              }}
            >
              {getActiveCount(localSquares)}/10
            </Typography>
          </Box>
          
          <Box 
            sx={{ 
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 1fr)',
              gridTemplateRows: 'repeat(2, auto)',
              rowGap: gridRowGap,
              columnGap: gridColumnGap,
              justifyContent: 'center',
              alignItems: 'center',
              width: '100%',
              padding: gridPadding
            }}
          >
            {renderSquares()}
          </Box>
          
          <Box 
            sx={{ 
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 0.5,
              mt: isMobile ? 0.5 : 1,
              pt: isMobile ? 0.5 : 1,
              width: '100%',
              borderTop: '1px solid rgba(255, 255, 255, 0.05)'
            }}
          >
            <Box sx={{ 
              width: isMobile ? 5 : 6,
              height: isMobile ? 5 : 6,
              borderRadius: '50%',
              backgroundColor: '#ff4757'
            }} />
            <Typography sx={{ 
              fontSize: isMobile ? '0.55rem' : '0.6rem',
              fontWeight: 600,
              color: 'rgba(255, 255, 255, 0.5)',
            }}>
              Nível 8+ = Perigoso
            </Typography>
          </Box>
        </Box>
      </Box>
    </Box>
  );
});

RadiationTracker.propTypes = {
  radiationSquares: PropTypes.arrayOf(PropTypes.bool),
  onRadiationUpdate: PropTypes.func,
  isMobile: PropTypes.bool,
};

export default RadiationTracker;

export const radiationStyles = (theme) => ({
  container: {
    width: '100%',
    maxWidth: 360,
    margin: '0 auto',
  },
  contentBox: {
    p: 1.5,
    backgroundColor: PALETA_PRINCIPAL.fundo,
    border: `1px solid ${PALETA_PRINCIPAL.borda}`,
    borderRadius: '1px',
    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.4)',
    backdropFilter: 'blur(4px)',
    position: 'relative',
    '&::before': {
      content: '""',
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: '1px',
      background: `linear-gradient(90deg, ${PALETA_PRINCIPAL.atributo}, ${PALETA_PRINCIPAL.habilidade})`,
    }
  }
});