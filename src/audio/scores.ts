/**
 * The game's composed music. Each world keeps the key, tempo and lead voice of its old
 * four-bar loop (and its arpeggio, in the A2 sections), now as a full theme with sections:
 * A states the melody, B lifts to a second tune, A2 brings A back with a counter-line and
 * harmony, C breaks down and builds back to the top. Boss fights play a riff written for
 * the fight (R), the B tune at boss tempo, and the riff again with harmony (R2).
 * The title theme plays on the menus. Notation: songs.ts.
 */
import type { Section, Song, Texture } from './songs';
import type { WorldId } from './worldThemes';

const HATS = '. x . x . x . x';
const EIGHTHS = 'x x x x x x x x';
const BACKBEAT = '. . x . . . x .';
const QUIET = '. . . . . . . .';

function sections(input: Record<string, Section>): Record<string, Section> {
  return input;
}

/** Section `base` again with extra backing: the A2 and R2 repeats. */
function again(base: Section, extra: Partial<Texture>): Section {
  return { ...base, texture: { ...base.texture, ...extra } };
}

// ---------------------------------------------------------------- Breakout: F minor, urgent
const BREAKOUT_A: Section = {
  chords: 'Fm Fm Db Eb Fm Fm Db C',
  melody:
    'F4 . F4 Ab4 C5 . Ab4 F4 | G4 . Ab4 . G4 F4 Eb4 - | F4 . F4 Ab4 Db5 . C5 Ab4 | Bb4 - G4 - Eb4 - . . | ' +
    'F4 . F4 Ab4 C5 . Eb5 C5 | Db5 - C5 Ab4 Bb4 - G4 - | F4 . Ab4 . Db5 . F5 - | E5 - C5 - G4 - E4 -',
  texture: { bass: 'R . R . R . R 5', kick: 'x . . x x . . .', snare: BACKBEAT, hat: HATS },
};
const BREAKOUT_R: Section = {
  boss: true,
  chords: 'Fm Fm Gb Fm Fm Fm Db C',
  melody:
    'F4 F4 Ab4 F4 C5 F4 B4 C5 | F4 F4 Ab4 F4 Db5 C5 Ab4 G4 | Gb4 Gb4 Bb4 Gb4 Db5 Gb4 C5 Db5 | C5 - Ab4 - F4 - E4 - | ' +
    'F5 . Eb5 . C5 . Ab4 . | G4 Ab4 B4 C5 Eb5 - C5 - | Db5 - C5 - Ab4 - F4 - | E4 - G4 - C5 - E5 -',
  texture: { bass: 'R . R . R . R 5', kick: 'x . x . x . x .', snare: BACKBEAT, hat: EIGHTHS },
};
const BREAKOUT: Song = {
  id: 'breakout', trim: 0.575, bossTrim: 0.785, step: 0.19, lead: 'square', bossLead: 'sawtooth', bass: 'triangle', arp: 'triangle', pad: 'triangle', level: 0.3,
  sections: sections({
    A: BREAKOUT_A,
    B: {
      chords: 'Db Eb Fm Fm Db Eb C C',
      melody:
        'Ab4 - - Bb4 C5 - Db5 - | Eb5 - - Db5 C5 - Bb4 - | C5 - - Ab4 F4 - - - | . . F4 G4 Ab4 - Bb4 - | ' +
        'C5 - - Db5 F5 - Eb5 Db5 | Eb5 - - - Bb4 - G4 - | C5 - E5 - G5 - E5 - | G5 - - - E5 - C5 -',
      texture: { bass: 'R - - R 5 - R -', kick: 'x . . . x . . .', snare: BACKBEAT, hat: EIGHTHS, pad: 0.045, arp: '. . 0 . . . 2 .', harmony: true, fill: true },
    },
    A2: again(BREAKOUT_A, { hat: EIGHTHS, arp: '0 1 2 1 0 1 2 3', harmony: true }),
    C: {
      chords: 'Bbm Bbm Fm Fm Db Eb C C',
      melody:
        'Db5 - - - C5 - - - | Bb4 - - - F4 - - - | Ab4 - - - G4 - - - | F4 - - - - - - - | ' +
        'F4 . Ab4 . Db5 . F5 . | G5 . Eb5 . Bb4 . G4 . | E5 - - - G5 - - - | C6 - Bb5 - G5 - E5 -',
      texture: { bass: 'R - - - - - - - | R - - - 5 - - -', kick: 'x . . . . . . . | x . . . x . . .', snare: QUIET, hat: '. . . . x . . .', pad: 0.05, arp: '0 . 1 . 2 . 1 .', fill: true },
    },
    R: BREAKOUT_R,
    R2: again(BREAKOUT_R, { harmony: true, arp: '0 1 2 3 2 1 0 1' }),
  }),
  order: ['A', 'B', 'A2', 'C'],
  boss: ['R', 'B', 'R2'],
};

