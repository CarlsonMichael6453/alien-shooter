/**
 * Campaign music: one synth theme per place, so every world sounds like itself.
 * Endless keeps the ship themes in shipThemes.ts. Nothing here is a recording.
 *
 * A theme is a four-bar loop of eighth notes. Each bar has a chord (root offset and
 * chord tones in semitones above it); the lead arpeggiates the chord with `arp`, the bass
 * plays the chord root on `bassSteps`, and kick and hat land on their own steps. Boss
 * fights play the same harmony faster, with a harder lead and a kick on every beat.
 */
import type { MusicVoice } from './shipThemes';

export type WorldId = 'breakout' | 'cinder' | 'rose' | 'tide' | 'drift' | 'shatter' | 'rime' | 'umbra' | 'finale';

export interface WorldTheme {
  id: WorldId;
  /** Lead root in Hz. The bass sits two octaves under it. */
  root: number;
  /** Seconds per eighth note. */
  step: number;
  /** One chord per bar: [root offset, ...tones above that root], in semitones. */
  bars: ReadonlyArray<readonly number[]>;
  /** Lead pattern over one bar: an index into the chord tones (tones repeat an octave up), or -1 for a rest. */
  arp: readonly number[];
  lead: MusicVoice;
  bass: MusicVoice;
  /** Eighth-note steps in a bar where the bass plays. */
  bassSteps: readonly number[];
  kickSteps: readonly number[];
  hatSteps: readonly number[];
  /** Lead loudness, before the music volume. */
  level: number;
}

const MINOR = [0, 3, 7] as const;
const MAJOR = [0, 4, 7] as const;

export const WORLD_THEMES: Record<WorldId, WorldTheme> = {
  // The prison ship: urgent and mechanical.
  breakout: {
    id: 'breakout', root: 174.6, step: 0.19, lead: 'square', bass: 'triangle', level: 0.34,
    bars: [[0, ...MINOR], [0, ...MINOR], [-4, ...MAJOR], [-2, ...MAJOR]],
    arp: [0, 1, 2, 1, 0, 1, 2, 3], bassSteps: [0, 2, 4, 6], kickSteps: [0, 4], hatSteps: [1, 3, 5, 7],
  },
  // Cinder Reach: a forge rhythm in D minor.
  cinder: {
    id: 'cinder', root: 146.8, step: 0.2, lead: 'sawtooth', bass: 'triangle', level: 0.3,
    bars: [[0, ...MINOR], [-4, ...MAJOR], [-2, ...MAJOR], [0, ...MINOR]],
    arp: [0, 2, 1, 2, 0, 2, 3, 2], bassSteps: [0, 3, 4, 7], kickSteps: [0, 3, 4], hatSteps: [2, 6],
  },
  // Rosefall: light and bright, E major.
  rose: {
    id: 'rose', root: 329.6, step: 0.18, lead: 'sine', bass: 'triangle', level: 0.4,
    bars: [[0, ...MAJOR], [-3, ...MINOR], [5, ...MAJOR], [7, ...MAJOR]],
    arp: [0, 1, 2, 3, 2, 1, 2, -1], bassSteps: [0, 4], kickSteps: [0], hatSteps: [1, 3, 5, 7],
  },
  // Tidehollow: slow and deep, A minor with an open ninth.
  tide: {
    id: 'tide', root: 220, step: 0.26, lead: 'triangle', bass: 'sine', level: 0.36,
    bars: [[0, 0, 3, 7, 14], [-4, 0, 4, 7, 14], [-7, 0, 3, 7, 14], [-5, 0, 4, 7, 14]],
    arp: [0, 2, 4, 2, 1, 3, -1, 2], bassSteps: [0, 5], kickSteps: [], hatSteps: [],
  },
  // Hollow Drift: dusty and syncopated, E minor.
  drift: {
    id: 'drift', root: 164.8, step: 0.22, lead: 'square', bass: 'triangle', level: 0.28,
    bars: [[0, ...MINOR], [5, ...MINOR], [0, ...MINOR], [7, ...MAJOR]],
    arp: [0, -1, 2, 0, 1, -1, 2, 3], bassSteps: [0, 3, 6], kickSteps: [0, 3, 6], hatSteps: [1, 2, 5, 7],
  },
  // The Shatter Belt: tense, with a flat second.
  shatter: {
    id: 'shatter', root: 196, step: 0.2, lead: 'sawtooth', bass: 'triangle', level: 0.26,
    bars: [[0, ...MINOR], [1, ...MAJOR], [0, ...MINOR], [-2, ...MAJOR]],
    arp: [0, 1, 2, 1, 3, 1, 2, 1], bassSteps: [0, 2, 4, 6], kickSteps: [0, 4], hatSteps: [1, 3, 5, 7],
  },
  // Rime Expanse: sparse bells in B minor.
  rime: {
    id: 'rime', root: 493.9, step: 0.28, lead: 'sine', bass: 'sine', level: 0.34,
    bars: [[0, ...MINOR], [-5, ...MAJOR], [-2, ...MAJOR], [-7, ...MAJOR]],
    arp: [3, -1, 2, -1, 1, -1, 2, 0], bassSteps: [0], kickSteps: [], hatSteps: [3, 7],
  },
  // Umbral Deep: heavy and low, C sharp phrygian.
  umbra: {
    id: 'umbra', root: 138.6, step: 0.24, lead: 'sawtooth', bass: 'sawtooth', level: 0.3,
    bars: [[0, ...MINOR], [1, ...MAJOR], [0, ...MINOR], [-2, ...MINOR]],
    arp: [0, -1, 0, 1, -1, 2, 1, -1], bassSteps: [0, 1, 4, 5], kickSteps: [0, 4], hatSteps: [2, 6],
  },
  // The Prism Engine: the fastest, all six worlds' tension at once.
  finale: {
    id: 'finale', root: 196, step: 0.17, lead: 'sawtooth', bass: 'sawtooth', level: 0.3,
    bars: [[0, ...MINOR], [-4, ...MAJOR], [-7, ...MINOR], [-5, ...MAJOR]],
    arp: [0, 1, 2, 3, 2, 1, 0, 1], bassSteps: [0, 2, 4, 6], kickSteps: [0, 2, 4, 6], hatSteps: [1, 3, 5, 7],
  },
};

