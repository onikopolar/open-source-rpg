// Arquivo: HealthStressTracker.jsx
// Versão: 2.4.0 - FIX: Tamanhos responsivos em mobile (compacta título, botões, paddings)

import React, { useState, useEffect, useCallback, memo } from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';
import {
  Favorite as HealthIcon,
  Psychology as StressIcon,
} from '@mui/icons-material';

const DEFAULT_PALETTE = {
  atributo: '#ff6b35',
  habilidade: '#1976d2',
  fundo: 'rgba(18, 23, 33, 0.98)',
  texto: 'rgba(255, 255, 255, 0.95)',
  borda: 'rgba(255, 107, 53, 0.3)',
  destaque: '#ff8c5a',
  fundo_input: 'rgba(25, 30, 40, 0.9)'
};

const normalizeSquares = (input) => {
  const arr = Array.isArray(input) ? input : [];
  const normalized = Array(10).fill(false);
  for (let i = 0; i < Math.min(arr.length, 10); i++) {
    normalized[i] = Boolean(arr[i]);
  }
  return normalized;
};

/**
 * Subcomponente individual para rastreador de Vida ou Estresse.
 */
const Tracker = memo(({ label, icon, type, squares, onUpdate, isMobile }) => {
  const activeColor = type === 'health' ? '#4caf50' : '#ff6b35';
  const IconComponent = icon;

  const getActiveCount = (squares) => squares.filter(s => s).length;

  const handleSquareClick = (index) => {
    if (!onUpdate) return;
    const newSquares = [...squares];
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
    onUpdate(newSquares);
  };

  // Tamanhos responsivos
  const squareSize = isMobile ? 16 : 20;
  const squareFontSize = isMobile ? '0.55rem' : '0.65rem';
  const gridGap = isMobile ? '2px' : '4px';
  const gridPadding = isMobile ? 0 : '0 4px';

  return (
    <Box display="flex" flexDirection="column" alignItems="center" width="100%">
      <Box display="flex" alignItems="center" mb={isMobile ? 0.5 : 1} justifyContent="center" gap={0.5}>
        <IconComponent sx={{ fontSize: isMobile ? '0.7rem' : '0.8rem', color: activeColor }} />
        <Typography
          sx={{
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: isMobile ? '0.4px' : '0.8px',
            color: activeColor,
            fontSize: isMobile ? '0.65rem' : '0.75rem',
          }}
        >
          {label}
        </Typography>
        <Typography
          sx={{
            fontSize: isMobile ? '0.6rem' : '0.65rem',
            fontWeight: 700,
            color: 'rgba(255, 255, 255, 0.6)',
            ml: 0.5,
          }}
        >
          {getActiveCount(squares)}/10
        </Typography>
      </Box>

      <Box
        display="grid"
        gridTemplateColumns="repeat(5, 1fr)"
        gridTemplateRows="repeat(2, 1fr)"
        gap={gridGap}
        justifyContent="center"
        width="100%"
        padding={gridPadding}
      >
        {squares.map((isActive, index) => {
          const squareNumber = index + 1;
          return (
            <Box key={index} display="flex" flexDirection="column" alignItems="center">
              <Box
                sx={{
                  width: squareSize,
                  height: squareSize,
                  border: `1.5px solid ${isActive ? activeColor : 'rgba(255, 255, 255, 0.2)'}`,
                  borderRadius: '1px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: onUpdate ? 'pointer' : 'not-allowed',
                  transition: 'border-color 0.15s ease',
                  backgroundColor: isActive ? activeColor : 'transparent',
                  '&:hover': {
                    borderColor: onUpdate ? activeColor : 'rgba(255, 255, 255, 0.2)',
                  },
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
        })}
      </Box>
    </Box>
  );
});

Tracker.propTypes = {
  label: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
  type: PropTypes.oneOf(['health', 'stress']).isRequired,
  squares: PropTypes.arrayOf(PropTypes.bool).isRequired,
  onUpdate: PropTypes.func,
  isMobile: PropTypes.bool,
};

const HealthStressTracker = memo(({
  healthSquares = [],
  stressSquares = [],
  onHealthUpdate,
  onStressUpdate,
  isMobile = false
}) => {
  const [localHealthSquares, setLocalHealthSquares] = useState(() =>
    normalizeSquares(healthSquares)
  );
  const [localStressSquares, setLocalStressSquares] = useState(() =>
    normalizeSquares(stressSquares)
  );

  useEffect(() => {
    setLocalHealthSquares(normalizeSquares(healthSquares));
  }, [healthSquares]);

  useEffect(() => {
    setLocalStressSquares(normalizeSquares(stressSquares));
  }, [stressSquares]);

  const handleHealthUpdate = useCallback((newSquares) => {
    setLocalHealthSquares(newSquares);
    onHealthUpdate?.(newSquares);
  }, [onHealthUpdate]);

  const handleStressUpdate = useCallback((newSquares) => {
    setLocalStressSquares(newSquares);
    onStressUpdate?.(newSquares);
  }, [onStressUpdate]);

  return (
    <Box
      sx={{
        width: '100%',
        maxWidth: 360,
        margin: '0 auto',
        fontFamily: '"Segoe UI", Roboto, sans-serif',
      }}
    >
      <Box
        sx={{
          p: isMobile ? 0.75 : 1.5,
          backgroundColor: DEFAULT_PALETTE.fundo,
          border: `1px solid ${DEFAULT_PALETTE.borda}`,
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
            background: `linear-gradient(90deg, ${DEFAULT_PALETTE.atributo}, ${DEFAULT_PALETTE.habilidade})`,
          },
        }}
      >
        {/* Cabeçalho — compacto em mobile */}
        <Box sx={{ textAlign: 'center', mb: isMobile ? 0.75 : 1.5 }}>
          <Typography
            sx={{
              fontWeight: 800,
              letterSpacing: isMobile ? '0.4px' : '1px',
              textTransform: 'uppercase',
              color: DEFAULT_PALETTE.texto,
              fontSize: isMobile ? '0.7rem' : '0.9rem',
              borderBottom: `1px solid ${DEFAULT_PALETTE.atributo}`,
              display: 'inline-block',
              pb: 0.3,
            }}
          >
            Vida & Estresse
          </Typography>
        </Box>

        <Box
          display="flex"
          flexDirection={isMobile ? 'column' : 'row'}
          gap={isMobile ? 1 : 1.5}
          alignItems={isMobile ? 'center' : 'flex-start'}
          width="100%"
        >
          <Box flex={isMobile ? '0 0 auto' : 1} minWidth={0} width={isMobile ? '100%' : 'auto'}>
            <Tracker
              label="Vida"
              icon={HealthIcon}
              type="health"
              squares={localHealthSquares}
              onUpdate={handleHealthUpdate}
              isMobile={isMobile}
            />
          </Box>

          {!isMobile && (
            <Box
              sx={{
                width: '1px',
                height: '100px',
                background: 'rgba(255, 255, 255, 0.05)',
                alignSelf: 'center',
              }}
            />
          )}

          <Box flex={isMobile ? '0 0 auto' : 1} minWidth={0} width={isMobile ? '100%' : 'auto'}>
            <Tracker
              label="Estresse"
              icon={StressIcon}
              type="stress"
              squares={localStressSquares}
              onUpdate={handleStressUpdate}
              isMobile={isMobile}
            />
          </Box>
        </Box>
      </Box>
    </Box>
  );
});

HealthStressTracker.propTypes = {
  healthSquares: PropTypes.arrayOf(PropTypes.bool),
  stressSquares: PropTypes.arrayOf(PropTypes.bool),
  onHealthUpdate: PropTypes.func,
  onStressUpdate: PropTypes.func,
  isMobile: PropTypes.bool,
};

export default HealthStressTracker;

export const healthStressStyles = (theme) => ({
  container: {
    width: '100%',
    maxWidth: 360,
    margin: '0 auto',
  },
  contentBox: {
    p: 1.5,
    backgroundColor: DEFAULT_PALETTE.fundo,
    border: `1px solid ${DEFAULT_PALETTE.borda}`,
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
      background: `linear-gradient(90deg, ${DEFAULT_PALETTE.atributo}, ${DEFAULT_PALETTE.habilidade})`,
    }
  }
});