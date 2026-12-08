/**
 * Ways to pick one of the three post-boss upgrade cards.
 * Keyboard: 1–3, X/Y/B (the Xbox face-button labels), arrows/Enter.
 * Gamepad: west/north/east (X/Y/B on Xbox) pick directly; d-pad or stick + south (A) also works.
 */

/** Xbox-standard face buttons that map onto cards 1, 2 and 3. */
export const UPGRADE_PAD_BUTTONS = [2, 3, 1] as const;
export const PAD_SOUTH = 0;
export const PAD_UP = 12;
export const PAD_DOWN = 13;
export const STICK_ENGAGE = 0.6;
export const STICK_RELEASE = 0.4;

const KEY_INDEX: Record<string, number> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
  KeyX: 0,
  KeyY: 1,
  KeyB: 2,
};

/**
 * The highlighted card after the number of cards changes. A two-pick day drops from three
 * cards to two after the first choice: a highlight left on the third would point at
 * nothing, and Enter or A would then pick nothing.
 */
export function clampFocus(index: number, count: number): number {
  if (count <= 0 || !Number.isFinite(index)) return 0;
  return Math.min(Math.max(0, Math.floor(index)), count - 1);
}

export function upgradeIndexFromKey(code: string, count: number): number | null {
  const index = KEY_INDEX[code];
  if (index == null || index < 0 || index >= count) return null;
  return index;
}

export function upgradeIndexFromPad(pressed: ReadonlyArray<{ pressed?: boolean; value?: number } | undefined>, count: number): number | null {
  for (let index = 0; index < UPGRADE_PAD_BUTTONS.length && index < count; index += 1) {
    const button = pressed[UPGRADE_PAD_BUTTONS[index]];
    if (button && (button.pressed || (button.value ?? 0) > 0.5)) return index;
  }
  return null;
}

export function padDirHeld(pressed: ReadonlyArray<{ pressed?: boolean; value?: number } | undefined>, axes: readonly number[], axisLatched: boolean): { dir: -1 | 0 | 1; latch: boolean } {
  const up = !!(pressed[PAD_UP] && (pressed[PAD_UP]!.pressed || (pressed[PAD_UP]!.value ?? 0) > 0.5));
  const down = !!(pressed[PAD_DOWN] && (pressed[PAD_DOWN]!.pressed || (pressed[PAD_DOWN]!.value ?? 0) > 0.5));
  const axis = typeof axes[1] === 'number' && Number.isFinite(axes[1]) ? axes[1] : 0;
  if (up || axis <= -STICK_ENGAGE) return { dir: -1, latch: true };
  if (down || axis >= STICK_ENGAGE) return { dir: 1, latch: true };
  if (axisLatched && Math.abs(axis) >= STICK_RELEASE) return { dir: 0, latch: true };
  return { dir: 0, latch: false };
}

export function padSouthHeld(pressed: ReadonlyArray<{ pressed?: boolean; value?: number } | undefined>): boolean {
  const button = pressed[PAD_SOUTH];
  return !!button && (button.pressed || (button.value ?? 0) > 0.5);
}

/** True when the shared pad navigator (AS-78) is already driving focus on this screen. */
export function padNavOwns(root: { querySelector?: (sel: string) => unknown } | null): boolean {
  return !!root?.querySelector?.('[data-pad-focus]');
}
