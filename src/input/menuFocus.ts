/**
 * Menu focus logic: which button gets focus next when the player presses a
 * direction. Pure geometry, so the DOM glue stays thin and this stays testable.
 */

export type FocusDir = 'up' | 'down' | 'left' | 'right';

export interface FocusRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function center(rect: FocusRect): { x: number; y: number } {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

/** Gap between two ranges on one axis: 0 when they overlap. */
function gap(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  if (bStart >= aEnd) return bStart - aEnd;
  if (aStart >= bEnd) return aStart - bEnd;
  return 0;
}

/**
 * Index to focus after pressing `dir` from `current`. Candidates must lie past the
 * current button in that direction; the nearest wins, with sideways drift weighted
 * double so a column of buttons stays a column. Up and down wrap from the last
 * button to the first (and back) so a long list never dead-ends; left and right do not.
 * Returns `current` when there is nowhere to go.
 */
export function nextFocus(rects: FocusRect[], current: number, dir: FocusDir, wrapEnds = true): number {
  if (rects.length === 0) return -1;
  if (current < 0 || current >= rects.length) return 0;
  const from = rects[current];
  const c = center(from);
  const vertical = dir === 'up' || dir === 'down';
  let best = -1;
  let bestCost = Number.POSITIVE_INFINITY;
  for (let index = 0; index < rects.length; index += 1) {
    if (index === current) continue;
    const to = rects[index];
    const t = center(to);
    const along = vertical ? (dir === 'down' ? t.y - c.y : c.y - t.y) : dir === 'right' ? t.x - c.x : c.x - t.x;
    if (along <= 1) continue;
    // Sideways distance is how far the two buttons are from overlapping on the other axis,
    // plus a small share of their center offset so a better-aligned one wins a tie.
    const side = vertical ? gap(from.x, from.x + from.w, to.x, to.x + to.w) : gap(from.y, from.y + from.h, to.y, to.y + to.h);
    const drift = Math.abs(vertical ? t.x - c.x : t.y - c.y);
    const cost = along + side * 2 + drift * 0.25;
    if (cost < bestCost) {
      best = index;
      bestCost = cost;
    }
  }
  if (best >= 0) return best;
  if (!vertical || !wrapEnds) return current;
  // Wrap: jump to the far end of the list, nearest in column.
  let wrap = current;
  let wrapCost = Number.POSITIVE_INFINITY;
  for (let index = 0; index < rects.length; index += 1) {
    if (index === current) continue;
    const t = center(rects[index]);
    const edge = dir === 'down' ? t.y : -t.y;
    const cost = edge * 4 + Math.abs(t.x - c.x);
    if (cost < wrapCost) {
      wrap = index;
      wrapCost = cost;
    }
  }
  return wrap;
}

/** Where focus starts when a menu opens: the selected item, else the first one in reading order. */
export function initialFocus(selected: boolean[]): number {
  if (selected.length === 0) return -1;
  const chosen = selected.indexOf(true);
  return chosen >= 0 ? chosen : 0;
}

const BACK_LABEL = /^(close|back|resume|cancel|done|later|continue playing)$/i;

/**
 * Which button the back action presses. The last matching label wins, so a sheet
 * opened over a screen (whose own Close comes later in the page) is dismissed first.
 */
export function backTarget(labels: string[]): number {
  for (let index = labels.length - 1; index >= 0; index -= 1) {
    if (BACK_LABEL.test(labels[index].trim())) return index;
  }
  return -1;
}