// ---------------------------------------------------------------- Cinder Reach: D minor, a forge
const CINDER_A: Section = {
  chords: 'Dm Bb C Dm Dm Bb Gm A',
  melody:
    'D4 - A4 - . D5 C5 A4 | Bb4 - F4 - . Bb4 A4 F4 | C5 - G4 - E4 - G4 - | A4 - - - F4 E4 D4 - | ' +
    'D4 - A4 - . D5 E5 F5 | F5 - D5 - Bb4 - C5 D5 | D5 - Bb4 - G4 - Bb4 D5 | C#5 - - - E5 - A4 -',
  texture: { bass: 'R . . R R . . 5', kick: 'x . . x x . . .', snare: BACKBEAT, hat: '. . x . . . x .' },
};
const CINDER_R: Section = {
  boss: true,
  chords: 'Dm Dm Eb Eb Dm Bb Gm A',
  melody:
    'D4 . . D4 . . F4 E4 | D4 . . D4 . . A4 G#4 | Eb4 . . Eb4 . . G4 F4 | Eb4 . . Eb4 . . Bb4 A4 | ' +
    'D5 . . C5 . . A4 F4 | F4 . . E4 . . D4 F4 | G4 . . Bb4 . . D5 C5 | C#5 - - E5 - - A5 -',
  texture: { bass: 'R . . R . . R 5', kick: 'x . . x . . x .', snare: BACKBEAT, hat: EIGHTHS },
};
const CINDER: Song = {
  id: 'cinder', trim: 0.832, bossTrim: 0.944, step: 0.2, lead: 'sawtooth', bossLead: 'sawtooth', bass: 'triangle', arp: 'triangle', pad: 'triangle', level: 0.27,
  sections: sections({
    A: CINDER_A,
    B: {
      chords: 'F C Dm Bb F C Bb A',
      melody:
        'A4 - - C5 F5 - E5 - | E5 - - D5 C5 - G4 - | A4 - - F5 D5 - A4 - | Bb4 - - - F4 - - - | ' +
        'A4 - C5 - F5 - A5 - | G5 - - E5 C5 - D5 E5 | F5 - D5 - Bb4 - D5 - | C#5 - E5 - A5 - - -',
      texture: { bass: 'R - - R 5 - 8 -', kick: 'x . . x x . . .', snare: BACKBEAT, hat: EIGHTHS, pad: 0.045, harmony: true, fill: true },
    },
    A2: again(CINDER_A, { hat: HATS, arp: '0 2 1 2 0 2 3 2', harmony: true }),
    C: {
      chords: 'Gm Gm Dm Dm Bb Bb A A',
      melody:
        'G4 . . G4 . . Bb4 . | A4 . . G4 . . D4 . | F4 . . F4 . . A4 . | G4 . . F4 . . D4 . | ' +
        'D5 . F5 . D5 . Bb4 . | C5 . D5 . F5 . D5 . | E5 - - - C#5 - - - | A4 - - - E4 - - -',
      texture: { bass: 'R . . R . . R . | R . . R . . 5 .', kick: 'x . . x . . x .', snare: QUIET, hat: '. . X . . . X .', pad: 0.04, arp: '. 0 . 1 . 2 . 1', fill: true },
    },
    R: CINDER_R,
    R2: again(CINDER_R, { harmony: true, arp: '0 2 1 2 0 2 3 2' }),
  }),
  order: ['A', 'B', 'A2', 'C'],
  boss: ['R', 'B', 'R2'],
};

