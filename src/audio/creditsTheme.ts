/**
 * The credits music: slow, wide and triumphant, in D major. One 20-bar piece, about 74
 * seconds, that ends on its own tonic so it loops back to the quiet opening without a
 * seam. Made with the same synth voices as the rest of the game (arcade.ts plays these
 * notes); nothing here is a recording.
 *
 * Shape, four bars a phrase: (1) bells and a low pad, (2) the theme enters, (3) strings
 * and timpani build, (4) the full theme climbs to its high D, (5) the resolution fades
 * back to the bells.
 */

export const CREDITS_ID = 'credits' as const;
/** Seconds per eighth note. A bar is 3.68 s, a quarter note is 0.92 s. */
export const CREDITS_STEP = 0.46;
export const CREDITS_BARS = 20;
export const CREDITS_STEPS = CREDITS_BARS * 8;
export const CREDITS_SECONDS = CREDITS_STEPS * CREDITS_STEP;

export type CreditsVoice = 'pad' | 'strings' | 'bass' | 'lead' | 'bell' | 'timpani' | 'crash' | 'swell';

export interface CreditsNote {
  voice: CreditsVoice;
  freq: number;
  /** Seconds. */
  dur: number;
  gain: number;
  /** Seconds to fade in. */
  attack: number;
}

/** Keeps the credits no louder than the game's other music. */
const MASTER = 0.4;
const D3 = 146.83;
const D4 = 293.66;
const MAJOR = [0, 4, 7] as const;
const MINOR = [0, 3, 7] as const;
const hz = (root: number, semitones: number) => root * 2 ** (semitones / 12);

interface Chord {
  /** Semitones from D. */
  root: number;
  tones: readonly number[];
}
const D: Chord = { root: 0, tones: MAJOR };
const A: Chord = { root: -5, tones: MAJOR };
const BM: Chord = { root: -3, tones: MINOR };
const G: Chord = { root: -7, tones: MAJOR };
/** One chord per bar. */
export const CREDITS_CHORDS: readonly Chord[] = [
  D, A, BM, G, // 1 intro
  D, A, BM, G, // 2 theme
  BM, G, D, A, // 3 build
  G, A, BM, D, // 4 climax
  G, A, D, D, // 5 resolve
];

/** Phrase loudness: pad and strings swell toward the climax and settle. */
const LEVEL = [0.62, 0.8, 1.0, 1.28, 0.8] as const;

/** Theme: [step in bar, semitones above D4, length in eighths]. Empty bars are rests. */
export const CREDITS_THEME: readonly (readonly (readonly [number, number, number])[])[] = [
  [], [], [], [],
  [[0, 7, 4], [4, 9, 2], [6, 7, 2]],
  [[0, 11, 4], [4, 9, 2], [6, 7, 2]],
  [[0, 9, 3], [3, 7, 1], [4, 4, 4]],
  [[0, 5, 2], [2, 7, 2], [4, 9, 4]],
  [[0, 9, 4], [4, 11, 2], [6, 12, 2]],
  [[0, 14, 4], [4, 12, 2], [6, 9, 2]],
  [[0, 12, 3], [3, 14, 1], [4, 16, 4]],
  [[0, 14, 4], [4, 12, 2], [6, 11, 2]],
  [[0, 19, 4], [4, 17, 2], [6, 16, 2]],
  [[0, 14, 3], [3, 16, 1], [4, 19, 4]],
  [[0, 21, 4], [4, 19, 2], [6, 16, 2]],
  [[0, 24, 8]],
  [[0, 21, 4], [4, 19, 2], [6, 17, 2]],
  [[0, 16, 4], [4, 14, 2], [6, 11, 2]],
  [[0, 12, 8]],
  [[0, 7, 4]],
];

