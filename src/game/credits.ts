/**
 * Every word of the end credits lives here, except the campaign's closing lines,
 * which come from ENDING_LINES in story.ts so they can be edited in one place.
 * The roll keeps its original pacing. Quiet Horizons can finish while the logo
 * and Main Menu button remain on screen.
 */

import { ENDING_LINES } from './story';

export const CREDIT_TITLE = 'AZHUREL';
export const CREDIT_STUDIO = 'A KoiFlame Studios Production';
export const CREDIT_THANKS: readonly string[] = ['Thank you for playing.', 'We hope you enjoyed the journey.'];
export const CREDIT_LOGO = 'KoiFlame';
export const CREDIT_LEGAL = '© 2026 KoiFlame Studios LLC. All rights reserved.';

/** Header for the Special Thanks block. It only shows when SPECIAL_THANKS has names. */
export const SPECIAL_THANKS_HEADER = 'Special Thanks';
/** Add names here, one per line. Empty means the whole section is hidden. */
export const SPECIAL_THANKS: readonly string[] = [];

export type CreditKind = 'opening' | 'title' | 'studio' | 'header' | 'name' | 'thanks' | 'logo' | 'legal';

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
 * The roll as a timeline. The campaign's closing lines fade in one by one over the
 * painted worlds, then the title and studio line, then (only if there are names)
 * Special Thanks, then the thank-you message that lingers over the climax of the
 * music, then KoiFlame and the copyright fade in. `end` is when the Main Menu
 * button appears.
 */
export function creditsPlan(names: readonly string[] = SPECIAL_THANKS): { items: CreditItem[]; end: number } {
  const items: CreditItem[] = [];
  ENDING_LINES.forEach((line, index) => {
    const show = 2 + index * 7;
    const hide = index === ENDING_LINES.length - 1 ? 24 : show + 6;
    items.push({ id: `opening-${index}`, kind: 'opening', text: line, show, hide });
  });
  const titleShow = 26;
  const titleHide = 38;
  items.push({ id: 'title', kind: 'title', text: CREDIT_TITLE, show: titleShow, hide: titleHide });
  items.push({ id: 'studio', kind: 'studio', text: CREDIT_STUDIO, show: titleShow + 3.5, hide: titleHide });
  const cleaned = names.map((name) => name.trim()).filter((name) => name.length > 0);
  const span = specialThanksSpan(cleaned);
  if (cleaned.length > 0) {
    const start = titleHide + 2.5;
    const hide = start + span - 3;
    items.push({ id: 'special-header', kind: 'header', text: SPECIAL_THANKS_HEADER, show: start, hide });
    cleaned.forEach((name, index) => items.push({ id: `special-${index}`, kind: 'name', text: name, show: start + 1.5 + index * 1.3, hide }));
  }
  const base = 41 + span;
  CREDIT_THANKS.forEach((line, index) => items.push({ id: `thanks-${index}`, kind: 'thanks', text: line, show: base + index * 6, hide: base + 18 }));
  items.push({ id: 'logo', kind: 'logo', text: CREDIT_LOGO, show: base + 21, hide: Infinity });
  items.push({ id: 'legal', kind: 'legal', text: CREDIT_LEGAL, show: base + 24.5, hide: Infinity });
  return { items, end: base + 29 };
}

/** 0 to 1 opacity of an item at time `t`. */
export function creditOpacity(item: Pick<CreditItem, 'show' | 'hide'>, t: number): number {
  const fadeIn = Math.min(1, Math.max(0, (t - item.show) / CREDIT_FADE_IN));
  const fadeOut = item.hide === Infinity ? 1 : Math.min(1, Math.max(0, (item.hide + CREDIT_FADE_OUT - t) / CREDIT_FADE_OUT));
  return Math.min(fadeIn, fadeOut);
}

/** Tap, Enter or the A button runs the roll this many times faster. */
export const CREDIT_FAST = 4;

/** The roll crosses this many painted worlds, each melting into the next over CREDIT_CROSSFADE seconds. */
export const CREDIT_WORLDS = 6;
export const CREDIT_CROSSFADE = 3;

/**
 * When world `index` is on screen: it fades in over the crossfade before its share of the roll
 * and stays fully opaque until the next world has finished fading in over it. Seconds.
 */
export function worldWindow(index: number, end: number, worlds = CREDIT_WORLDS): { start: number; full: number; gone: number } {
  const span = end / worlds;
  const start = index === 0 ? 0 : index * span - CREDIT_CROSSFADE;
  const full = index === 0 ? 0 : index * span;
  const gone = index === worlds - 1 ? Infinity : (index + 1) * span;
  return { start, full, gone };
}

/** Ids of the items that are at all visible at time `t`, in plan order. */
export function visibleCredits(items: readonly CreditItem[], t: number): string[] {
  return items.filter((item) => creditOpacity(item, t) > 0.002).map((item) => item.id);
}
