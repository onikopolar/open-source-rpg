import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  memo,
  useMemo
} from 'react';
import { Box, TextField, IconButton, Typography } from '@mui/material';
import { Casino } from '@mui/icons-material';
import { attributeComponentsStyles } from './design/AttributeDesignStyles.jsx';

// ============================================================================
// HOOKS AUXILIARES
// ============================================================================

/**
 * Gera um ID estável por instância do componente.
 * Usa useId (React 18+) quando disponível, caso contrário gera um ID aleatório.
 */
const useComponentId = () => {
  const fallbackRef = useRef(null);
  if (typeof React.useId === 'function') {
    return React.useId();
  }
  if (!fallbackRef.current) {
    fallbackRef.current =
      'id_' + Math.random().toString(36).slice(2, 11);
  }
  return fallbackRef.current;
};

const useAccumulatingField = (initialValue, onCommit, onRoll) => {
  // Força o valor a ser um número (evita "02")
  const safeInitialValue = Number(initialValue) || 0;

  const [localValue, setLocalValue] = useState(safeInitialValue);

  // Refs essenciais que estavam faltando
  const valueRef = useRef(safeInitialValue);     
  const committedRef = useRef(safeInitialValue); 
  const emptyRef = useRef(false);                
  const sessionRef = useRef(null);               
  const timeoutRef = useRef(null);

  const onCommitRef = useRef(onCommit);
  const onRollRef = useRef(onRoll);
  onCommitRef.current = onCommit;
  onRollRef.current = onRoll;

  // Função show para atualizar tela e ref (era o que causava o erro)
  const show = useCallback((v) => {
    valueRef.current = v;
    setLocalValue(v);
  }, []);

  // Sincroniza com o pai se não estiver no meio de uma sessão
  // Sincroniza com o pai se não estiver no meio de uma sessão
  useEffect(() => {
    if (sessionRef.current) return;
    
    console.log(`[SINCRONIZANDO TELA] Recebi novo valor do pai: ${safeInitialValue}`);
    
    emptyRef.current = false;
    committedRef.current = safeInitialValue;
    show(safeInitialValue);
  }, [safeInitialValue, show]);

  useEffect(() => () => clearTimeout(timeoutRef.current), []);

  const commitValue = useCallback((value) => {
    const v = Math.min(6, Math.max(0, value)); // Clamp (0 a 6)
    emptyRef.current = false;
    show(v);
    if (v !== committedRef.current) {
      committedRef.current = v;
      onCommitRef.current?.(v);
    }
    return v;
  }, [show]);

  const endSession = useCallback(() => {
    clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    sessionRef.current = null;
  }, []);

  const flush = useCallback(() => {
    const s = sessionRef.current;
    endSession();
    if (s) return commitValue(s.current);
    if (emptyRef.current) return commitValue(0); // Se vazio, commita 0
    return valueRef.current;
  }, [commitValue, endSession]);

  const scheduleCommit = useCallback(() => {
    clearTimeout(timeoutRef.current);
    const iv = sessionRef.current.intervals;
    const delay = iv.length
      ? Math.max(300, Math.min(800, (iv.reduce((a, b) => a + b, 0) / iv.length) * 2.5))
      : 400;
    timeoutRef.current = setTimeout(flush, delay);
  }, [flush]);

  const stepBy = useCallback((direction) => {
    const now = Date.now();
    let s = sessionRef.current;
    if (!s) {
      const base = emptyRef.current ? 0 : valueRef.current;
      s = sessionRef.current = {
        current: Math.min(6, Math.max(0, base + direction)),
        lastClickTime: now,
        intervals: []
      };
    } else {
      s.intervals.push(now - s.lastClickTime);
      if (s.intervals.length > 4) s.intervals.shift();
      s.lastClickTime = now;
      // O acumulador respeita o limite máximo na hora do clique
      s.current = Math.min(6, Math.max(0, s.current + direction));
    }
    emptyRef.current = false;
    show(s.current);
    scheduleCommit();
  }, [show, scheduleCommit]);

  const handleInputChange = useCallback((e) => {
    const parsed = parseInt(e.target.value, 10);
    endSession();
    if (!Number.isNaN(parsed)) {
      commitValue(parsed);
    } else {
      emptyRef.current = true; 
      setLocalValue(''); // Permite apagar o campo para digitar de novo
    }
  }, [endSession, commitValue]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepBy(-1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      // Envia o valor atualizado na hora de rolar
      onRollRef.current?.(flush());
    }
  }, [stepBy, flush]);

  const handleDiceClick = useCallback(() => {
    // Envia o valor atualizado na hora de rolar
    onRollRef.current?.(flush());
  }, [flush]);

  const handleBlur = useCallback(() => {
    flush();
  }, [flush]);

  return { localValue, handleInputChange, handleKeyDown, handleDiceClick, handleBlur };
};

// FUNÇÕES AUXILIARES UNIFICADAS
export const getAttributeValue = (attributes, attributeName, defaultAttributes = []) => {
  const items = attributes && attributes.length ? attributes : defaultAttributes;
  const item = items.find(i => i.name === attributeName);
  const val = item?.year_zero_value ?? 0;
  return Math.min(6, Math.max(0, val));
};