const SECTOR_WORLDS: readonly WorldId[] = ['cinder', 'rose', 'tide', 'drift', 'rime', 'umbra'];

/** Which campaign theme should play, or null for Endless (ship themes). */
export function musicWorld(state: {
  runKind: 'endless' | 'campaign';
  mode: 'ready' | 'playing' | 'over';
  campaignStage: string;
  campaignSector: number;
  breakoutBoss: boolean;
}): WorldId | null {
  if (state.runKind !== 'campaign' || state.mode === 'ready') return null;
  if (state.campaignStage === 'breakout' || state.breakoutBoss) return 'breakout';
  if (state.campaignStage === 'finale') return 'finale';
  if (state.campaignStage === 'shatter') return 'shatter';
  return SECTOR_WORLDS[state.campaignSector] ?? null;
}

export interface WorldNote {
  freq: number;
  dur: number;
  gain: number;
  voice: MusicVoice;
}

export interface WorldStep {
  lead: WorldNote | null;
  bass: WorldNote | null;
  kick: boolean;
  hat: boolean;
}

/** Seconds per eighth note, boss fights a little faster. */
export function worldStepSeconds(theme: WorldTheme, boss: boolean): number {
  return boss ? theme.step * 0.82 : theme.step;
}

function hz(root: number, semitones: number): number {
  return root * 2 ** (semitones / 12);
}

/** Everything that plays on one eighth note of the loop. Pure, so it can be tested. */
export function worldStep(theme: WorldTheme, step: number, boss: boolean): WorldStep {
  const inBar = ((step % 8) + 8) % 8;
  const bar = theme.bars[Math.floor(step / 8) % theme.bars.length];
  const [offset, ...tones] = bar;
  const pick = theme.arp[inBar];
  let lead: WorldNote | null = null;
  if (pick >= 0) {
    const octave = Math.floor(pick / tones.length);
    const tone = tones[pick % tones.length] + octave * 12;
    lead = {
      freq: hz(theme.root, offset + tone),
      dur: boss ? 0.12 : Math.min(0.3, theme.step * 0.85),
      gain: theme.level * (inBar === 0 ? 1.25 : inBar % 2 === 0 ? 1 : 0.8),
      voice: boss ? 'sawtooth' : theme.lead,
    };
  }
  // The bass plays the chord root in the 45 to 110 Hz octave, low but still there on a phone.
  let low = hz(theme.root, offset);
  while (low >= 110) low /= 2;
  while (low < 45) low *= 2;
  const bass = theme.bassSteps.includes(inBar) || (boss && inBar % 2 === 0)
    ? { freq: low, dur: Math.min(0.32, theme.step * 1.2), gain: 0.34, voice: theme.bass }
    : null;
  const kick = boss ? inBar % 2 === 0 : theme.kickSteps.includes(inBar);
  const hat = boss ? inBar % 2 === 1 : theme.hatSteps.includes(inBar);
  return { lead, bass, kick, hat };
}
