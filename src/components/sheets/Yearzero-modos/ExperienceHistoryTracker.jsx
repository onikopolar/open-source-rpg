// Arquivo: ExperienceHistoryTracker.jsx
// Versão: 1.1.0 - FIX: Tamanhos responsivos em mobile (compacta título, botões, paddings)

import React, { useState, useEffect, memo } from 'react';
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';

const PALETA_PRINCIPAL = {
  atributo: '#ff6b35',
  habilidade: '#1976d2',
  fundo: 'rgba(18, 23, 33, 0.98)',
  texto: 'rgba(255, 255, 255, 0.95)',
  borda: 'rgba(255, 107, 53, 0.3)',
  destaque: '#ff8c5a',
  fundo_input: 'rgba(25, 30, 40, 0.9)'
};

const ExperienceHistoryTracker = memo(({ 
  experienceSquares = [], 
  historySquares = [], 
  onExperienceUpdate,
  onHistoryUpdate,
  isMobile = false
}) => {
  const [localExperienceSquares, setLocalExperienceSquares] = useState(() => 
    experienceSquares.length === 10 ? experienceSquares : Array(10).fill(false)
  );
  
  const [localHistorySquares, setLocalHistorySquares] = useState(() => 
    historySquares.length === 3 ? historySquares : Array(3).fill(false)
  );

  useEffect(() => {
    if (experienceSquares.length === 10) {
      setLocalExperienceSquares([...experienceSquares]);
    }
  }, [experienceSquares]);

  useEffect(() => {
    if (historySquares.length === 3) {
      setLocalHistorySquares([...historySquares]);
    }
  }, [historySquares]);

  const handleSquareClick = (index, squaresArray, setLocalSquares, updateFunction, maxSquares) => {
    if (!updateFunction) return;
    
    const newSquares = [...squaresArray];
    const isCurrentlyActive = newSquares[index];
    
    if (isCurrentlyActive) {
      for (let i = index; i < maxSquares; i++) {
        newSquares[i] = false;
      }
    } else {
      for (let i = 0; i <= index; i++) {
        newSquares[i] = true;
      }
    }
    
    setLocalSquares(newSquares);
    updateFunction(newSquares);
  };

  const getActiveCount = (squares) => squares.filter(s => s).length;

  // Tamanhos responsivos
  const expSquareSize = isMobile ? 16 : 20;
  const expSquareFontSize = isMobile ? '0.55rem' : '0.65rem';
  const histSquareSize = isMobile ? 18 : 24;
  const histSquareFontSize = isMobile ? '0.6rem' : '0.75rem';
  const gridGap = isMobile ? '2px' : '4px';
  const gridPadding = isMobile ? 0 : '0 4px';

  const renderExperienceSquares = () => {
    return localExperienceSquares.map((isActive, index) => {
      const squareNumber = index + 1;
      
      return (
        <Box key={index} display="flex" flexDirection="column" alignItems="center">
          <Box 
            sx={{
              width: expSquareSize,
              height: expSquareSize,
              border: `1.5px solid ${isActive ? '#639EC2' : 'rgba(255, 255, 255, 0.2)'}`,
              borderRadius: '1px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'border-color 0.15s ease',
              backgroundColor: isActive ? '#639EC2' : 'transparent',
              '&:hover': {
                borderColor: '#639EC2',
              }
            }}
            onClick={() => handleSquareClick(index, localExperienceSquares, setLocalExperienceSquares, onExperienceUpdate, 10)}
          >
            <Typography 
              sx={{ 
                color: isActive ? '#fff' : 'rgba(255, 255, 255, 0.5)',
                fontWeight: isActive ? 800 : 500,
                fontSize: expSquareFontSize,
              }}
            >
              {squareNumber}
            </Typography>
          </Box>
        </Box>
      );
    });
  };

  const renderHistorySquares = () => {
    return localHistorySquares.map((isActive, index) => {
      const squareNumber = index + 1;
      
      return (
        <Box key={index} sx={{ 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center',
          flex: '1',
          maxWidth: '33%'
        }}>
          <Box 
            sx={{
              width: histSquareSize,
              height: histSquareSize,
              border: `1.5px solid ${isActive ? '#4ECDC4' : 'rgba(255, 255, 255, 0.2)'}`,
              borderRadius: '1px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'border-color 0.15s ease',
              backgroundColor: isActive ? '#4ECDC4' : 'transparent',
              '&:hover': {
                borderColor: '#4ECDC4',
              }
            }}
            onClick={() => handleSquareClick(index, localHistorySquares, setLocalHistorySquares, onHistoryUpdate, 3)}
          >
            <Typography 
              sx={{ 
                color: isActive ? '#fff' : 'rgba(255, 255, 255, 0.5)',
                fontWeight: isActive ? 800 : 500,
                fontSize: histSquareFontSize,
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
        {/* Cabeçalho */}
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
            Experiência & História
          </Typography>
        </Box>

        {/* Experiência - topo */}
        <Box 
          sx={{ 
            mb: isMobile ? 0.75 : 1.5,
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
                backgroundColor: '#639EC2',
              }} 
            />
            <Typography 
              sx={{ 
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: isMobile ? '0.4px' : '0.8px',
                color: '#639EC2',
                fontSize: isMobile ? '0.65rem' : '0.75rem',
              }}
            >
              Experiência
            </Typography>
            <Typography 
              sx={{ 
                fontSize: isMobile ? '0.6rem' : '0.65rem',
                fontWeight: 700,
                color: 'rgba(255, 255, 255, 0.6)',
                ml: 0.5,
              }}
            >
              {getActiveCount(localExperienceSquares)}/10
            </Typography>
          </Box>
          
          <Box 
            sx={{ 
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 1fr)',
              gridTemplateRows: 'repeat(2, 1fr)',
              gap: gridGap,
              justifyContent: 'center',
              alignItems: 'center',
              width: '100%',
              padding: gridPadding
            }}
          >
            {renderExperienceSquares()}
          </Box>
        </Box>

        {/* Separador horizontal sutil */}
        <Box 
          sx={{ 
            height: '1px',
            width: '100%',
            background: 'rgba(255, 255, 255, 0.05)',
            mb: isMobile ? 0.75 : 1.5
          }} 
        />

        {/* História - base */}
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
                backgroundColor: '#4ECDC4',
              }} 
            />
            <Typography 
              sx={{ 
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: isMobile ? '0.4px' : '0.8px',
                color: '#4ECDC4',
                fontSize: isMobile ? '0.65rem' : '0.75rem',
              }}
            >
              História
            </Typography>
            <Typography 
              sx={{ 
                fontSize: isMobile ? '0.6rem' : '0.65rem',
                fontWeight: 700,
                color: 'rgba(255, 255, 255, 0.6)',
                ml: 0.5,
              }}
            >
              {getActiveCount(localHistorySquares)}/3
            </Typography>
          </Box>
          
          <Box 
            sx={{ 
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              width: '100%',
              padding: gridPadding
            }}
          >
            {renderHistorySquares()}
          </Box>
        </Box>
      </Box>
    </Box>
  );
});

ExperienceHistoryTracker.propTypes = {
  experienceSquares: PropTypes.arrayOf(PropTypes.bool),
  historySquares: PropTypes.arrayOf(PropTypes.bool),
  onExperienceUpdate: PropTypes.func,
  onHistoryUpdate: PropTypes.func,
  isMobile: PropTypes.bool,
};

export default ExperienceHistoryTracker;

export const experienceHistoryStyles = (theme) => ({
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