// ---------------------------------------------------------------- Rosefall: E major, light
const ROSE_A: Section = {
  chords: 'E C#m A B E G#m A B',
  melody:
    'B4 - G#4 - E4 - G#4 B4 | C#5 - - B4 G#4 - E4 - | A4 - C#5 - E5 - C#5 A4 | B4 - - - D#5 - F#5 - | ' +
    'G#5 - E5 - B4 - E5 G#5 | F#5 - D#5 - B4 - G#4 - | A4 - B4 - C#5 - E5 - | D#5 - - - B4 - - -',
  texture: { bass: 'R - - - 5 - - -', kick: 'x . . . x . . .', snare: '. . . . . . x .', hat: HATS, pad: 0.04 },
};
const ROSE_R: Section = {
  boss: true,
  chords: 'Em C Am B Em C Am B',
  melody:
    'E5 . B4 . G4 . B4 E5 | G5 . E5 . C5 . E5 G5 | A5 - G5 - E5 - C5 - | D#5 - F#5 - B5 - A5 - | ' +
    'G5 E5 B4 E5 G5 E5 B4 E5 | G5 E5 C5 E5 G5 E5 C5 E5 | A5 - E5 - C5 - A4 - | B4 - D#5 - F#5 - B5 -',
  texture: { bass: 'R . R . R . R .', kick: 'x . x . x . x .', snare: BACKBEAT, hat: EIGHTHS },
};
const ROSE: Song = {
  id: 'rose', trim: 0.525, bossTrim: 0.479, step: 0.18, lead: 'sine', bossLead: 'square', bass: 'triangle', arp: 'triangle', pad: 'sine', level: 0.38,
  sections: sections({
    A: ROSE_A,
    B: {
      chords: 'A B G#m C#m A B E E',
      melody:
        'E5 - - - C#5 - E5 - | F#5 - - - D#5 - B4 - | G#5 - - F#5 E5 - D#5 - | C#5 - - - - - B4 - | ' +
        'A4 - C#5 - E5 - A5 - | G#5 - F#5 - E5 - D#5 - | E5 - - - B4 - G#4 - | E4 - - - . . . .',
      texture: { bass: 'R - - R 5 - - -', kick: 'x . . . x . . .', snare: BACKBEAT, hat: EIGHTHS, pad: 0.045, harmony: true, fill: true },
    },
    A2: again(ROSE_A, { arp: '0 1 2 3 2 1 2 .', harmony: true }),
    C: {
      chords: 'F#m B E C#m F#m B A B',
      melody:
        'A4 - - - - - F#4 - | B4 - - - - - D#5 - | E5 - - - D#5 - B4 - | C#5 - - - - - - - | ' +
        'F#5 - E5 - C#5 - A4 - | B4 - C#5 - D#5 - F#5 - | E5 - - - C#5 - A4 - | B4 - - - - - - -',
      texture: { bass: 'R - - - - - - -', arp: '0 1 2 3 4 3 2 1', pad: 0.05 },
    },
    R: ROSE_R,
    R2: again(ROSE_R, { harmony: true, arp: '0 1 2 3 2 1 2 1' }),
  }),
  order: ['A', 'B', 'A2', 'C'],
  boss: ['R', 'B', 'R2'],
};

