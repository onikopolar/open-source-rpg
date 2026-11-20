import React, { useState } from 'react';
import { withStyles } from '@mui/styles';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import CasinoIcon from '@mui/icons-material/Casino';
import ReplayIcon from '@mui/icons-material/Replay';
import WarningIcon from '@mui/icons-material/Warning';
import PsychologyIcon from '@mui/icons-material/Psychology';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { api } from '../../utils';

// ======================= CONFIGURAÇÕES DE DESIGN =========================
// Altere livremente as cores (hex, rgb), fontes e tamanhos abaixo.
const THEME = {
  // Cores base
  backgroundDark: '#1e1e1e',
  backgroundDarker: '#171717',
  borderDefault: '#2a2a2a',
  borderLight: '#444',
  textPrimary: '#e0e0e0',
  textSecondary: '#555',
  textMuted: '#aaa',
  textWhite: '#f1f5f9',

  // Acento principal
  accentOrange: '#ff6b35',
  accentBlue: '#60a5fa',
  accentYellow: '#facc15',
  accentGreen: '#22c55e',
  accentRed: '#ef4444',

  // Cores de estado (pânico)
  panicBg: '#1a0a0a',
  panicBorder: '#7f1f1f',
  panicText: '#fca5a5',

  // Fontes
  fontPrimary: "'Rajdhani', sans-serif",
  fontMono: "'Share Tech Mono', monospace",

  // Tamanhos
  dialogRadius: 16,
  headerPadding: '16px 20px',
  contentPadding: 20,
  footerPadding: '12px 20px',
  diceSize: 52, // tamanho do dado SVG (px)
  iconBoxSize: 36,
  iconBoxRadius: 8,
};

// ======================= TABELA DE PÂNICO =========================

const PANIC_TABLE = [
  { range: "1–6", label: "SEGURANDO A ONDA", effect: "Você consegue manter seus nervos sob controle. Muito mal." },
  { range: "7", label: "TIQUE NERVOSO", effect: "Seu NÍVEL DE ESTRESSE, e o NÍVEL DE ESTRESSE de todos os PJs amigáveis a uma distância CURTA de você, aumentam em um." },
  { range: "8", label: "TREMEDEIRA", effect: "Você começa a tremer incontrolavelmente. Todas as rolagens de habilidade usando AGILIDADE sofrem uma modificação de −2 até que seu pânico pare." },
  { range: "9", label: "SOLTAR ITEM", effect: "Seja por estresse, confusão ou pela percepção de que todos vão morrer de qualquer maneira, você solta uma arma ou outro item importante — a MJ decide qual. Seu NÍVEL DE ESTRESSE aumenta imediatamente em um." },
  { range: "10", label: "CONGELAR", effect: "Você está paralisado pelo medo ou pelo estresse por uma Rodada, perdendo sua próxima ação lenta. Seu NÍVEL DE ESTRESSE, e o NÍVEL DE ESTRESSE de todos os PJs amigáveis a distância CURTA de você, aumentam em um." },
  { range: "11", label: "BUSCAR COBERTURA", effect: "Você deve usar sua próxima ação para se afastar do perigo e encontrar um local seguro, se possível. Você tem permissão para fazer um teste de recuo (consulte a página 93) se tiver um inimigo no alcance ENGAJADO. Seu NÍVEL DE ESTRESSE diminui em um, mas o NÍVEL DE ESTRESSE de todos os PJs amigáveis a distância CURTA de você aumenta em um. Após uma Rodada, você pode agir normalmente." },
  { range: "12", label: "GRITO", effect: "Você grita o mais alto possível por uma Rodada, perdendo sua próxima ação lenta. Seu NÍVEL DE ESTRESSE diminui em um, mas todos os personagens amigáveis que ouvem seu grito devem fazer uma Rolagem de Pânico imediata." },
  { range: "13", label: "FUGA", effect: "Você simplesmente não aguenta mais. Você deve fugir para um lugar seguro e se recusar a deixá-lo. Você não atacará ninguém e não tentará nada perigoso. Você não tem permissão para fazer um teste de recuo (consulte a página 93) se tiver um inimigo no alcance ENGAJADO. Seu NÍVEL DE ESTRESSE diminui em um, mas todo personagem amigável que te vê fugir deve fazer uma Rolagem de Pânico imediata." },
  { range: "14", label: "FRENESI", effect: "Você deve atacar imediatamente a pessoa ou criatura mais próxima, amigável ou não. Você não vai parar até que você, ou seu alvo, esteja Quebrado. Todo personagem amigável que testemunhar sua fúria deve fazer uma Rolagem de Pânico imediata." },
  { range: "15+", label: "CATATÔNICO", effect: "Você cai no chão e não pode falar ou se mover, olhando fixamente para o nada." },
];

