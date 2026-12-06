/**
 * Every word of the end credits lives here. Edit this file to change the roll.
 * The timing below is for the music: it is a 20-bar piece of about 74 seconds.
 */

export const CREDIT_TITLE = 'AZHUREL';
export const CREDIT_STUDIO = 'A KoiFlame Studios Production';
export const CREDIT_THANKS: readonly string[] = ['Thank you for playing.', 'We hope you enjoyed the journey.'];
export const CREDIT_LOGO = 'KoiFlame';
export const CREDIT_LEGAL = '© 2026 KoiFlame Studios LLC. All rights reserved.';

/** Header for the Special Thanks block. It only shows when SPECIAL_THANKS has names. */
export const SPECIAL_THANKS_HEADER = 'Special Thanks';
/** Add names here, one per line. Empty means the whole section is hidden. */
export const SPECIAL_THANKS: readonly string[] = [];

export type CreditKind = 'title' | 'studio' | 'header' | 'name' | 'thanks' | 'logo' | 'legal';

export interface CreditItem {
  id: string;
  kind: CreditKind;
  text: string;
  /** Seconds (at normal speed) when it starts to fade in, and when it starts to fade out. */
  show: number;
  hide: number;
}

export const CREDIT_FADE_IN = 2.5;
export const CREDIT_FADE_OUT = 2;

/** Seconds the Special Thanks block adds when it has names. */
export function specialThanksSpan(names: readonly string[]): number {
  return names.length === 0 ? 0 : 7 + 1.3 * names.length;
}

/**
 * The roll as a timeline. Title and studio line first, then (only if there are names)
 * Special Thanks, then the thank-you message that lingers over the climax of the music,
 * then KoiFlame and the copyright fade in. `end` is when the Main Menu button appears.
 */
export function creditsPlan(names: readonly string[] = SPECIAL_THANKS): { items: CreditItem[]; end: number } {
  const items: CreditItem[] = [
    { id: 'title', kind: 'title', text: CREDIT_TITLE, show: 1.5, hide: 14.5 },
    { id: 'studio', kind: 'studio', text: CREDIT_STUDIO, show: 5.5, hide: 14.5 },
  ];
  const cleaned = names.map((name) => name.trim()).filter((name) => name.length > 0);
  const span = specialThanksSpan(cleaned);
  if (cleaned.length > 0) {
    const start = 17;
    const hide = start + span - 3;
    items.push({ id: 'special-header', kind: 'header', text: SPECIAL_THANKS_HEADER, show: start, hide });
    cleaned.forEach((name, index) => items.push({ id: `special-${index}`, kind: 'name', text: name, show: start + 1.5 + index * 1.3, hide }));
  }
  const base = 30 + span;
  CREDIT_THANKS.forEach((line, index) => items.push({ id: `thanks-${index}`, kind: 'thanks', text: line, show: base + index * 6.5, hide: base + 27 }));
  items.push({ id: 'logo', kind: 'logo', text: CREDIT_LOGO, show: base + 30.5, hide: Infinity });
  items.push({ id: 'legal', kind: 'legal', text: CREDIT_LEGAL, show: base + 34.5, hide: Infinity });
  return { items, end: base + 39 };
}

/** 0 to 1 opacity of an item at time `t`. */
export function creditOpacity(item: Pick<CreditItem, 'show' | 'hide'>, t: number): number {
  const fadeIn = Math.min(1, Math.max(0, (t - item.show) / CREDIT_FADE_IN));
  const fadeOut = item.hide === Infinity ? 1 : Math.min(1, Math.max(0, (item.hide + CREDIT_FADE_OUT - t) / CREDIT_FADE_OUT));
  return Math.min(fadeIn, fadeOut);
}

/** Tap, Enter or the A button runs the roll this many times faster. */
export const CREDIT_FAST = 4;