/** Bell sparkles: [bar, step, semitones above D4]. */
const BELLS: readonly (readonly [number, number, number])[] = [
  [1, 0, 19], [2, 4, 16], [3, 0, 17], [3, 4, 14],
  [11, 6, 23], [12, 0, 26], [13, 4, 28], [14, 0, 26], [15, 0, 31],
  [16, 0, 28], [17, 4, 23], [18, 0, 19], [19, 0, 16], [19, 4, 14],
];

/** Timpani hits: [bar, step, strength]. */
const TIMPANI: readonly (readonly [number, number, number])[] = [
  [7, 0, 0.5],
  [8, 0, 0.7], [9, 0, 0.7], [10, 0, 0.8], [11, 0, 0.8], [11, 6, 0.6], [11, 7, 0.8],
  [12, 0, 1.0], [12, 4, 0.7], [13, 0, 0.9], [13, 4, 0.7], [14, 0, 0.9], [14, 4, 0.7],
  [15, 0, 1.0], [15, 4, 0.6], [15, 5, 0.7], [15, 6, 0.85], [15, 7, 1.0],
  [16, 0, 0.9], [17, 0, 0.7], [18, 0, 0.9],
];

/** Everything that starts on one eighth note of the loop. Pure, so it can be tested. */
export function creditsStep(step: number): CreditsNote[] {
  const total = ((step % CREDITS_STEPS) + CREDITS_STEPS) % CREDITS_STEPS;
  const bar = Math.floor(total / 8);
  const inBar = total % 8;
  const phrase = Math.floor(bar / 4);
  const level = LEVEL[phrase];
  const chord = CREDITS_CHORDS[bar];
  const out: CreditsNote[] = [];
  const barSeconds = 8 * CREDITS_STEP;
  if (inBar === 0) {
    for (const tone of chord.tones) {
      out.push({ voice: 'pad', freq: hz(D3, chord.root + tone), dur: barSeconds + 0.5, gain: 0.1 * level, attack: 1.0 });
    }
    out.push({ voice: 'bass', freq: hz(D3 / 2, chord.root), dur: barSeconds - 0.1, gain: 0.55 * (phrase === 0 ? 0.8 : 1), attack: 0.08 });
    if (phrase >= 2 && phrase <= 3) {
      for (const tone of chord.tones) {
        out.push({ voice: 'strings', freq: hz(D4, chord.root + tone), dur: barSeconds + 0.6, gain: 0.05 * level, attack: 1.3 });
      }
    }
  }
  if (inBar === 4 && phrase >= 2 && phrase <= 3) {
    out.push({ voice: 'bass', freq: hz(D3 / 2, chord.root + chord.tones[2]), dur: 1.6, gain: 0.34, attack: 0.05 });
  }
  for (const [at, semis, len] of CREDITS_THEME[bar]) {
    if (at !== inBar) continue;
    out.push({ voice: 'lead', freq: hz(D4, semis), dur: len * CREDITS_STEP + 0.25, gain: (phrase === 3 ? 0.3 : 0.24) * (phrase === 4 ? 0.8 : 1), attack: 0.07 });
  }
  for (const [b, s, semis] of BELLS) if (b === bar && s === inBar) out.push({ voice: 'bell', freq: hz(D4, semis), dur: 2.6, gain: phrase === 3 ? 0.11 : 0.15, attack: 0.004 });
  for (const [b, s, strength] of TIMPANI) if (b === bar && s === inBar) out.push({ voice: 'timpani', freq: 96, dur: 1.2, gain: 0.85 * strength, attack: 0.004 });
  if (bar === 11 && inBar === 0) out.push({ voice: 'swell', freq: 5000, dur: 3.4, gain: 0.07, attack: 3.2 });
  if (bar === 12 && inBar === 0) out.push({ voice: 'crash', freq: 5500, dur: 3.0, gain: 0.1, attack: 0.01 });
  if (bar === 15 && inBar === 7) out.push({ voice: 'crash', freq: 5500, dur: 2.4, gain: 0.07, attack: 0.01 });
  return out.map((note) => ({ ...note, gain: note.gain * MASTER }));
}