const panicSeverity = (total) => {
  if (total <= 6) return { color: THEME.accentGreen, bg: '#0f1f0f', label: 'ESTÁVEL' };
  if (total <= 8) return { color: THEME.accentYellow, bg: '#1f1a00', label: 'MODERADO' };
  if (total <= 11) return { color: '#f97316', bg: '#1f1000', label: 'GRAVE' };
  if (total <= 13) return { color: THEME.accentRed, bg: '#1f0a0a', label: 'CRÍTICO' };
  return { color: THEME.accentRed, bg: '#1a0505', label: 'CATASTRÓFICO' };
};

const DOT_POSITIONS = {
  1: [[50, 50]],
  2: [[30, 30], [70, 70]],
  3: [[25, 25], [50, 50], [75, 75]],
  4: [[25, 25], [75, 25], [25, 75], [75, 75]],
  5: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]],
  6: [[25, 22], [75, 22], [25, 50], [75, 50], [25, 78], [75, 78]],
};

// ======================= ESTILOS =========================
const styles = () => ({
  dialogPaper: {
    background: THEME.backgroundDark,
    border: `0.5px solid ${THEME.borderDefault}`,
    borderRadius: THEME.dialogRadius,
    boxShadow: '0 8px 40px rgba(0,0,0,0.6)',
    fontFamily: THEME.fontPrimary,
    color: THEME.textPrimary,
    overflow: 'hidden',
  },
  dialogPaperPanic: {
    background: THEME.backgroundDark,
    border: `1px solid ${THEME.panicBorder}`,
    borderRadius: THEME.dialogRadius,
    boxShadow: `0 8px 40px rgba(${parseInt(THEME.accentRed.slice(1, 3), 16)}, ${parseInt(THEME.accentRed.slice(3, 5), 16)}, ${parseInt(THEME.accentRed.slice(5, 7), 16)}, 0.15)`,
    fontFamily: THEME.fontPrimary,
    color: THEME.textPrimary,
    overflow: 'hidden',
  },
  header: {
    padding: THEME.headerPadding,
    borderBottom: `0.5px solid ${THEME.borderDefault}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    background: THEME.backgroundDarker,
  },
  headerPanic: {
    padding: THEME.headerPadding,
    borderBottom: `0.5px solid ${THEME.panicBorder}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    background: THEME.panicBg,
    position: 'relative',
  },
  headerSubtitle: {
    fontSize: 10,
    letterSpacing: '0.15em',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 700,
    lineHeight: 1,
  },
  headerIconBox: {
    width: THEME.iconBoxSize,
    height: THEME.iconBoxSize,
    borderRadius: THEME.iconBoxRadius,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: THEME.borderDefault,
    border: `0.5px solid ${THEME.borderLight}`,
  },
  headerIconBoxPanic: {
    width: THEME.iconBoxSize,
    height: THEME.iconBoxSize,
    borderRadius: THEME.iconBoxRadius,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#2a0a0a',
    border: `1px solid ${THEME.accentRed}`,
  },
  content: {
    padding: THEME.contentPadding,
  },
  // --- Input screen ---
  inputGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: 12,
    marginBottom: 16,
  },
  inputField: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    alignItems: 'stretch',
  },
  inputLabel: {
    fontSize: 11,
    color: THEME.textMuted,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.12em',
    textAlign: 'center',
  },
  inputControl: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    background: THEME.backgroundDarker,
    borderRadius: 8,
    overflow: 'hidden',
  },
  inputBtn: {
    border: 'none',
    background: 'transparent',
    fontSize: 18,
    padding: '4px 12px',
    cursor: 'pointer',
    lineHeight: 1,
  },
  inputValue: {
    minWidth: 28,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: 700,
    color: THEME.textWhite,
    flex: 1,
  },
  totalsBar: {
    background: THEME.backgroundDarker,
    borderRadius: 10,
    padding: '10px 16px',
    display: 'flex',
    gap: 16,
    border: `0.5px solid ${THEME.borderDefault}`,
    alignItems: 'center',
  },
  totalsLabel: {
    fontSize: 11,
    color: THEME.textMuted,
    fontWeight: 600,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
  },
  totalsValue: {
    fontSize: 18,
    fontWeight: 700,
  },
  // --- Result screen ---
  successBlock: {
    textAlign: 'center',
    padding: '20px 0 16px',
    borderBottom: `0.5px solid ${THEME.borderDefault}`,
    marginBottom: 16,
  },
  successLabel: {
    fontSize: 11,
    color: THEME.textMuted,
    fontWeight: 600,
    letterSpacing: '0.15em',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  successNumber: {
    fontSize: 64,
    fontWeight: 900,
    lineHeight: 1,
    fontFamily: THEME.fontMono,
  },
  successText: {
    fontSize: 12,
    marginTop: 4,
  },
  diceGroupLabel: {
    fontSize: 11,
    color: THEME.textMuted,
    fontWeight: 600,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    marginBottom: 8,
    textAlign: 'center',
  },
  diceGrid: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: 16,
    justifyContent: 'center',
  },
  pushWarning: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    background: '#1f1a00',
    border: '0.5px solid #854f0b',
    borderRadius: 8,
    padding: '8px 12px',
    fontSize: 12,
    color: THEME.accentYellow,
    marginTop: 4,
  },
  // --- Panic screen ---
  panicCalcPanel: {
    background: THEME.panicBg,
    border: `0.5px solid ${THEME.panicBorder}`,
    borderRadius: 12,
    padding: 16,
    marginTop: 4,
  },
  panicCalcHeader: {
    fontSize: 10,
    color: THEME.accentRed,
    letterSpacing: '0.15em',
    textTransform: 'uppercase',
    marginBottom: 12,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  panicCalcRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 16,
  },
  panicCalcItem: {
    textAlign: 'center',
  },
  panicCalcItemLabel: {
    fontSize: 11,
    color: THEME.textMuted,
    fontWeight: 600,
    marginBottom: 3,
  },
  panicCalcItemValue: {
    fontSize: 32,
    fontWeight: 900,
    fontFamily: THEME.fontMono,
  },
  panicCalcSep: {
    fontSize: 20,
    color: '#333',
    marginTop: 14,
  },
  revealButton: {
    width: '100%',
    padding: '10px 0',
    borderRadius: 8,
    background: 'transparent',
    fontSize: 13,
    fontWeight: 700,
    letterSpacing: '0.08em',
    cursor: 'pointer',
    textTransform: 'uppercase',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    transition: 'background 0.2s',
  },
  effectBox: {
    borderLeft: '3px solid',
    borderRadius: 0,
    padding: '12px 14px',
  },
  effectLabel: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  effectText: {
    fontSize: 13,
    lineHeight: 1.55,
  },
  effectFooter: {
    fontSize: 11,
    color: THEME.textMuted,
    marginTop: 8,
    fontStyle: 'italic',
  },
  // --- Footer ---
  footer: {
    padding: THEME.footerPadding,
    borderTop: `0.5px solid ${THEME.borderDefault}`,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: THEME.backgroundDarker,
  },
  footerPanic: {
    padding: THEME.footerPadding,
    borderTop: '0.5px solid #2a1a1a',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: THEME.backgroundDarker,
  },
  btnClose: {
    background: 'transparent',
    border: `0.5px solid ${THEME.borderLight}`,
    color: THEME.textMuted,
    borderRadius: 8,
    padding: '7px 16px',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
  btnSecondary: {
    background: 'transparent',
    border: `0.5px solid ${THEME.borderLight}`,
    color: THEME.textMuted,
    borderRadius: 8,
    padding: '7px 16px',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
  btnPush: {
    background: THEME.accentYellow,
    border: `1px solid ${THEME.accentYellow}`,
    color: THEME.backgroundDark,
    borderRadius: 8,
    padding: '9px 20px',
    fontSize: 14,
    fontWeight: 800,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  btnRoll: {
    background: THEME.accentOrange,
    border: `1px solid ${THEME.accentOrange}`,
    color: THEME.backgroundDark,
    borderRadius: 8,
    padding: '9px 28px',
    fontSize: 15,
    fontWeight: 800,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    '&:disabled': { opacity: 0.5, cursor: 'not-allowed' },
  },
  // Animações
  '@keyframes diePop': {
    '0%': { transform: 'scale(1)' },
    '50%': { transform: 'scale(1.12)' },
    '100%': { transform: 'scale(1)' },
  },
  '@keyframes dieShake': {
    '0%,100%': { transform: 'translateX(0) rotate(0)' },
    '25%': { transform: 'translateX(-3px) rotate(-4deg)' },
    '75%': { transform: 'translateX(3px) rotate(4deg)' },
  },
  '@keyframes fadeUp': {
    from: { opacity: 0, transform: 'translateY(6px)' },
    to: { opacity: 1, transform: 'translateY(0)' },
  },
});

// ─── Die face SVG ──────────────────────────────────────────────────────────────
function DieFace({ value, type, animate = false, size = THEME.diceSize }) {
  const isSuccess = value === 6;
  const isPanic = type === 'yellow' && value === 1;
  const dots = DOT_POSITIONS[Math.min(Math.max(value, 1), 6)] || DOT_POSITIONS[1];
  const r = size * 0.14;

  let fill, stroke, dotColor;
  if (type === 'yellow') {
    if (isPanic) {
      fill = '#3a0a0a'; stroke = THEME.accentRed; dotColor = THEME.accentRed;
    } else if (isSuccess) {
      fill = '#2a2305'; stroke = THEME.accentYellow; dotColor = THEME.accentYellow;
    } else {
      fill = '#1f1b08'; stroke = '#5c4f12'; dotColor = '#8a7620';
    }
  } else {
    if (isSuccess) {
      fill = '#2f2f2f'; stroke = '#f0f0f0'; dotColor = '#ffffff';
    } else {
      fill = '#2a2a2a'; stroke = '#555'; dotColor = '#888';
    }
  }

  const shakeStyle = isPanic && animate
    ? { display: 'inline-block', animation: 'dieShake 0.4s infinite' }
    : isSuccess && animate
      ? { display: 'inline-block', animation: 'diePop 0.5s ease' }
      : { display: 'inline-block' };

  return (
    <div style={shakeStyle}>
      <svg width={size} height={size} viewBox="0 0 100 100">
        <rect x="4" y="4" width="92" height="92" rx="16" fill={fill} stroke={stroke} strokeWidth="2.5" />
        {dots.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill={dotColor} />
        ))}
      </svg>
    </div>
  );
}