export const getSkillValue = (skills, skillName, defaultSkills = []) => {
  const items = skills && skills.length ? skills : defaultSkills;
  const item = items.find(i => i.name === skillName);
  const val = item?.year_zero_value ?? 0;
  return Math.min(6, Math.max(0, val));
};

export const updateAttribute = (attributeName, value, onUpdate) => {
  const numValue = Math.min(6, Math.max(0, parseInt(value, 10) || 0));
  if (onUpdate) onUpdate('attribute', attributeName, numValue);
  return numValue;
};

export const updateSkill = (skillName, value, onUpdate) => {
  const numValue = Math.min(6, Math.max(0, parseInt(value, 10) || 0));
  if (onUpdate) onUpdate('skill', skillName, numValue);
  return numValue;
};

export const formatSkillDisplayName = (skillName) => {
  const nameMap = {
    'COMBATE CORPO A CORPO': 'CORPO A\nCORPO',
    'MAQUINÁRIO PESADO': 'MAQUINÁRIO\nPESADO',
    'COMBATE À DISTÂNCIA': 'COMBATE\nÀ DISTÂNCIA',
    'AJUDA MÉDICA': 'AJUDA MÉDICA'
  };
  return nameMap[skillName] || skillName;
};

export const attributeSkillMap = {
  Força: {
    positionClass: 'positionTop',
    skills: {
      0: 'COMBATE CORPO A CORPO',
      1: 'MAQUINÁRIO PESADO',
      2: 'RESISTÊNCIA'
    }
  },
  Agilidade: {
    positionClass: 'positionLeft',
    skills: {
      0: 'COMBATE À DISTÂNCIA',
      1: 'MOBILIDADE',
      2: 'PILOTAGEM'
    }
  },
  Inteligência: {
    positionClass: 'positionRight',
    skills: {
      0: 'OBSERVAÇÃO',
      1: 'SOBREVIVÊNCIA',
      2: 'TECNOLOGIA'
    }
  },
  Empatia: {
    positionClass: 'positionBottom',
    skills: {
      0: 'MANIPULAÇÃO',
      1: 'COMANDO',
      2: 'AJUDA MÉDICA'
    }
  }
};

// COMPONENTE DE ATRIBUTO

const AttributeOctagonComponent = ({
  classes,
  attributeName,
  attributeValue,
  positionClass,
  onUpdate,
  onAttributeRoll
}) => {
  const handleCommit = useCallback(
    (value) => {
      if (onUpdate) onUpdate('attribute', attributeName, value);
    },
    [attributeName, onUpdate]
  );

  const handleRoll = useCallback(
    (value) => {
      // Agora ele recebe o 'value' do hook e repassa para a rolagem
      if (onAttributeRoll) onAttributeRoll(attributeName, value);
    },
    [attributeName, onAttributeRoll]
  );

  const {
    localValue,
    handleInputChange,
    handleKeyDown,
    handleDiceClick,
    handleBlur
  } = useAccumulatingField(attributeValue, handleCommit, handleRoll);

  const inputRef = useRef(null);

  const handleFocus = useCallback((e) => {
    e.target.select();
  }, []);

  return (
    <Box className={`${classes.attributePosition} ${positionClass}`}>
      <Box className={classes.attributeOctagonContainer}>
        <div className={classes.attributeOctagonBorder} />
        <div className={classes.attributeOctagon}>
          <Box className={classes.attributeOctagonContent}>
            <Box className={classes.attributeInputRow}>
              <TextField
                type="number"
                value={localValue}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                onFocus={handleFocus}
                onBlur={handleBlur}
                inputProps={{
                  min: 0,
                  max: 6,
                  style: { cursor: 'text', caretColor: 'auto' }
                }}
                className={classes.attributeInput}
                size="small"
                inputRef={inputRef}
              />
              <IconButton
                className={classes.attributeDiceButton}
                onClick={handleDiceClick}
                size="small"
              >
                <Casino />
              </IconButton>
            </Box>
            <Typography className={classes.attributeNameBox}>
              {attributeName}
            </Typography>
          </Box>
        </div>
      </Box>
    </Box>
  );
};

const attributeOctagonPropsAreEqual = (prev, next) =>
  prev.attributeValue === next.attributeValue &&
  prev.onUpdate === next.onUpdate &&
  prev.onAttributeRoll === next.onAttributeRoll;

export const AttributeOctagon = memo(
  AttributeOctagonComponent,
  attributeOctagonPropsAreEqual
);

// COMPONENTE DE SKILL