// ---------------------------------------------------------------- Tidehollow: A minor, slow and deep
const TIDE_A: Section = {
  chords: 'Amadd9 Fadd9 Dmadd9 E Amadd9 F Dmadd9 E',
  melody:
    'E5 - - - - - D5 C5 | C5 - - - A4 - - - | F5 - - - E5 - D5 - | B4 - - - - - - - | ' +
    'A4 - C5 - E5 - G5 - | F5 - - - E5 - C5 - | D5 - - - F5 - E5 D5 | G#4 - - - B4 - - -',
  texture: { bass: 'R - - - - 5 - -', arp: '0 2 4 2 1 3 . 2', pad: 0.035 },
};
const TIDE_R: Section = {
  boss: true,
  chords: 'Am Am Bb Am Am F E E',
  melody:
    'A4 - - C5 B4 - - A4 | E4 - - - F4 - E4 - | F4 - - D5 C5 - - Bb4 | A4 - - - E4 - - - | ' +
    'A4 - C5 - E5 - A5 - | G5 - F5 - E5 - C5 - | B4 - - - G#4 - - - | E4 - F4 - G#4 - B4 -',
  texture: { bass: 'R - - R - - R -', kick: 'x . . x . . x .', snare: '. . . . x . . .', hat: HATS, arp: '0 2 4 2 0 2 4 2' },
};
const TIDE: Song = {
  id: 'tide', trim: 0.617, bossTrim: 0.684, step: 0.26, lead: 'triangle', bossLead: 'sawtooth', bass: 'sine', arp: 'sine', pad: 'sine', level: 0.36,
  sections: sections({
    A: TIDE_A,
    B: {
      chords: 'F G Em Am F G E E',
      melody:
        'A5 - - - G5 - F5 - | G5 - - - D5 - - - | E5 - - - G5 - B5 - | A5 - - - - - - - | ' +
        'C5 - - - A4 - C5 - | D5 - - - B4 - D5 - | E5 - - - G#5 - - - | B5 - - - - - - -',
      texture: { bass: 'R - - - 5 - - -', kick: 'x . . . . . . .', hat: '. . x . . . x .', pad: 0.04, harmony: true },
    },
    A2: again(TIDE_A, { harmony: true, kick: 'x . . . . . . .', hat: '. . x . . . x .' }),
    C: {
      chords: 'Am Am F F Dm Dm E E',
      melody:
        '. . . . . . . . | E4 - - - - - - - | . . . . . . . . | F4 - - - E4 - - - | ' +
        '. . . . . . . . | D4 - - - F4 - - - | E4 - - - - - - - | G#4 - - - B4 - - -',
      texture: { bass: 'R - - - - - - -', arp: '0 2 4 2 1 3 . 2', pad: 0.045 },
    },
    R: TIDE_R,
    R2: again(TIDE_R, { harmony: true }),
  }),
  order: ['A', 'B', 'A2', 'C'],
  boss: ['R', 'B', 'R2'],
};

// ---------------------------------------------------------------- Hollow Drift: E minor, dusty and syncopated
const DRIFT_A: Section = {
  chords: 'Em Am Em B Em Am C B',
  melody:
    'E4 . . G4 . . B4 . | A4 . . C5 . . E5 D5 | B4 . . G4 . . E4 . | F#4 . . A4 . . B4 - | ' +
    'E5 . . D5 . . B4 . | C5 . . B4 . . A4 . | G4 . . E4 . . C5 B4 | B4 - - - . . D#5 -',
  texture: { bass: 'R . . R . . 5 .', kick: 'x . . x . . x .', snare: BACKBEAT, hat: '. x x . . x . x' },
};
const DRIFT_R: Section = {
  boss: true,
  chords: 'Em Em F Em Em Am B B',
  melody:
    'E4 . . E4 . . G4 F4 | E4 . . E4 . . B4 A4 | F4 . . F4 . . A4 G4 | E4 - - - B4 - - - | ' +
    'E5 . . D5 . . B4 G4 | A4 . . C5 . . E5 C5 | D#5 - - - F#5 - - - | B4 - A4 - G4 - F#4 -',
  texture: { bass: 'R . . R . . R 5', kick: 'x . . x . . x .', snare: BACKBEAT, hat: EIGHTHS },
};
const DRIFT: Song = {
  id: 'drift', trim: 0.668, bossTrim: 0.861, step: 0.22, lead: 'square', bossLead: 'sawtooth', bass: 'triangle', arp: 'triangle', pad: 'triangle', level: 0.27,
  sections: sections({
    A: DRIFT_A,
    B: {
      chords: 'C D G Em C D B B',
      melody:
        'E5 - - - G5 - E5 - | F#5 - - - D5 - A4 - | B4 - D5 - G5 - - - | E5 - - - B4 - - - | ' +
        'C5 - E5 - G5 - E5 - | D5 - F#5 - A5 - F#5 - | D#5 - - - F#5 - - - | B5 - - - - - - -',
      texture: { bass: 'R - - R - - 5 -', kick: 'x . . x . . x .', snare: BACKBEAT, hat: EIGHTHS, pad: 0.04, harmony: true, fill: true },
    },
    A2: again(DRIFT_A, { arp: '0 . 2 0 1 . 2 3', harmony: true }),
    C: {
      chords: 'Am Am Em Em C C B B',
      melody:
        'A4 . . A4 . . C5 . | . . . . . . . . | G4 . . G4 . . B4 . | . . . . . . . . | ' +
        'E5 . . E5 . . G5 . | F#5 . . E5 . . C5 . | B4 - - - A4 - - - | F#4 - - - B4 - - -',
      texture: { bass: 'R . . R . . R .', kick: 'x . . x . . . .', snare: QUIET, hat: 'x . . . x . . .', arp: '0 . . 2 . . 1 .', fill: true },
    },
    R: DRIFT_R,
    R2: again(DRIFT_R, { harmony: true, arp: '0 . 2 0 1 . 2 3' }),
  }),
  order: ['A', 'B', 'A2', 'C'],
  boss: ['R', 'B', 'R2'],
};

