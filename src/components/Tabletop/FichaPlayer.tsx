import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Box, CircularProgress, Typography, Alert, Button } from '@mui/material';
import { Casino } from '@mui/icons-material';
import YearZeroSheet from '../sheets/YearZeroSheet';
import FeiticeirosSheet from '../sheets/FeiticeirosSheet';
import {
  ClassicSystem,
  useCharacterSheet,
  createHandlers,
  createModals,
  validateNumericInput,
  safeSerializeCharacter
} from '../../index[id]';
import { api } from '../../utils';
import socket from '../../utils/socket';
import useModal from '../../hooks/useModal';

interface FichaPlayerProps {
  sheetId: string;
}

export default function FichaPlayer({ sheetId }: FichaPlayerProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [rawCharacter, setRawCharacter] = useState<any>(null);

  const scrollPositionRef = useRef<number>(0);
  const hasRestoredScrollRef = useRef<boolean>(false);

  const refreshData = useCallback(async (): Promise<void> => {
    if (!sheetId) return;

    try {
      const response = await fetch(`/api/character/${sheetId}`);
      const data = await response.json();
      if (response.ok) {
        const serializedData = safeSerializeCharacter(data);
        setRawCharacter(serializedData);
      }
    } catch (err) {
      console.error('[FichaPlayer] refreshData - erro:', err);
    }
  }, [sheetId]);

  useEffect(() => {
    if (!sheetId) return;

    const fetchCharacter = async () => {
      try {
        setLoading(true);
        const response = await fetch(`/api/character/${sheetId}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Erro ao carregar ficha');
        }

        const serializedData = safeSerializeCharacter(data);
        setRawCharacter(serializedData);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchCharacter();
  }, [sheetId]);

  const {
    character,
    setCharacter,
    attributeValues,
    setAttributeValues,
    skillValues,
    setSkillValues,
    yearZeroAttributeValues,
    setYearZeroAttributeValues,
    yearZeroSkillValues,
    setYearZeroSkillValues,
    rpgSystem,
    isChangingSystem,
    loadingStates,
    setLoading: setLoadingState,
    errors,
    handleApiError,
    clearError,
    isInitialized
  } = useCharacterSheet(rawCharacter, refreshData) as any;

  const handlers = createHandlers({
    character,
    setCharacter,
    attributeValues,
    setAttributeValues,
    skillValues,
    setSkillValues,
    yearZeroAttributeValues,
    setYearZeroAttributeValues,
    yearZeroSkillValues,
    setYearZeroSkillValues,
    rpgSystem,
    setLoading: setLoadingState,
    clearError,
    handleApiError,
    loadingStates,
    errors
  });

  const modals = createModals(useModal, handlers);

  const enhancedHandlers = {
    ...handlers,
    handleYearZeroAttributeRoll: (attributeName: string, attributeValue: number, stressCount: number, stressSquares: any) => {
      if (!character?.id) return;

      modals.yearZeroDiceModal.appear({
        characterId: character.id,
        baseDice: attributeValue,
        skillDice: 0,
        gearDice: 0,
        attributeName: attributeName,
        skillName: '',
        character: character,
        stressSquares: stressSquares
      });
    },
    handleYearZeroSkillRoll: (skillName: string, skillValue: number, stressCount: number, stressSquares: any) => {
      if (!character?.id) return;

      const skillToAttributeMap: { [key: string]: string } = {
        "COMBATE CORPO A CORPO": "Força",
        "MAQUINÁRIO PESADO": "Força",
        "RESISTÊNCIA": "Força",
        "COMBATE À DISTÂNCIA": "Agilidade",
        "MOBILIDADE": "Agilidade",
        "PILOTAGEM": "Agilidade",
        "OBSERVAÇÃO": "Inteligência",
        "SOBREVIVÊNCIA": "Inteligência",
        "TECNOLOGIA": "Inteligência",
        "MANIPULAÇÃO": "Empatia",
        "COMANDO": "Empatia",
        "AJUDA MÉDICA": "Empatia"
      };

      const relatedAttribute = skillToAttributeMap[skillName] || 'Força';

      const attribute = character.yearzero_attributes?.find((attr: any) =>
        attr.attribute?.name === relatedAttribute
      );
      const attributeValue = attribute ? parseInt(attribute.value) || 0 : 0;

      modals.yearZeroDiceModal.appear({
        characterId: character.id,
        baseDice: attributeValue,
        skillDice: parseInt(String(skillValue)) || 0,
        gearDice: 0,
        attributeName: relatedAttribute,
        skillName: skillName,
        character: character,
        stressSquares: stressSquares
      });
    }
  };

  useEffect(() => {
    if (!socket || !character?.id) return;

    const handleCharacterUpdated = (data: any) => {
      if (data.id === character.id) {
        setCharacter((prev: any) => ({ ...prev, ...data }));
      }
    };

    socket.on('characterUpdated', handleCharacterUpdated);

    return () => {
      socket.off('characterUpdated', handleCharacterUpdated);
    };
  }, [character, setCharacter]);

  if (loading || !isInitialized) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <CircularProgress />
        <Typography sx={{ ml: 2 }}>Carregando ficha...</Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error">Erro ao carregar ficha: {error}</Alert>
      </Box>
    );
  }

  if (!character) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="warning">Personagem não encontrado</Alert>
      </Box>
    );
  }

  const characterAny = character as any;
  const errorsAny = errors as any;
  const yearZeroAttributeValuesAny = yearZeroAttributeValues as any;
  const yearZeroSkillValuesAny = yearZeroSkillValues as any;
  const ClassicSystemAny = ClassicSystem as any;

  const renderFicha = () => {
    if (rpgSystem === 'year_zero') {
      return (
        <YearZeroSheet
          layoutCompacto
          character={character}
          attributes={characterAny.yearzero_attributes?.map((attr: any) => ({
            name: attr.attribute?.name,
            year_zero_value: yearZeroAttributeValuesAny[attr.attribute_id] || attr.value || 0
          })) || []}
          skills={characterAny.yearzero_skills?.map((skill: any) => ({
            name: skill.skill?.name,
            year_zero_value: yearZeroSkillValuesAny[skill.skill_id] || skill.value || 0
          })) || []}
          onUpdate={enhancedHandlers.handleYearZeroUpdate}
          onAttributeRoll={(attributeName: string, attributeValue: number, stressCount: number, stressSquares: any) =>
            enhancedHandlers.handleYearZeroAttributeRoll(attributeName, attributeValue, stressCount, stressSquares)
          }
          onSkillRoll={(skillName: string, skillValue: number, stressCount: number, stressSquares: any) =>
            enhancedHandlers.handleYearZeroSkillRoll(skillName, skillValue, stressCount, stressSquares)
          }
          onQuickHeal={(amount: number) => enhancedHandlers.handleQuickHealthChange(amount, 'heal')}
          onQuickDamage={(amount: number) => enhancedHandlers.handleQuickHealthChange(amount, 'damage')}
          loadingStates={loadingStates}
          errors={errors}
          isMobile={false}
        />
      );
    }

    if (rpgSystem === 'feiticeiros') {
      return (
        <FeiticeirosSheet
          character={character}
          onUpdate={enhancedHandlers.handleFeiticeirosUpdate}
          onQuickHeal={(amount: number) => enhancedHandlers.handleQuickHealthChange(amount, 'heal')}
          onQuickDamage={(amount: number) => enhancedHandlers.handleQuickHealthChange(amount, 'damage')}
          loadingStates={loadingStates}
          errors={errors}
          isMobile={false}
        />
      );
    }

    return (
      <ClassicSystemAny
        character={character}
        attributeDiceModal={modals.attributeDiceModal}
        diceRollModal={modals.diceRollModal}
        statusBarModal={modals.statusBarModal}
        loadingStates={loadingStates}
        errors={errors}
        isMobile={false}
        getAttributeValue={(charAttr: any) => enhancedHandlers.getAttributeValue(charAttr)}
        getSkillValue={(charSkill: any) => enhancedHandlers.getSkillValue(charSkill)}
        handleAttributeChange={(attributeId: string, newValue: number) => enhancedHandlers.handleAttributeChange(attributeId, newValue)}
        handleSkillChange={(skillId: string, newValue: number) => enhancedHandlers.handleSkillChange(skillId, newValue)}
        saveAttributeValue={(attributeId: string) => enhancedHandlers.saveAttributeValue(attributeId)}
        saveSkillValue={(skillId: string) => enhancedHandlers.saveSkillValue(skillId)}
        validateNumericInput={validateNumericInput}
        handleQuickHealthChange={(amount: number, type: string) => enhancedHandlers.handleQuickHealthChange(amount, type)}
        attributeValues={attributeValues}
        skillValues={skillValues}
      />
    );
  };

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {Object.keys(errorsAny).map(errorKey => (
        <Alert
          key={errorKey}
          severity="error"
          sx={{ mb: 2, mx: 2 }}
          onClose={() => clearError(errorKey)}
        >
          {errorsAny[errorKey]}
        </Alert>
      ))}

      <Box sx={{ flex: 1, overflow: 'auto', px: 2 }}>
        {renderFicha()}
      </Box>

      <Box sx={{ textAlign: 'center', py: 2, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
        <Button
          variant="contained"
          size="medium"
          onClick={() => {
            modals.diceRollModal.appear({
              characterId: characterAny.id,
              characterName: characterAny.name
            });
          }}
          startIcon={<Casino />}
        >
          Rolar Dados
        </Button>
      </Box>

      {modals.attributeDiceModal.isOpen && modals.attributeDiceModal.content}
      {modals.diceRollModal.isOpen && modals.diceRollModal.content}
      {modals.statusBarModal.isOpen && modals.statusBarModal.content}
      {modals.changePictureModal.isOpen && modals.changePictureModal.content}
      {modals.yearZeroDiceModal.isOpen && modals.yearZeroDiceModal.content}
    </Box>
  );
}