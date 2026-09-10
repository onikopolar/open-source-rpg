import React from 'react';
import Image from 'next/image';
import { Grid, Box, Button, CircularProgress } from '@mui/material';
import CharacterInfoForm from './forms/CharacterInfoForm';

export const CharacterInfoSection = ({ 
  character, 
  isMobile, 
  changePictureModal, 
  loadingStates,
  handleCharacterInfoSubmit,
  refreshData
}) => {
  // Dimensões do avatar: compacto em mobile (circular), maior em desktop
  const imageSize = isMobile ? 80 : 150;
  const imageHeight = isMobile ? 80 : 200;
  const imageRadius = isMobile ? '50%' : '8px';

  const handleOpenPictureModal = () => {
    changePictureModal.appear({
      character: character,
      characterId: character.id,
      characterName: character.name,
      refreshData: refreshData
    });
  };

  const renderImage = () => {
    if (character.standard_character_image) {
      // Usar <img> normal para base64
      return (
        <img
          src={character.standard_character_image}
          alt={character.name}
          width={imageSize}
          height={imageHeight}
          style={{ 
            borderRadius: imageRadius,
            objectFit: 'cover',
            display: 'block'
          }}
        />
      );
    }
    // Usar Next.js Image para URLs e fallback
    return (
      <Image
        src={character.standard_character_picture_url || '/assets/user.png'}
        alt={character.name}
        width={imageSize}
        height={imageHeight}
        style={{ 
          borderRadius: imageRadius,
          objectFit: 'cover'
        }}
        loading="eager"
        priority
      />
    );
  };

  // Mobile: header horizontal compacto (avatar + botão) acima do form
  if (isMobile) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2
        }}>
          <Box sx={{ flexShrink: 0, width: 80, height: 80 }}>
            {renderImage()}
          </Box>
          <Button
            variant="outlined"
            onClick={handleOpenPictureModal}
            disabled={loadingStates.changePicture}
            size="small"
            sx={{ flex: 1, minWidth: 0 }}
          >
            {loadingStates.changePicture ? <CircularProgress size={20} /> : 'Alterar Imagem'}
          </Button>
        </Box>

        <CharacterInfoForm
          character={character}
          onSubmit={handleCharacterInfoSubmit}
          onSuccess={refreshData}
          isLoading={loadingStates.characterInfo}
          isMobile={isMobile}
        />
      </Box>
    );
  }

  // Desktop: layout original (avatar à esquerda, form à direita)
  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={4}>
        <Box sx={{ 
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 2
        }}>
          {renderImage()}
          
          <Button 
            variant="outlined" 
            sx={{ 
              mt: 2,
              minWidth: 140
            }}
            onClick={handleOpenPictureModal}
            disabled={loadingStates.changePicture}
            size="medium"
          >
            {loadingStates.changePicture ? <CircularProgress size={24} /> : 'Alterar Imagem'}
          </Button>
        </Box>
      </Grid>
      
      <Grid item xs={12} md={8}>
        <CharacterInfoForm
          character={character}
          onSubmit={handleCharacterInfoSubmit}
          onSuccess={refreshData}
          isLoading={loadingStates.characterInfo}
          isMobile={isMobile}
        />
      </Grid>
    </Grid>
  );
};