// ---------------------------------------------------------------- The Shatter Belt: G minor with a flat second
const SHATTER_A: Section = {
  chords: 'Gm Ab Gm F Gm Ab Eb D',
  melody:
    'G4 - Bb4 - D5 - C5 Bb4 | C5 - Ab4 - Eb4 - - - | G4 - Bb4 - D5 - G5 - | F5 - Eb5 - D5 - C5 - | ' +
    'D5 - - Bb4 G4 - - Bb4 | Ab4 - C5 - Eb5 - D5 C5 | Bb4 - G4 - Eb4 - G4 - | F#4 - A4 - D5 - - -',
  texture: { bass: 'R . R . R . R .', kick: 'x . . . x . . .', snare: BACKBEAT, hat: EIGHTHS },
};
const SHATTER_R: Section = {
  boss: true,
  chords: 'Gm Gm Ab Ab Gm Gm F D',
  melody:
    'G4 G4 D5 G4 Db5 G4 C5 Bb4 | G4 G4 D5 G4 Eb5 D5 C5 Bb4 | Ab4 Ab4 Eb5 Ab4 D5 Ab4 C5 Ab4 | Ab4 - C5 - Eb5 - Ab5 - | ' +
    'G5 . F5 . D5 . Bb4 . | A4 Bb4 C5 D5 F5 - D5 - | F5 - Eb5 - C5 - A4 - | F#4 - A4 - D5 - F#5 -',
  texture: { bass: 'R R . R R . R .', kick: 'x . x . x . x .', snare: BACKBEAT, hat: EIGHTHS },
};
const SHATTER: Song = {
  id: 'shatter', trim: 0.871, bossTrim: 0.813, step: 0.2, lead: 'sawtooth', bossLead: 'sawtooth', bass: 'triangle', arp: 'square', pad: 'triangle', level: 0.25,
  sections: sections({
    A: SHATTER_A,
    B: {
      chords: 'Eb F Gm Gm Eb F D D',
      melody:
        'G5 - - - F5 - Eb5 - | F5 - - - C5 - A4 - | Bb4 - - D5 G5 - - - | F5 - - - D5 - - - | ' +
        'Eb5 - G5 - Bb5 - G5 - | A5 - - - F5 - C5 - | D5 - F#5 - A5 - F#5 - | D5 - - - A4 - F#4 -',
      texture: { bass: 'R - R - R - 5 -', kick: 'x . . x x . . .', snare: BACKBEAT, hat: EIGHTHS, pad: 0.04, harmony: true, fill: true },
    },
    A2: again(SHATTER_A, { arp: '0 1 2 1 3 1 2 1', harmony: true }),
    C: {
      chords: 'Gm Ab Gm Ab Eb F D D',
      melody:
        'G4 . . . Ab4 . . . | C5 . . . Ab4 . G4 . | D5 . . . Db5 . . . | C5 . . . Eb5 . . . | ' +
        'Bb4 . G4 . Eb5 . . . | F5 . C5 . A4 . . . | F#4 - - - A4 - - - | D5 - - - - - - -',
      texture: { bass: 'R . . . . . . . | R . . . R . . .', kick: 'x . . . . . . .', snare: QUIET, hat: '. . x . . . x .', arp: '0 . . 1 . . 2 .', pad: 0.04, fill: true },
    },
    R: SHATTER_R,
    R2: again(SHATTER_R, { harmony: true, arp: '0 1 2 1 3 1 2 1' }),
  }),
  order: ['A', 'B', 'A2', 'C'],
  boss: ['R', 'B', 'R2'],
};