const SkillComponentInternal = ({
  classes,
  skillName,
  skillValue,
  positionClass,
  onUpdate,
  onSkillRoll
}) => {
  const handleCommit = useCallback(
    (value) => {
      if (onUpdate) onUpdate('skill', skillName, value);
    },
    [skillName, onUpdate]
  );

  const handleRoll = useCallback(
    (value) => {
      // Agora ele recebe o 'value' do hook e repassa para a rolagem
      if (onSkillRoll) onSkillRoll(skillName, value);
    },
    [skillName, onSkillRoll]
  );

  const {
    localValue,
    handleInputChange,
    handleKeyDown,
    handleDiceClick,
    handleBlur
  } = useAccumulatingField(skillValue, handleCommit, handleRoll);

  const inputRef = useRef(null);

  const handleFocus = useCallback((e) => {
    e.target.select();
  }, []);

  return (
    <Box className={`${classes.skillGroup} ${positionClass}`}>
      <Box className={classes.skillOctagonContainer}>
        <div className={classes.skillOctagonBorder} />
        <div className={classes.skillOctagon}>
          <Box className={classes.skillOctagonContent}>
            <Box className={classes.skillInputRow}>
              <TextField
                type="number"
                value={localValue}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                onFocus={handleFocus}
                onBlur={handleBlur}
                inputProps={{
                  min: 0,
                  max: 6,
                  style: { cursor: 'text', caretColor: 'auto' }
                }}
                className={classes.skillInput}
                size="small"
                inputRef={inputRef}
              />
              <IconButton
                className={classes.skillDiceButton}
                onClick={handleDiceClick}
                size="small"
              >
                <Casino fontSize="small" />
              </IconButton>
            </Box>
          </Box>
        </div>
      </Box>
      <Typography className={classes.skillNameBox}>
        {formatSkillDisplayName(skillName)}
      </Typography>
    </Box>
  );
};

const skillComponentPropsAreEqual = (prev, next) =>
  prev.skillValue === next.skillValue &&
  prev.onUpdate === next.onUpdate &&
  prev.onSkillRoll === next.onSkillRoll;

export const SkillComponent = memo(
  SkillComponentInternal,
  skillComponentPropsAreEqual
);

// COMPONENTE AGREGADOR (ATRIBUTO + SKILLS)

const AttributeWithSkillsComponent = ({
  classes,
  attributeName,
  config,
  attributeValue,
  skillValues,    // array com 3 valores numéricos
  onUpdate,
  onAttributeRoll,
  onSkillRoll
}) => {
  // Memoiza os nomes das skills a partir do config
  const skillNames = useMemo(
    () => Object.values(config.skills),
    [config.skills]
  );

  // Mapeamento de posições CSS para cada atributo
  const skillPositions = useMemo(() => {
    const positionMap = {
      Força: [classes.skillTopLeft, classes.skillTopCenter, classes.skillTopRight],
      Agilidade: [classes.skillLeftTop, classes.skillLeftMiddle, classes.skillLeftBottom],
      Inteligência: [classes.skillRightTop, classes.skillRightMiddle, classes.skillRightBottom],
      Empatia: [classes.skillBottomLeft, classes.skillBottomCenter, classes.skillBottomRight]
    };
    return positionMap[attributeName] || [];
  }, [attributeName, classes]);

  const handleAttributeUpdate = useCallback(
    (type, name, value) => {
      if (onUpdate) onUpdate(type, name, value);
    },
    [onUpdate]
  );

  const handleAttributeRoll = useCallback(
    (name, value) => {
      if (onAttributeRoll) onAttributeRoll(name, value);
    },
    [onAttributeRoll]
  );

  const handleSkillRoll = useCallback(
    (name, value) => {
      if (onSkillRoll) onSkillRoll(name, value);
    },
    [onSkillRoll]
  );

  // Geração dos componentes de skill memoizados
  const memoizedSkills = useMemo(
    () =>
      skillNames.map((skillName, idx) => (
        <SkillComponent
          key={skillName}
          classes={classes}
          skillName={skillName}
          skillValue={skillValues[idx] ?? 0}
          positionClass={skillPositions[idx]}
          onUpdate={handleAttributeUpdate}
          onSkillRoll={handleSkillRoll}
        />
      )),
    [skillNames, skillValues, skillPositions, classes, handleAttributeUpdate, handleSkillRoll]
  );

  return (
    <>
      <AttributeOctagon
        classes={classes}
        attributeName={attributeName}
        attributeValue={attributeValue}
        positionClass={classes[config.positionClass]}
        onUpdate={handleAttributeUpdate}
        onAttributeRoll={handleAttributeRoll}
      />
      {memoizedSkills}
    </>
  );
};

const attributeWithSkillsPropsAreEqual = (prev, next) =>
  prev.attributeValue === next.attributeValue &&
  prev.skillValues?.length === next.skillValues?.length &&
  prev.skillValues?.every((v, i) => v === next.skillValues[i]) &&
  prev.onUpdate === next.onUpdate &&
  prev.onAttributeRoll === next.onAttributeRoll &&
  prev.onSkillRoll === next.onSkillRoll;

export const AttributeWithSkills = memo(
  AttributeWithSkillsComponent,
  attributeWithSkillsPropsAreEqual
);

// EXPORTAÇÕES DEFAULT (para facilitar importação conjunta)

export default {
  AttributeWithSkills,
  AttributeOctagon,
  SkillComponent,
  attributeSkillMap,
  formatSkillDisplayName,
  getAttributeValue,
  getSkillValue,
  updateAttribute,
  updateSkill
};