// ─── Stepper input ─────────────────────────────────────────────────────────────
function DiceInput({ classes, label, value, onChange, accentColor, hint, max = 6 }) {
  return (
    <div className={classes.inputField}>
      <label className={classes.inputLabel}>{label}</label>
      <div className={classes.inputControl} style={{ border: `0.5px solid ${accentColor}44` }}>
        <button className={classes.inputBtn} style={{ color: accentColor }}
          onClick={() => onChange(Math.max(0, value - 1))}>−</button>
        <span className={classes.inputValue}>{value}</span>
        {/* AQUI ESTÁ A CORREÇÃO: Math.min(max, ...) */}
        <button className={classes.inputBtn} style={{ color: accentColor }}
          onClick={() => onChange(Math.min(max, value + 1))}>+</button>
      </div>
      {hint && (
        <span style={{ fontSize: 10, color: THEME.textMuted, textAlign: 'center' }}>{hint}</span>
      )}
    </div>
  );
}

// ─── Panic panel ───────────────────────────────────────────────────────────────
function PanicPanel({ classes, panicRollResult, showEffect, onReveal }) {
  if (!panicRollResult) return null;
  const sev = panicSeverity(panicRollResult.totalPanicRoll);

  return (
    <div className={classes.panicCalcPanel}>
      <div className={classes.panicCalcHeader}>
        <WarningIcon style={{ fontSize: 14 }} />
        Rolagem de pânico — {sev.label}
      </div>

      <div className={classes.panicCalcRow}>
        <div className={classes.panicCalcItem}>
          <div className={classes.panicCalcItemLabel}>1D6</div>
          <div className={classes.panicCalcItemValue} style={{ color: THEME.textWhite }}>{panicRollResult.panicRoll}</div>
        </div>
        <div className={classes.panicCalcSep}>+</div>
        <div className={classes.panicCalcItem}>
          <div className={classes.panicCalcItemLabel}>Estresse atual</div>
          <div className={classes.panicCalcItemValue} style={{ color: '#f97316' }}>{panicRollResult.stressLevel}</div>
        </div>
        <div className={classes.panicCalcSep}>=</div>
        <div className={classes.panicCalcItem}>
          <div className={classes.panicCalcItemLabel}>Total</div>
          <div className={classes.panicCalcItemValue} style={{ color: sev.color }}>{panicRollResult.totalPanicRoll}</div>
        </div>
      </div>

      {!showEffect ? (
        <button
          className={classes.revealButton}
          style={{ border: `1px solid ${sev.color}`, color: sev.color }}
          onMouseEnter={e => e.currentTarget.style.background = `${sev.color}18`}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
          onClick={onReveal}
        >
          <PsychologyIcon style={{ fontSize: 16 }} />
          Revelar Efeito
        </button>
      ) : (
        <div className={classes.effectBox}
          style={{ borderLeftColor: sev.color, background: `${sev.bg}` }}>
          <div className={classes.effectLabel} style={{ color: sev.color }}>
            {panicRollResult.effect.range} — {panicRollResult.effect.label}
          </div>
          <div className={classes.effectText} style={{ color: '#ffffff' }}>
            {panicRollResult.effect.effect}
          </div>
          <div className={classes.effectText} style={{ color: '#00c8b4' }} >Leia este resultado para o Mestre</div>
        </div>
      )}
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────
function YearZeroDiceModalRaw({
  classes,
  handleClose,
  characterId,
  baseDice = 0,
  skillDice = 0,
  gearDice = 0,
  attributeName = '',
  skillName = '',
  stressSquares = [],
  onDiceRoll,
  onPushRoll,
  onUpdate
}) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const diceSize = isMobile ? 40 : THEME.diceSize;

  const stressLevel = stressSquares ? stressSquares.filter(Boolean).length : 0;

  const [attr, setAttr] = useState(baseDice);
  const [skill, setSkill] = useState(skillDice);
  const [gear, setGear] = useState(gearDice);
  const [stress, setStress] = useState(stressLevel);

  const [result, setResult] = useState(null);
  const [pushState, setPushState] = useState('initial');
  const [panicResult, setPanicResult] = useState(null);
  const [showEffect, setShowEffect] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [animate, setAnimate] = useState(false);

  const roll1 = () => Math.floor(Math.random() * 6) + 1;

  const rollPanic = (lvl) => {
    const d = roll1();
    const total = d + lvl;
    let effect;
    if (total <= 6) effect = PANIC_TABLE[0];
    else if (total <= 7) effect = PANIC_TABLE[1];
    else if (total <= 8) effect = PANIC_TABLE[2];
    else if (total <= 9) effect = PANIC_TABLE[3];
    else if (total <= 10) effect = PANIC_TABLE[4];
    else if (total <= 11) effect = PANIC_TABLE[5];
    else if (total <= 12) effect = PANIC_TABLE[6];
    else if (total <= 13) effect = PANIC_TABLE[7];
    else if (total <= 14) effect = PANIC_TABLE[8];
    else effect = PANIC_TABLE[9];
    setPanicResult({ panicRoll: d, stressLevel: lvl, totalPanicRoll: total, effect });
    setShowEffect(false);
  };

  const buildResult = (white, yellow, pushed = false) => {
    const wS = white.filter(v => v === 6).length;
    const yS = yellow.filter(v => v === 6).length;
    const panics = yellow.filter(v => v === 1).length;
    return {
      whiteResults: white, yellowResults: yellow,
      whiteDiceCount: white.length, yellowDiceCount: yellow.length,
      whiteSuccesses: wS, yellowSuccesses: yS,
      successes: wS + yS,
      panics, hasPanic: panics > 0,
      pushState: pushed ? 'pushed' : 'initial',
    };
  };

  const triggerAnimate = () => {
    setAnimate(true);
    setTimeout(() => setAnimate(false), 700);
  };

  const doRoll = () => {
    const total = attr + skill + gear + stress;
    if (total < 1) return alert('É necessário pelo menos 1 dado para rolar');

    // LOG DE ENVIO
    console.log('📡 [MODAL] Tentando enviar para a ficha:', {
      temOnUpdate: !!onUpdate,
      atributo: attributeName,
      valorAttr: attr,
      skill: skillName,
      valorSkill: skill
    });

    if (onUpdate) {
      if (attributeName) onUpdate('attribute', attributeName, attr);
      if (skillName) onUpdate('skill', skillName, skill);
    }

    setRolling(true);
    setTimeout(() => {
      const white = Array.from({ length: attr + skill + gear }, roll1);
      const yellow = Array.from({ length: stress }, roll1);
      const r = buildResult(white, yellow);
      setResult(r);
      setPushState('initial');
      triggerAnimate();
      if (r.hasPanic) rollPanic(stress);
      if (onDiceRoll) onDiceRoll(r);
      api.post('roll', { character_id: characterId, max_number: 6, times: total }).catch(() => { });
      setRolling(false);
    }, 300);
  };



  const doPush = () => {
    if (onPushRoll) onPushRoll();
    const canAddStress = result.yellowResults.length < 10;
    setStress((s) => Math.min(10, s + 1));
    const newWhite = result.whiteResults.map(d => d === 6 ? d : roll1());
    const rerolledYellow = result.yellowResults.map(d => d === 6 ? d : roll1());
    const newYellow = canAddStress ? [...rerolledYellow, roll1()] : rerolledYellow;
    const r = buildResult(newWhite, newYellow, true);
    setResult(r);
    setPushState('pushed');
    triggerAnimate();
    if (r.hasPanic) rollPanic(Math.min(10, stress + 1));
  };

  const resetAll = () => {
    setResult(null);
    setPanicResult(null);
    setShowEffect(false);
    setPushState('initial');
  };

  const isPanic = result?.hasPanic;
  const canPush = pushState === 'initial' && result && !isPanic;
  const title = skillName && attributeName ? `${skillName} · ${attributeName}` : skillName || attributeName || 'Year Zero Engine';
  const totalWhite = attr + skill + gear;

  return (
    <Dialog
      open
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      classes={{ paper: isPanic ? classes.dialogPaperPanic : classes.dialogPaper }}
    >
      {/* ── Header ── */}
      {isPanic ? (
        <div className={classes.headerPanic}>
          <div>
            <div className={classes.headerSubtitle} style={{ color: THEME.accentRed }}>
              Year Zero Engine — Pânico
            </div>
            <div className={classes.headerTitle} style={{ color: THEME.panicText }}>{title}</div>
          </div>
          <div className={classes.headerIconBoxPanic}>
            <WarningIcon style={{ color: THEME.accentRed, fontSize: 18 }} />
          </div>
        </div>
      ) : (
        <div className={classes.header}>
          <div>
            <div className={classes.headerSubtitle} style={{ color: '#9f9f9f' }}>Year Zero Engine</div>
            <div className={classes.headerTitle} style={{ color: THEME.textWhite }}>{title}</div>
          </div>
        </div>
      )}

      {/* ── Content ── */}
      <DialogContent className={classes.content} style={{ padding: THEME.contentPadding }}>
        {!result ? (
          /* Input screen */
          <>
            <div className={classes.inputGrid} style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
              <DiceInput classes={classes} label="Atributo" value={attr} onChange={setAttr} accentColor="#bbb" max={6} />
              <DiceInput classes={classes} label="Habilidade" value={skill} onChange={setSkill} accentColor="#bbb" max={6} />
              <DiceInput classes={classes} label="Equipamento" value={gear} onChange={setGear} accentColor="#bbb" max={6} />

              {/* O estresse no Year Zero pode chegar até 10 (Trauma), por isso o max={10} */}
              <div style={{ gridColumn: "1 / -1" }}><DiceInput classes={classes} label="Estresse" value={stress} onChange={setStress} accentColor={THEME.accentYellow} max={10} /></div>
            </div>
            <div className={classes.totalsBar} style={{ flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 2 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={classes.totalsLabel}>Rolar</span>
                <span className={classes.totalsValue} style={{ color: THEME.textWhite, fontSize: 22 }}>{totalWhite + stress}</span>
                <span className={classes.totalsLabel}>dados</span>
              </div>
              <span style={{ fontSize: 12, color: THEME.textMuted }}>
                ({totalWhite} brancos + <span style={{ color: THEME.accentYellow }}>{stress}</span> estresse)
              </span>
            </div>
          </>
        ) : isPanic ? (
          /* ── Tela de Pânico (sem sucessos/dados) ── */
          <>
            <div style={{
              textAlign: 'center',
              padding: '20px 0 16px',
            }}>
              <div style={{
                fontSize: 40,
                fontWeight: 700,
                fontFamily: THEME.fontPrimary,
                color: THEME.accentRed,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                lineHeight: 1,
              }}>
                Pânico
              </div>
              <div style={{
                fontSize: 12,
                fontFamily: THEME.fontPrimary,
                color: THEME.panicText,
                marginTop: 10,
                letterSpacing: '0.05em',
              }}>
                Você tirou o resultado (1) nos dados de estresse
              </div>
            </div>

            {/* Dados de estresse com destaque nos pânicos */}
            {result.yellowDiceCount > 0 && (
              <div style={{
                background: THEME.panicBg,
                border: `0.5px solid ${THEME.panicBorder}`,
                borderRadius: 10,
                padding: '14px 16px',
                marginBottom: 12,
              }}>
                <div style={{
                  fontSize: 10,
                  color: THEME.accentRed,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  marginBottom: 10,
                  fontFamily: THEME.fontPrimary,
                }}>
                  Dados de estresse — {result.panics}
                </div>
                <div className={classes.diceGrid}>
                  {result.yellowResults.map((v, i) => (
                    <DieFace key={`py${i}`} value={v} type="yellow" animate={v === 1} size={diceSize} />
                  ))}
                </div>
              </div>
            )}

            <PanicPanel
              classes={classes}
              panicRollResult={panicResult}
              showEffect={showEffect}
              onReveal={() => setShowEffect(true)}
            />
          </>
        ) : (
          /* Result screen (sem pânico) */
          <>
            {/* Success block */}
            <div className={classes.successBlock}>
              <div className={classes.successLabel}>Sucessos</div>
              <div className={classes.successNumber}
                style={{ color: result.successes > 0 ? THEME.accentGreen : THEME.textMuted }}>
                {result.successes}
              </div>
              <div className={classes.successText}
                style={{ color: result.successes > 0 ? THEME.accentGreen : THEME.textMuted }}>
                {result.successes > 0 ? 'Ação bem-sucedida!' : 'Ação falhou'}
              </div>
            </div>

            {/* White dice group */}
            {result.whiteDiceCount > 0 && (
              <>
                <div className={classes.diceGroupLabel}>
                  Dados brancos · {result.whiteSuccesses} sucesso{result.whiteSuccesses !== 1 ? 's' : ''}
                </div>
                <div className={classes.diceGrid}
                  style={{ animation: animate ? 'fadeUp 0.3s ease' : 'none' }}>
                  {result.whiteResults.map((v, i) => (
                    <DieFace key={`w${i}`} value={v} type="white" animate={animate} size={diceSize} />
                  ))}
                </div>
              </>
            )}

            {/* Yellow dice group */}
            {result.yellowDiceCount > 0 && (
              <>
                <div className={classes.diceGroupLabel}>
                  Dados de estresse · {result.yellowSuccesses} sucesso{result.yellowSuccesses !== 1 ? 's' : ''}
                </div>
                <div className={classes.diceGrid}
                  style={{ animation: animate ? 'fadeUp 0.3s ease' : 'none' }}>
                  {result.yellowResults.map((v, i) => (
                    <DieFace key={`y${i}`} value={v} type="yellow" animate={animate} size={diceSize} />
                  ))}
                </div>
              </>
            )}

            {/* Push warning */}
            {canPush && (
              <div className={classes.pushWarning}>
                <WarningIcon style={{ fontSize: 14 }} />
                Empurre para rerolar dados que não sejam 1 ou 6.
              </div>
            )}
          </>
        )}
      </DialogContent>

      {/* ── Footer ── */}
      <div className={isPanic ? classes.footerPanic : classes.footer}>
        <button className={classes.btnClose} onClick={() => {
          console.log('📡 [MODAL] Fechando e tentando enviar:', {
            temOnUpdate: !!onUpdate,
            atributo: attributeName,
            valorAttr: attr
          });
          if (onUpdate) {
            if (attributeName) onUpdate('attribute', attributeName, attr);
            if (skillName) onUpdate('skill', skillName, skill);
          }
          handleClose();
        }}>Fechar</button>
        <div style={{ display: 'flex', gap: 8 }}>
          {result && (
            <button className={classes.btnSecondary} onClick={resetAll}>Nova Rolagem</button>
          )}
          {canPush && (
            <button className={classes.btnPush} onClick={doPush}>
              <ReplayIcon style={{ fontSize: 14 }} />
              Empurrar (+1 Estresse)
            </button>
          )}
          {!result && (
            <button className={classes.btnRoll} onClick={doRoll} disabled={rolling}>
              <CasinoIcon style={{ fontSize: 16 }} />
              {rolling ? 'Rolando…' : 'Rolar'}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
}

export default withStyles(styles)(YearZeroDiceModalRaw);