// ---------------------------------------------------------------- Rime Expanse: B minor, sparse bells
const RIME_A: Section = {
  chords: 'Bm G D A Bm G Em F#',
  melody:
    'F#5 - - - D5 - B4 - | D5 - - - - - B4 - | A5 - - - F#5 - D5 - | E5 - - - - - - - | ' +
    'B5 - - - A5 - F#5 - | G5 - - - D5 - B4 - | E5 - G5 - B5 - G5 - | A#5 - - - F#5 - - -',
  texture: { bass: 'R - - - - - - -', hat: '. . . x . . . x', pad: 0.035 },
};
const RIME_R: Section = {
  boss: true,
  chords: 'Bm Bm C Bm Bm G F# F#',
  melody:
    'B4 D5 F#5 D5 B4 D5 F#5 G5 | F#5 D5 B4 D5 F#5 D5 A#4 B4 | C5 E5 G5 E5 C5 E5 G5 A5 | F#5 - - - D5 - - - | ' +
    'B5 . A5 . F#5 . D5 . | G5 . F#5 . D5 . B4 . | A#4 - C#5 - F#5 - - - | E5 - C#5 - A#4 - F#4 -',
  texture: { bass: 'R . . R . . R .', kick: 'x . . x . . x .', snare: '. . . . x . . .', hat: HATS },
};
const RIME: Song = {
  id: 'rime', trim: 0.575, bossTrim: 0.519, step: 0.28, lead: 'sine', bossLead: 'square', bass: 'sine', arp: 'sine', pad: 'sine', level: 0.34,
  sections: sections({
    A: RIME_A,
    B: {
      chords: 'G A F#m Bm G A F# F#',
      melody:
        'B5 - - - A5 - G5 - | A5 - - - E5 - C#5 - | F#5 - - - A5 - C#6 - | B5 - - - - - - - | ' +
        'D6 - - - B5 - G5 - | C#6 - - - A5 - E5 - | F#5 - - - A#5 - C#6 - | C#6 - - - A#5 - - -',
      texture: { bass: 'R - - - 5 - - -', kick: 'x . . . . . . .', hat: '. . x . . . x .', pad: 0.04, harmony: true },
    },
    A2: again(RIME_A, { arp: '3 . 2 . 1 . 2 0', harmony: true }),
    C: {
      chords: 'Em Em Bm Bm G G F# F#',
      melody:
        '. . . . G5 - - - | . . . . E5 - - - | . . . . F#5 - - - | . . . . D5 - - - | ' +
        '. . . . B5 - - - | . . . . G5 - - - | . . . . A#5 - - - | . . . . F#5 - - -',
      texture: { bass: 'R - - - - - - -', arp: '0 1 2 3 2 1 0 .', pad: 0.05 },
    },
    R: RIME_R,
    R2: again(RIME_R, { harmony: true, arp: '3 . 2 . 1 . 2 0' }),
  }),
  order: ['A', 'B', 'A2', 'C'],
  boss: ['R', 'B', 'R2'],
};

