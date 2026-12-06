import type { VeraLine } from './story';

/**
 * Vera's line after the first wave of a sector. It plays once, ever, the first time a
 * player clears a first wave. After that she rotates through short variations in the
 * same warm voice, never the same one twice in a row, and sometimes says nothing so it
 * is not heard every sector. Every line is safe before the reveal: she calls the pilot
 * "scout" at most, and no line promises or hints at anything about her.
 */
export const WAVE_CLEAR_FIRST: VeraLine = { text: 'That wave is down. Stay with me.', mood: 'smiling' };

export const WAVE_CLEAR_LINES: readonly VeraLine[] = [
  { text: 'Nice flying, scout. Keep it up.', mood: 'smiling' },
  { text: "Sky's clear for now. Eyes up.", mood: 'smiling' },
  { text: 'Clean work. More are coming.', mood: 'smiling' },
  { text: "That's the way. Stay sharp.", mood: 'smiling' },
  { text: 'Good. Catch your breath, then keep moving.', mood: 'neutral' },
  { text: 'One wave down. Keep your nerve, scout.', mood: 'smiling' },
  { text: 'They did not see that coming. Nice.', mood: 'smiling' },
];

/** Chance she stays quiet after a varied line would have played. Never twice running. */
export const WAVE_CLEAR_SKIP = 0.35;

export interface WaveClearMemory {
  /** The very first line has been heard on this device. */
  firstDone: boolean;
  /** Index into WAVE_CLEAR_LINES of the last varied line, or -1. */
  last: number;
  /** The previous first-wave clear stayed quiet. */
  skippedLast: boolean;
}

export const FRESH_WAVE_CLEAR: WaveClearMemory = { firstDone: false, last: -1, skippedLast: false };
export const WAVE_CLEAR_KEY = 'alien-shooter:wave-clear';

export function parseWaveClear(raw: string | null): WaveClearMemory {
  if (!raw) return { ...FRESH_WAVE_CLEAR };
  try {
    const value = JSON.parse(raw) as Partial<WaveClearMemory> | null;
    if (!value || typeof value !== 'object') return { ...FRESH_WAVE_CLEAR };
    const last = typeof value.last === 'number' && Number.isInteger(value.last) && value.last >= 0 && value.last < WAVE_CLEAR_LINES.length ? value.last : -1;
    return { firstDone: value.firstDone === true, last, skippedLast: value.skippedLast === true };
  } catch {
    return { ...FRESH_WAVE_CLEAR };
  }
}

/**
 * Choose the line for this first-wave clear. `roll` returns 0 to 1 (the game's seeded
 * generator). Returns the line to say, or null to stay quiet, and the memory to keep.
 */
export function pickWaveClear(memory: WaveClearMemory, roll: () => number): { line: VeraLine | null; memory: WaveClearMemory } {
  if (!memory.firstDone) return { line: WAVE_CLEAR_FIRST, memory: { firstDone: true, last: -1, skippedLast: false } };
  if (!memory.skippedLast && roll() < WAVE_CLEAR_SKIP) return { line: null, memory: { ...memory, skippedLast: true } };
  // Pick among the lines other than the last one, so it never repeats back to back.
  const pool = WAVE_CLEAR_LINES.map((_, index) => index).filter((index) => index !== memory.last);
  const index = pool[Math.min(pool.length - 1, Math.floor(roll() * pool.length))];
  return { line: WAVE_CLEAR_LINES[index], memory: { firstDone: true, last: index, skippedLast: false } };
}

let current: WaveClearMemory = { ...FRESH_WAVE_CLEAR };
let onChange: ((memory: WaveClearMemory) => void) | null = null;

export function waveClearMemory(): WaveClearMemory {
  return current;
}

/** Install what was saved on this device, and where to save changes. */
export function setWaveClearMemory(memory: WaveClearMemory, save: ((memory: WaveClearMemory) => void) | null = onChange): void {
  current = memory;
  onChange = save;
}

/** The next first-wave line for the campaign, remembering the choice across sessions. */
export function nextWaveClearLine(roll: () => number): VeraLine | null {
  const result = pickWaveClear(current, roll);
  current = result.memory;
  onChange?.(current);
  return result.line;
}

export async function loadWaveClear(store: { getItem(key: string): Promise<string | null> }): Promise<WaveClearMemory> {
  const memory = parseWaveClear(await store.getItem(WAVE_CLEAR_KEY));
  setWaveClearMemory(memory, (next) => {
    void (store as { setItem?: (key: string, value: string) => Promise<void> }).setItem?.(WAVE_CLEAR_KEY, JSON.stringify(next));
  });
  return memory;
}
