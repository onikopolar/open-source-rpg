// Vida generica: todo sistema grava current_hit_points / max_hit_points no banco.
// Aqui fica so a regra de "personagem machucado".

export const DEFAULT_THRESHOLD = 1 / 3;

// Vida normalizada: { current, max }
export const getHealth = (c) => ({
  current: typeof c?.current_hit_points === 'number' ? c.current_hit_points : 0,
  max: typeof c?.max_hit_points === 'number' ? c.max_hit_points : 0,
});

// Machucado quando current/max <= 1/3. Com max 0 (0/0) nao conta como machucado.
export const isInjured = (c) => {
  if (!c) return false;
  const { current, max } = getHealth(c);
  if (!(max > 0)) return false;
  return current / max <= DEFAULT_THRESHOLD;
};