// ---------------------------------------------------------------- Umbral Deep: C sharp phrygian, heavy
const UMBRA_A: Section = {
  chords: 'C#m D C#m Bm C#m D Bm G#',
  melody:
    'C#4 - - - E4 - D4 C#4 | D4 - - - F#4 - A4 - | G#4 - - - E4 - - - | F#4 - - - D4 - B3 - | ' +
    'C#5 - - - B4 - G#4 - | A4 - - - F#4 - D4 - | B4 - - - D5 - F#5 - | G#4 - - - C5 - D#5 -',
  texture: { bass: 'R R . . R R . .', kick: 'x . . . x . . .', hat: '. . x . . . x .' },
};
const UMBRA_R: Section = {
  boss: true,
  chords: 'C#m C#m D D C#m C#m Bm G#',
  melody:
    'C#4 C#4 E4 C#4 G#4 C#4 D4 C#4 | C#4 C#4 E4 C#4 A4 G#4 E4 D4 | D4 D4 F#4 D4 A4 D4 C#4 D4 | D4 - F#4 - A4 - D5 - | ' +
    'C#5 . B4 . G#4 . E4 . | D4 E4 G#4 A4 C#5 - A4 - | B4 - A4 - F#4 - D4 - | G#4 - C5 - D#5 - G#5 -',
  texture: { bass: 'R . R . R . R .', kick: 'x . x . x . x .', snare: BACKBEAT, hat: EIGHTHS },
};
const UMBRA: Song = {
  id: 'umbra', trim: 0.832, bossTrim: 0.841, step: 0.24, lead: 'sawtooth', bossLead: 'sawtooth', bass: 'sawtooth', arp: 'square', pad: 'sawtooth', level: 0.28,
  sections: sections({
    A: UMBRA_A,
    B: {
      chords: 'A B C#m C#m A B G# G#',
      melody:
        'E5 - - - C#5 - A4 - | F#5 - - - D#5 - B4 - | G#5 - - - E5 - C#5 - | C#5 - - - - - - - | ' +
        'A4 - C#5 - E5 - A5 - | B5 - - - F#5 - D#5 - | C5 - D#5 - G#5 - - - | G#4 - - - - - - -',
      texture: { bass: 'R - - R R - - -', kick: 'x . . . x . . .', snare: '. . . . x . . .', hat: 'x . x . x . x .', pad: 0.03, harmony: true, fill: true },
    },
    A2: again(UMBRA_A, { snare: '. . . . x . . .', arp: '0 . 0 1 . 2 1 .', harmony: true }),
    C: {
      chords: 'C#m C#m D D C#m C#m Bm G#',
      melody:
        '. . . . . . . . | C#5 - - - D5 - - - | . . . . . . . . | F#5 - - - E5 - D5 - | ' +
        '. . . . . . . . | C#5 - - - - - - - | D5 - - - B4 - - - | G#4 - - - C5 - - -',
      texture: { bass: 'R - - - - - - -', kick: 'x . . . . . . . | x . . x . . . .', pad: 0.035, arp: '. . 0 . . . 1 .' },
    },
    R: UMBRA_R,
    R2: again(UMBRA_R, { harmony: true, arp: '0 . 0 1 . 2 1 .' }),
  }),
  order: ['A', 'B', 'A2', 'C'],
  boss: ['R', 'B', 'R2'],
};

// ---------------------------------------------------------------- The Prism Engine: G minor, everything at once
const FINALE_A: Section = {
  chords: 'Gm Eb Cm D Gm Eb F D',
  melody:
    'G4 - D5 - G5 - F5 D5 | Eb5 - Bb4 - G4 - Bb4 - | C5 - Eb5 - G5 - F5 Eb5 | D5 - - - A4 - F#4 - | ' +
    'G4 - Bb4 - D5 - G5 - | G5 - F5 - Eb5 - Bb4 - | C5 - D5 - F5 - A5 - | F#5 - - - D5 - - -',
  texture: { bass: 'R . R . R . R .', kick: 'x . x . x . x .', snare: BACKBEAT, hat: HATS },
};
const FINALE_R: Section = {
  boss: true,
  chords: 'Gm Gm Ab Gm Gm Eb D D',
  melody:
    'G4 G4 Bb4 G4 D5 G4 C#5 D5 | G4 G4 Bb4 G4 Eb5 D5 Bb4 A4 | Ab4 Ab4 C5 Ab4 Eb5 Ab4 D5 Eb5 | D5 - Bb4 - G4 - F#4 - | ' +
    'G5 . F5 . D5 . Bb4 . | G5 F5 Eb5 D5 Eb5 - Bb4 - | A4 - D5 - F#5 - A5 - | D6 - - - A5 - F#5 -',
  texture: { bass: 'R . R . R . R .', kick: 'x . x . x . x .', snare: BACKBEAT, hat: EIGHTHS },
};
/** The bridge quotes the six worlds in turn: forge, bloom, tide, drift, frost and the deep. */
const FINALE_C: Section = {
  chords: 'Gm Gm Eb Eb Cm Cm D D',
  melody:
    'G4 - D5 - . G5 F5 D5 | D5 - Bb4 - G4 - Bb4 D5 | G5 - - - - - F5 Eb5 | Eb5 . . G5 . . Bb5 . | ' +
    'C6 - - - G5 - Eb5 - | C4 - - - Eb4 - D4 C4 | D5 . D5 F#5 A5 . F#5 D5 | D5 - - - - - - -',
  texture: { bass: 'R . . R . . R .', kick: 'x . . x . . x .', snare: '. . . . x . . .', hat: HATS, arp: '0 . 2 . 1 . 3 .', pad: 0.035, fill: true },
};
const FINALE: Song = {
  id: 'finale', trim: 0.776, bossTrim: 0.813, step: 0.17, lead: 'sawtooth', bossLead: 'sawtooth', bass: 'sawtooth', arp: 'square', pad: 'triangle', level: 0.27,
  sections: sections({
    A: FINALE_A,
    B: {
      chords: 'Bb F Gm Eb Bb F Cm D',
      melody:
        'D5 - - - F5 - Bb5 - | A5 - - - F5 - C5 - | D5 - - - G5 - Bb5 - | G5 - - - Eb5 - - - | ' +
        'F5 - - - D5 - Bb4 - | C5 - - - F5 - A5 - | G5 - - - Eb5 - C5 - | D5 - F#5 - A5 - D6 -',
      texture: { bass: 'R - R - R - 5 -', kick: 'x . x . x . x .', snare: BACKBEAT, hat: EIGHTHS, pad: 0.04, harmony: true, fill: true },
    },
    A2: again(FINALE_A, { hat: EIGHTHS, arp: '0 1 2 3 2 1 0 1', harmony: true }),
    C: FINALE_C,
    R: FINALE_R,
    R2: again(FINALE_R, { harmony: true, arp: '0 1 2 3 2 1 0 1' }),
    CB: { ...FINALE_C, boss: true },
  }),
  order: ['A', 'B', 'A2', 'C'],
  // The last fight is the longest, so its music is too.
  boss: ['R', 'B', 'R2', 'CB'],
};

