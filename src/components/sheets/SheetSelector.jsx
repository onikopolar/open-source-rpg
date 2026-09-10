import React from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Chip,
  Alert,
  Tooltip,
  Button,
  LinearProgress
} from '@mui/material';
import CasinoIcon from '@mui/icons-material/Casino';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

/**
 * Componente para selecao do sistema RPG
 * Permite alternar entre Sistema Classico, Year Zero Engine e Feiticeiros & Maldições
 * Implementacao robusta e acessivel
 *
 * Layout:
 * - Desktop (md+): grid de 3 colunas
 * - Mobile: carrossel horizontal com scroll-snap (swipe estilo tinder)
 */
const SheetSelector = ({ 
  currentSystem, 
  onSystemChange, 
  character, 
  isSaving = false 
}) => {
  const rpgSystems = [
    {
      id: 'classic',
      name: 'Sistema Classico',
      description: 'Sistema tradicional com atributos e habilidades separadas. Ideal para D&D, Pathfinder e outros sistemas baseados em d20.',
      icon: <CasinoIcon sx={{ fontSize: 32 }} />,
      color: '#639EC2',
      features: [
        'Atributos separados (Forca, Destreza, Constituicao, etc)',
        'Habilidades individuais customizaveis',
        'Sistema d20 tradicional',
        'Ficha detalhada e expansivel'
      ],
      compatibleGames: ['D&D 5e', 'Pathfinder', 'Tormenta RPG', 'Old Dragon', '3D&T']
    },
    {
      id: 'year_zero',
      name: 'Year Zero Engine',
      description: 'Sistema moderno utilizado em Alien RPG, Mutant Year Zero e Forbidden Lands. Foca em dados de habilidade e mecanicas de push.',
      icon: <AutoAwesomeIcon sx={{ fontSize: 32 }} />,
      color: '#E74C3C',
      features: [
        'Sistema de dados base + dados de habilidade',
        'Mecanica de push de dados',
        'Controle de estresse e panes',
        'Sistema baseado em sucessos',
        'Design de diamante para atributos nucleares'
      ],
      compatibleGames: ['Alien RPG', 'Mutant Year Zero', 'Forbidden Lands', 'Vaesen', 'Twilight 2000']
    },
    {
      id: 'feiticeiros',
      name: 'Feiticeiros & Maldições',
      description: 'Sistema baseado no universo de Jujutsu Kaisen, focado em energia amaldiçoada, técnicas únicas e domínios expansion.',
      icon: <AutoAwesomeIcon sx={{ fontSize: 32 }} />,
      color: '#9B59B6',
      features: [
        'Sistema de Energia Amaldiçoada',
        'Técnicas Amaldiçoadas únicas',
        'Domínio Expansion',
        'Sistema de Grade (Grau 4 a Especial)',
        'Combate tático com maldições'
      ],
      compatibleGames: ['Jujutsu Kaisen RPG', 'Sistemas de anime']
    }
  ];

  const handleSystemChange = React.useCallback(async (systemId) => {
    if (!onSystemChange) {
      console.error('SheetSelector: Funcao onSystemChange nao fornecida');
      return;
    }

    if (isSaving) {
      console.warn('SheetSelector: Alteracao de sistema em andamento, ignorando clique');
      return;
    }

    if (systemId === currentSystem) {
      return;
    }

    if (!rpgSystems.find(system => system.id === systemId)) {
      console.error('SheetSelector: ID de sistema invalido', systemId);
      return;
    }

    try {
      console.log('[SheetSelector] trocando para', systemId);
      await onSystemChange(systemId);
    } catch (error) {
      console.error('SheetSelector: Erro ao mudar sistema:', error);
    }
  }, [currentSystem, isSaving, onSystemChange]);

  const getCurrentSystemData = React.useCallback(() => {
    return rpgSystems.find(system => system.id === currentSystem) || rpgSystems[0];
  }, [currentSystem]);

  const isSystemSelected = React.useCallback((systemId) => {
    return systemId === currentSystem;
  }, [currentSystem]);

  const getTooltipTitle = React.useCallback((system) => {
    if (isSaving) {
      return "Aguarde a conclusao da alteracao do sistema";
    }
    
    if (isSystemSelected(system.id)) {
      return "Sistema atualmente em uso";
    }
    
    return `Clique para usar ${system.name}`;
  }, [isSaving, isSystemSelected]);

  const currentSystemData = getCurrentSystemData();

  return (
    <Box sx={{ 
      marginBottom: 2.5, 
      padding: 2, 
      border: '2px solid #8c8c8c', 
      borderRadius: 2,
      backgroundColor: '#2b2b2b',
      boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
      background: 'linear-gradient(135deg, #2b2b2b 0%, #201E1E 100%)'
    }}>
      {/* Cabecalho da secao */}
      <Box sx={{ textAlign: 'center', marginBottom: 1.5 }}>
        <Typography 
          variant="h4" 
          sx={{ 
            fontWeight: 'bold', 
            color: '#639EC2', 
            marginBottom: 0.5,
            fontSize: { xs: '1.35rem', md: '1.6rem' },
            textShadow: '0 2px 4px rgba(0,0,0,0.5)'
          }}
        >
          Sistema RPG
        </Typography>
        <Typography 
          variant="body1" 
          color="#8c8c8c"
          sx={{ fontSize: { xs: '0.8rem', md: '0.85rem' } }}
        >
          Selecione o sistema de RPG para adaptar automaticamente sua ficha de personagem
        </Typography>
      </Box>

      {/* Indicador de carregamento */}
      {isSaving && (
        <Box sx={{ marginBottom: 1.5 }}>
          <Alert 
            severity="info" 
            sx={{ 
              marginBottom: 1.5, 
              borderRadius: 2,
              backgroundColor: '#181717',
              color: '#639EC2',
              border: '1px solid #639EC2',
              fontSize: '0.8rem',
              '& .MuiAlert-message': {
                width: '100%',
                color: '#639EC2',
                fontSize: '0.8rem'
              }
            }}
          >
            Convertendo ficha para o novo sistema... Aguarde.
          </Alert>
          <LinearProgress 
            sx={{ 
              height: 5, 
              borderRadius: 3,
              backgroundColor: '#8c8c8c',
              '& .MuiLinearProgress-bar': {
                backgroundColor: '#639EC2',
                background: 'linear-gradient(90deg, #639EC2, #9B59B6)'
              }
            }} 
          />
        </Box>
      )}

      {/* Sistema atual selecionado */}
      {currentSystemData && (
        <Box sx={{ 
          marginBottom: 1.5, 
          padding: 1.5, 
          backgroundColor: '#181717', 
          borderRadius: 1.5, 
          border: `2px solid ${currentSystemData.color}`,
          boxShadow: `0 4px 20px ${currentSystemData.color}40`,
          background: 'linear-gradient(135deg, #181717 0%, #201E1E 100%)'
        }}>
          <Typography 
            variant="h6" 
            sx={{ 
              marginBottom: 0.5, 
              display: 'flex', 
              alignItems: 'center', 
              gap: 0.75,
              flexWrap: 'wrap',
              color: '#FFFFFF',
              fontSize: { xs: '0.95rem', md: '1.05rem' },
              fontWeight: 600
            }}
          >
            <CheckCircleIcon sx={{ color: currentSystemData.color, fontSize: '1.15rem' }} />
            Sistema Atual: 
            <span style={{ color: currentSystemData.color, fontWeight: 'bold' }}>
              {currentSystemData.name}
            </span>
          </Typography>
          <Typography variant="body2" color="#8c8c8c" sx={{ fontSize: { xs: '0.75rem', md: '0.8rem' }, lineHeight: 1.4 }}>
            {currentSystemData.description}
          </Typography>
        </Box>
      )}

      {/* Hint de swipe apenas em mobile */}
      <Box sx={{ 
        display: { xs: 'flex', md: 'none' }, 
        alignItems: 'center', 
        justifyContent: 'center',
        gap: 1,
        marginBottom: 1,
        color: '#8c8c8c'
      }}>
        <Typography variant="caption" sx={{ fontSize: '0.7rem' }}>
          ← Deslize para ver os sistemas →
        </Typography>
      </Box>

      {/* Container dos cards — carrossel em mobile, grid em desktop */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'stretch',
          gap: { xs: 1.5, md: 2 },
          overflowX: { xs: 'auto', md: 'visible' },
          scrollSnapType: { xs: 'x mandatory', md: 'none' },
          WebkitOverflowScrolling: 'touch',
          paddingX: { xs: 1, md: 0 },
          paddingBottom: { xs: 2, md: 0 },
          marginX: { xs: -1, md: 0 },
          '&::-webkit-scrollbar': {
            display: 'none',
            height: 6
          },
          scrollbarWidth: 'none'
        }}
      >
        {rpgSystems.map((system) => {
          const isSelected = isSystemSelected(system.id);
          const isDisabled = isSaving;

          return (
            <Box
              key={system.id}
              sx={{
                flex: { xs: '0 0 85%', md: '1 1 0' },
                minWidth: 0,
                scrollSnapAlign: { xs: 'center', md: 'none' },
                display: 'flex',
                flexDirection: 'column'
              }}
            >
              <Tooltip
                title={getTooltipTitle(system)}
                placement="top"
                arrow
              >
                <Card
                  sx={{
                    flex: 1,
                    cursor: isDisabled ? 'not-allowed' : (isSelected ? 'default' : 'pointer'),
                    border: isSelected ? `3px solid ${system.color}` : '2px solid #8c8c8c',
                    backgroundColor: isSelected ? '#181717' : '#201E1E',
                    background: isSelected ?
                      `linear-gradient(135deg, #181717 0%, ${system.color}20 100%)` :
                      'linear-gradient(135deg, #201E1E 0%, #2b2b2b 100%)',
                    transition: 'all 0.3s ease',
                    opacity: isDisabled ? 0.6 : 1,
                    display: 'flex',
                    flexDirection: 'column',
                    '&:hover': {
                      transform: isDisabled || isSelected ? 'none' : 'translateY(-6px)',
                      boxShadow: isDisabled || isSelected ?
                        `0 4px 20px ${system.color}30` :
                        `0 12px 40px ${system.color}40`,
                      borderColor: system.color,
                      background: isSelected ?
                        `linear-gradient(135deg, #181717 0%, ${system.color}20 100%)` :
                        `linear-gradient(135deg, #201E1E 0%, ${system.color}15 100%)`
                    }
                  }}
                  onClick={() => !isDisabled && handleSystemChange(system.id)}
                  role="button"
                  aria-label={`Selecionar sistema ${system.name}`}
                  aria-pressed={isSelected}
                  aria-disabled={isDisabled}
                >
                  <CardContent sx={{
                    padding: 2,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    width: '100%',
                    '&:last-child': { paddingBottom: 2 }
                  }}>
                    {/* Cabecalho do card do sistema */}
                    <Box sx={{ textAlign: 'center', marginBottom: 1.5 }}>
                      <Box sx={{
                        color: system.color,
                        marginBottom: 0.75,
                        filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))'
                      }}>
                        {system.icon}
                      </Box>
                      <Typography
                        variant="h5"
                        sx={{
                          fontWeight: 'bold',
                          color: system.color,
                          marginBottom: 1,
                          fontSize: { xs: '1.05rem', md: '1.2rem' },
                          textShadow: '0 2px 4px rgba(0,0,0,0.5)'
                        }}
                      >
                        {system.name}
                      </Typography>

                      {isSelected && (
                        <Chip
                          icon={<CheckCircleIcon />}
                          label="Sistema Ativo"
                          size="small"
                          sx={{
                            backgroundColor: system.color,
                            color: '#FFFFFF',
                            fontWeight: 'bold',
                            height: 22,
                            fontSize: '0.7rem',
                            boxShadow: `0 2px 8px ${system.color}60`,
                            '& .MuiChip-icon': {
                              color: '#FFFFFF',
                              fontSize: '0.85rem'
                            }
                          }}
                        />
                      )}
                    </Box>

                    {/* Descricao do sistema */}
                    <Typography
                      variant="body2"
                      color="#E0E0E0"
                      sx={{
                        marginBottom: 1.5,
                        flexGrow: 1,
                        lineHeight: 1.5,
                        fontSize: '0.78rem'
                      }}
                    >
                      {system.description}
                    </Typography>

                    {/* Lista de caracteristicas */}
                    <Box sx={{ marginBottom: 1.5 }}>
                      <Typography
                        variant="subtitle2"
                        sx={{
                          fontWeight: 'bold',
                          marginBottom: 0.75,
                          color: system.color,
                          fontSize: '0.78rem',
                          textShadow: '0 1px 2px rgba(0,0,0,0.5)'
                        }}
                      >
                        Caracteristicas Principais:
                      </Typography>
                      <Box component="ul" sx={{ paddingLeft: 1.75, margin: 0 }}>
                        {system.features.map((feature, index) => (
                          <Typography
                            key={index}
                            component="li"
                            variant="body2"
                            sx={{
                              marginBottom: 0.75,
                              fontSize: '0.75rem',
                              lineHeight: 1.35,
                              color: '#E0E0E0'
                            }}
                          >
                            {feature}
                          </Typography>
                        ))}
                      </Box>
                    </Box>

                    {/* Jogos compativeis */}
                    <Box sx={{ marginBottom: 1.5 }}>
                      <Typography
                        variant="subtitle2"
                        sx={{
                          fontWeight: 'bold',
                          marginBottom: 0.75,
                          color: system.color,
                          fontSize: '0.78rem',
                          textShadow: '0 1px 2px rgba(0,0,0,0.5)'
                        }}
                      >
                        Compativel com:
                      </Typography>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                        {system.compatibleGames.map((game, index) => (
                          <Chip
                            key={index}
                            label={game}
                            size="small"
                            variant="outlined"
                            sx={{
                              borderColor: system.color,
                              color: system.color,
                              backgroundColor: `${system.color}15`,
                              fontSize: '0.65rem',
                              height: '20px',
                              fontWeight: 'bold'
                            }}
                          />
                        ))}
                      </Box>
                    </Box>

                    {/* Botao de acao */}
                    <Box sx={{ textAlign: 'center', marginTop: 'auto' }}>
                      <Button
                        variant={isSelected ? "contained" : "outlined"}
                        size="small"
                        disabled={isDisabled}
                        fullWidth
                        sx={{
                          backgroundColor: isSelected ? system.color : 'transparent',
                          borderColor: system.color,
                          color: isSelected ? '#FFFFFF' : system.color,
                          fontWeight: 'bold',
                          boxShadow: isSelected ? `0 4px 12px ${system.color}60` : 'none',
                          background: isSelected ?
                            `linear-gradient(135deg, ${system.color} 0%, ${system.color}CC 100%)` :
                            'transparent',
                          '&:hover': !isDisabled ? {
                            background: `linear-gradient(135deg, ${system.color} 0%, ${system.color}E6 100%)`,
                            color: '#FFFFFF',
                            transform: 'translateY(-2px)',
                            boxShadow: `0 6px 20px ${system.color}80`
                          } : {},
                          transition: 'all 0.3s ease',
                          fontSize: '0.75rem',
                          py: 0.6,
                          '&.Mui-disabled': {
                            borderColor: '#8c8c8c',
                            color: '#8c8c8c'
                          }
                        }}
                        aria-label={isSelected ?
                          `${system.name} - Sistema atual` :
                          `Selecionar ${system.name}`
                        }
                      >
                        {isSelected ? 'Sistema Atual' : 'Selecionar Sistema'}
                      </Button>
                    </Box>
                  </CardContent>
                </Card>
              </Tooltip>
            </Box>
          );
        })}
      </Box>

      {/* Informacoes adicionais para o usuario */}
      <Box sx={{ 
        marginTop: 1.5, 
        padding: 1.25, 
        backgroundColor: '#181717', 
        borderRadius: 1.5, 
        border: '1px solid #639EC2',
        textAlign: 'center',
        background: 'linear-gradient(135deg, #181717 0%, #639EC210 100%)'
      }}>
        <Typography 
          variant="caption" 
          color="#E0E0E0"
          sx={{ fontSize: '0.68rem', lineHeight: 1.4, display: 'block' }}
        >
          <strong style={{ color: '#639EC2' }}>Nota:</strong> Voce pode alternar entre sistemas a qualquer momento. 
          Sua ficha sera automaticamente adaptada mantendo seus dados principais.
        </Typography>
      </Box>
    </Box>
  );
};

export default SheetSelector;