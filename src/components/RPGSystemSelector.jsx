import React from 'react';
import { 
  Box, 
  Typography, 
  Button, 
  Collapse,
  Alert 
} from '@mui/material';
import { ExpandMore } from '@mui/icons-material';
import SheetSelector from './sheets/SheetSelector';

// Sistema de versionamento: FIX - Corrige problema de primeira visita
// Antes: Usuário via sistema clássico na primeira vez
// Agora: Usuário sempre vê seletor na primeira visita

export const RPGSystemSelector = ({ 
  isSelectorExpanded,
  isFirstTime,
  rpgSystem,
  handleSystemChange,
  character,
  isChangingSystem,
  isMobile
}) => {
  const handleExpandSelector = () => {
    console.log('[RPGSystemSelector] expandindo seletor');
    handleSystemChange('expand_selector');
  };

  // Nome legível do sistema atual
  const systemName = rpgSystem === 'year_zero' ? 'Year Zero Engine'
    : rpgSystem === 'feiticeiros' ? 'Feiticeiros & Maldições'
    : 'Sistema Clássico';

  // sx compartilhado do botão (evita duplicação entre os 2 cards)
  const buttonSx = {
    borderRadius: 2,
    backgroundColor: 'primary.main',
    color: '#fff',
    fontWeight: 600,
    textTransform: 'none',
    px: { xs: 2.5, sm: 4 },
    py: { xs: 1, sm: 1.5 },
    fontSize: { xs: '0.85rem', sm: '1rem' },
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    '&:hover': {
      backgroundColor: 'primary.dark',
      transform: 'translateY(-2px)',
      boxShadow: '0 6px 16px rgba(0,0,0,0.2)'
    },
    '&:disabled': {
      backgroundColor: 'action.disabled',
      transform: 'none',
      boxShadow: 'none'
    },
    transition: 'all 0.3s ease'
  };

  // Card compartilhado dos casos 1 e 3 (mesma estrutura visual)
  // `horizontal: true` + mobile → vira barra compacta (label + nome + botão)
  const renderCard = ({ title, description, buttonLabel, horizontal = false }) => {
    // Mobile + horizontal: barra compacta com info à esquerda e botão à direita
    if (isMobile && horizontal) {
      return (
        <Box sx={{
          mb: 2,
          p: 2,
          borderRadius: 2,
          backgroundColor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          gap: 1.5
        }}>
          <Box sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 3,
            background: (theme) => `linear-gradient(90deg, ${theme.palette.primary.main} 0%, ${theme.palette.secondary.main} 100%)`,
            opacity: 0.8
          }} />

          <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
            <Typography
              variant="caption"
              sx={{
                color: 'text.secondary',
                fontSize: '0.7rem',
                display: 'block',
                mb: 0.25
              }}
            >
              Sistema Atual
            </Typography>
            <Typography
              variant="body1"
              sx={{
                fontWeight: 700,
                color: 'primary.main',
                fontSize: '0.95rem',
                lineHeight: 1.2,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {systemName}
            </Typography>
          </Box>

          <Button
            variant="contained"
            size="small"
            onClick={handleExpandSelector}
            startIcon={<ExpandMore sx={{ fontSize: '18px !important' }} />}
            disabled={isChangingSystem}
            sx={{
              flexShrink: 0,
              borderRadius: 2,
              backgroundColor: 'primary.main',
              color: '#fff',
              fontWeight: 600,
              textTransform: 'none',
              px: 1.5,
              py: 0.75,
              fontSize: '0.8rem',
              minWidth: 0,
              boxShadow: 'none',
              '&:hover': {
                backgroundColor: 'primary.dark',
                boxShadow: 'none'
              },
              '&:disabled': {
                backgroundColor: 'action.disabled'
              }
            }}
          >
            {isChangingSystem ? 'Aguarde...' : 'Trocar'}
          </Button>
        </Box>
      );
    }

    // Layout padrão (desktop ou card CTA de primeira visita)
    return (
      <Box sx={{ 
        textAlign: 'center', 
        mb: { xs: 2, sm: 4 },
        p: { xs: 2, sm: 4 },
        borderRadius: 3,
        backgroundColor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <Box sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 4,
          background: (theme) => `linear-gradient(90deg, ${theme.palette.primary.main} 0%, ${theme.palette.secondary.main} 100%)`,
          opacity: 0.8
        }} />

        <Typography 
          variant="h6" 
          sx={{ 
            mb: 0.5,
            mt: 0.5,
            fontWeight: 600,
            color: 'text.primary',
            fontSize: { xs: '1rem', sm: '1.25rem' },
            lineHeight: 1.3
          }}
        >
          {title}
        </Typography>

        <Typography 
          variant="body2" 
          sx={{ 
            mb: { xs: 1.5, sm: 3 },
            color: 'text.secondary',
            fontSize: { xs: '0.8rem', sm: '0.875rem' },
            maxWidth: 400,
            mx: 'auto'
          }}
        >
          {description}
        </Typography>

        <Button
          variant="contained"
          size={isMobile ? 'medium' : 'large'}
          onClick={handleExpandSelector}
          startIcon={<ExpandMore />}
          disabled={isChangingSystem}
          sx={buttonSx}
        >
          {buttonLabel}
        </Button>
      </Box>
    );
  };

  // Caso 1: Primeira visita e seletor não está expandido
  if (isFirstTime && !isSelectorExpanded) {
    return renderCard({
      title: 'Escolha seu Sistema RPG',
      description: 'Esta é sua primeira vez nesta ficha! Escolha o sistema RPG que melhor se adapta ao seu personagem.',
      buttonLabel: isChangingSystem ? 'Aguarde...' : 'Escolher Sistema RPG'
    });
  }

  // Caso 2: Seletor está expandido (mostrando opções)
  if (isSelectorExpanded) {
    return (
      <Collapse in={isSelectorExpanded} timeout="auto" unmountOnExit>
        <Box sx={{ mb: 4 }}>
          {isFirstTime && (
            <Alert severity="info" sx={{ mb: 2 }}>
              <Typography variant="body2">
                <strong>Primeira vez aqui?</strong> Escolha o sistema RPG que melhor se adapta ao seu personagem. 
                Você poderá trocar a qualquer momento!
              </Typography>
            </Alert>
          )}
          <SheetSelector
            currentSystem={rpgSystem}
            onSystemChange={handleSystemChange}
            character={character}
            isSaving={isChangingSystem}
          />
        </Box>
      </Collapse>
    );
  }

  // Caso 3: Sistema já escolhido, seletor não expandido
  if (rpgSystem && !isFirstTime) {
    return renderCard({
      title: (
        <>
          Sistema Atual:{' '}
          <Box component="span" sx={{ color: 'primary.main', fontWeight: 700 }}>
            {systemName}
          </Box>
        </>
      ),
      description: 'Não é o que você esperava? Experimente outro estilo de sistema RPG!',
      buttonLabel: isChangingSystem ? 'Aguarde...' : 'Trocar Sistema RPG',
      horizontal: true
    });
  }

  // Caso 4: Fallback - não deveria acontecer
  console.warn('[RPGSystemSelector] Estado inválido detectado');
  return null;
};