export const WORLD_SCORES: Readonly<Record<WorldId, Song>> = {
  breakout: BREAKOUT,
  cinder: CINDER,
  rose: ROSE,
  tide: TIDE,
  drift: DRIFT,
  shatter: SHATTER,
  rime: RIME,
  umbra: UMBRA,
  finale: FINALE,
};

// ---------------------------------------------------------------- Title theme: D minor, the menus
const TITLE_B: Section = {
  chords: 'F C Dm Bb F C Bb A',
  melody:
    'A4 - C5 - F5 - - E5 | E5 - - D5 C5 - G4 - | A4 - D5 - F5 - - E5 | D5 - - - - - . . | ' +
    'C5 - F5 - A5 - - G5 | G5 - - F5 E5 - C5 - | D5 - F5 - Bb5 - A5 G5 | A5 - - - C#5 - E5 -',
  texture: { bass: 'R - - R 5 - R -', kick: 'x . . . x . . .', snare: BACKBEAT, hat: HATS, pad: 0.035, arp: '0 . 1 . 2 . 1 .', harmony: true, fill: true },
};

/** The menus' theme: the quiet opening, the main tune, a darker bridge, then the tune in full. */
export const TITLE_SCORE: Song = {
  id: 'title', trim: 0.653, step: 0.24, lead: 'square', bossLead: 'square', bass: 'triangle', arp: 'triangle', pad: 'triangle', level: 0.27,
  sections: sections({
    A: {
      chords: 'Dm Bb F C Dm Bb Gm A',
      melody:
        'D5 - - - A4 - - - | F5 - - - D5 - - - | C5 - - - A4 - F4 - | G4 - - - - - - - | ' +
        'D5 - - - F5 - A5 - | G5 - F5 - D5 - Bb4 - | G4 - Bb4 - D5 - G5 - | E5 - - - C#5 - - -',
      lead: 0.85,
      texture: { bass: 'R - - - - - - -', hat: '. . . . x . . .', arp: '0 1 2 3 2 1 2 1', pad: 0.04 },
    },
    B: TITLE_B,
    C: {
      chords: 'Gm Eb Bb F Gm Eb A A',
      melody:
        'Bb4 - - - G4 - - - | G4 - - - Eb5 - - - | D5 - - - F5 - - - | C5 - - - A4 - - - | ' +
        'G5 - - - Bb5 - - - | G5 - - - Eb5 - - - | E5 - - - C#5 - - - | A4 - C#5 - E5 - A5 -',
      texture: { bass: 'R - - - 5 - - -', kick: 'x . . . . . . .', snare: QUIET, hat: '. . x . . . x .', arp: '0 1 2 1 0 1 2 3', pad: 0.045, fill: true },
    },
    B2: again(TITLE_B, { hat: EIGHTHS, arp: '0 1 2 3 2 1 2 1' }),
  }),
  order: ['A', 'B', 'C', 'B2'],
  boss: ['B2'],
};
