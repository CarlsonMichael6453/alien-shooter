/**
 * Play vs menu vs pause for a keyboard or controller.
 * Used by AS-78's useGameInput once that lands; also covered here so an open
 * upgrade pick is treated as a menu (d-pad and A can move between the cards).
 */
export type GamePadContext = 'pause' | 'menu' | 'play';

export function gameInputContext(
  ui: string,
  campaignScreen: unknown,
  state: { mode?: string; run?: { offer?: unknown } } | null,
): GamePadContext {
  if (ui === 'pause') return 'pause';
  if (ui !== 'none' || campaignScreen != null || state?.mode !== 'playing' || !!state?.run?.offer) return 'menu';
  return 'play';
}
