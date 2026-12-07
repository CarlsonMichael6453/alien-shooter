/**
 * Composed music: every world's theme and boss music (scores.ts) and the title theme.
 * A song is written as note names in sections (A, B, a bridge...) and compiled here to
 * eighth-note steps. arcade.ts schedules the steps live on the web; the render script
 * captures them for the native builds. Nothing here is a recording.
 */
import type { MusicVoice } from './shipThemes';

/** The title theme's place name, played on the menus. */
export const TITLE_ID = 'title' as const;

/** Drums, bass and backing for a section. A pattern is one bar of eighth notes; '|' separates bars that take turns. */
export interface Texture {
  /** 'R' the chord root, '3' its second tone, '5' a fifth up, '8' an octave up, '-' hold, '.' rest. */
  bass: string;
  /** 'x' a hit, 'X' an accent, '.' nothing. */
  kick?: string;
  snare?: string;
  /** 'x' a closed hat, 'X' an open one. */
  hat?: string;
  /** Chord tone per eighth (0 the root, 1 and 2 the next tones, 3 the root an octave up...), '-' hold, '.' rest. */
  arp?: string;
  /** Gain of each held pad tone; 0 or absent for none. */
  pad?: number;
  /** A softer second voice on the chord tone a third to a sixth under the melody. */
  harmony?: boolean;
  /** A snare run across the last bar of the section. */
  fill?: boolean;
}

export interface Section {
  /** One chord a bar: C, Cm, Cdim, Csus, C5, Cadd9, Cmadd9, C7, Cm7, Cmaj7, with # or b on the root. */
  chords: string;
  /** Eight tokens a bar: a note name (A4, C#5, Bb3), '-' to hold the last note, '.' to rest. '|' marks bars. */
  melody: string;
  texture: Texture;
  /** Lead loudness against the song's level. Default 1. */
  lead?: number;
  /** Written for the boss fight: keeps its own drums and bass at boss tempo. */
  boss?: boolean;
}

export interface Song {
  id: string;
  /** Seconds per eighth note. */
  step: number;
  lead: MusicVoice;
  /** Lead voice in boss fights. */
  bossLead: MusicVoice;
  bass: MusicVoice;
  /** Voice of the arpeggio counter-line. */
  arp: MusicVoice;
  pad: MusicVoice;
  /** Lead loudness before the music volume. */
  level: number;
  /** Loudness trims, set by measuring each song so every world sits at the same level. */
  trim?: number;
  bossTrim?: number;
  sections: Readonly<Record<string, Section>>;
  /** Section names in order. The list loops. */
  order: readonly string[];
  /** The boss fight's sections, played faster. */
  boss: readonly string[];
}

export interface SongNote {
  freq: number;
  /** Seconds. */
  dur: number;
  gain: number;
  voice: MusicVoice;
}

/** Everything that starts on one eighth note. Drum values are levels; 0 is silent. */
export interface SongStep {
  lead: SongNote | null;
  harmony: SongNote | null;
  arp: SongNote | null;
  bass: SongNote | null;
  pad: readonly SongNote[];
  kick: number;
  snare: number;
  hat: number;
  /** The hat rings open ('X' in the pattern). */
  openHat: boolean;
  /** A long open cymbal at the top of a section. */
  crash: number;
}

/** Boss fights run at this fraction of the song's step, a little faster. */
export const BOSS_TEMPO = 0.82;
const BOSS_KICK = 'x . x . x . x .';
const BOSS_SNARE = '. . x . . . x .';
const BOSS_HAT = '. x . x . x . x';
const BOSS_BASS = 'R . R . R . 5 .';
const FILL = '. . x . x x X X';
/** Bass gain, as the old four-bar themes had it. */
const BASS_GAIN = 0.34;

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI number of a note name such as A4, C#5 or Bb3. */
export function noteMidi(token: string): number {
  const match = /^([A-G])(#|b)?(-?\d)$/.exec(token);
  if (!match) throw new Error(`Not a note: ${token}`);
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  return 12 * (Number(match[3]) + 1) + LETTER[match[1]] + accidental;
}

export function midiHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

const QUALITY: Record<string, readonly number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  sus: [0, 5, 7],
  '5': [0, 7],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
};

export interface Chord {
  /** Pitch class of the root, 0 = C. */
  root: number;
  /** Semitones above the root. */
  tones: readonly number[];
}

export function parseChord(symbol: string): Chord {
  const match = /^([A-G])(#|b)?(m7|maj7|madd9|add9|dim|sus|m|5|7)?$/.exec(symbol);
  if (!match) throw new Error(`Not a chord: ${symbol}`);
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  return { root: (LETTER[match[1]] + accidental + 12) % 12, tones: QUALITY[match[3] ?? ''] };
}

/** The MIDI note of pitch class `pc` whose frequency falls in [lo, 2 * lo). */
function placed(pc: number, lo: number): number {
  let midi = 12 + pc;
  while (midiHz(midi) < lo) midi += 12;
  return midi;
}

/** Tokens of a bar-structured line, checked for eight a bar. */
export function barTokens(text: string, where: string): string[][] {
  return text.split('|').map((bar, index) => {
    const tokens = bar.trim().split(/\s+/).filter(Boolean);
    if (tokens.length !== 8) throw new Error(`${where}: bar ${index + 1} has ${tokens.length} steps, not 8`);
    return tokens;
  });
}

/** Steps a note lasts: itself plus the holds after it, within `tokens`. */
function held(tokens: readonly string[], at: number): number {
  let length = 1;
  while (at + length < tokens.length && tokens[at + length] === '-') length += 1;
  return length;
}

function level(token: string, accent: number): number {
  if (token === 'x') return 1;
  if (token === 'X') return accent;
  return 0;
}

export interface CompiledSong {
  steps: readonly SongStep[];
  /** Seconds per eighth note. */
  stepSeconds: number;
  /** Seconds in one pass through the arrangement. */
  seconds: number;
}

/** Turns a song's arrangement into its steps. Throws on a malformed score, so tests catch typos. */
export function compileSong(song: Song, boss: boolean): CompiledSong {
  const stepSeconds = song.step * (boss ? BOSS_TEMPO : 1);
  const steps: SongStep[] = [];
  const order = boss ? song.boss : song.order;
  if (order.length === 0) throw new Error(`${song.id}: empty arrangement`);
  order.forEach((name, sectionIndex) => {
    const section = song.sections[name];
    if (!section) throw new Error(`${song.id}: no section ${name}`);
    const where = `${song.id}.${name}`;
    const chords = section.chords.trim().split(/\s+/).map(parseChord);
    const melodyBars = barTokens(section.melody, `${where} melody`);
    if (melodyBars.length !== chords.length) throw new Error(`${where}: ${melodyBars.length} melody bars, ${chords.length} chords`);
    const melody = melodyBars.flat();
    const own = !boss || section.boss === true;
    const texture = section.texture;
    const bassBars = barTokens(own ? texture.bass : BOSS_BASS, `${where} bass`);
    const bass = bassBars.length > 0 ? bassBars : [];
    const pattern = (text: string | undefined, bossText: string) => {
      const source = own ? text : bossText;
      return source ? barTokens(source, where) : null;
    };
    const kick = pattern(texture.kick, BOSS_KICK);
    const snare = pattern(texture.snare, BOSS_SNARE);
    const hat = pattern(texture.hat, BOSS_HAT);
    const arp = texture.arp ? barTokens(texture.arp, `${where} arp`) : null;
    const pad = own ? texture.pad ?? 0 : 0;
    const trim = (boss ? song.bossTrim : song.trim) ?? 1;
    const leadLevel = song.level * trim * (section.lead ?? 1);
    const leadVoice = boss ? song.bossLead : song.lead;
    chords.forEach((chord, bar) => {
      const bassBar = bass[bar % bass.length];
      const arpBar = arp ? arp[bar % arp.length] : null;
      const lastBar = bar === chords.length - 1;
      for (let s = 0; s < 8; s += 1) {
        const at = bar * 8 + s;
        const token = melody[at];
        let lead: SongNote | null = null;
        let harmony: SongNote | null = null;
        if (token !== '-' && token !== '.') {
          const midi = noteMidi(token);
          const length = held(melody, at);
          const accent = s === 0 ? 1.15 : s % 2 === 0 ? 1 : 0.88;
          lead = { freq: midiHz(midi), dur: Math.max(0.05, length * stepSeconds - 0.015), gain: leadLevel * accent, voice: leadVoice };
          if (texture.harmony) {
            const under = harmonyUnder(midi, chord);
            if (under != null) harmony = { freq: midiHz(under), dur: lead.dur, gain: lead.gain * 0.45, voice: 'triangle' };
          }
        }
        let arpNote: SongNote | null = null;
        const arpToken = arpBar?.[s];
        if (arpToken && arpToken !== '-' && arpToken !== '.') {
          const index = Number(arpToken);
          if (!Number.isInteger(index) || index < 0) throw new Error(`${where}: arp token ${arpToken}`);
          const tones = chord.tones;
          const midi = placed(chord.root, 220) + tones[index % tones.length] + 12 * Math.floor(index / tones.length);
          arpNote = { freq: midiHz(midi), dur: held(arpBar, s) * stepSeconds * 0.9, gain: song.level * trim * 0.32 * (s === 0 ? 1.1 : 1), voice: song.arp };
        }
        let bassNote: SongNote | null = null;
        const bassToken = bassBar[s];
        if (bassToken !== '-' && bassToken !== '.') {
          const root = placed(chord.root, 52);
          const offset = bassToken === 'R' ? 0 : bassToken === '5' ? 7 : bassToken === '8' ? 12 : bassToken === '3' ? chord.tones[1] ?? 7 : NaN;
          if (!Number.isFinite(offset)) throw new Error(`${where}: bass token ${bassToken}`);
          bassNote = { freq: midiHz(root + offset), dur: Math.max(0.08, held(bassBar, s) * stepSeconds * 0.92), gain: BASS_GAIN * trim, voice: song.bass };
        }
        const padNotes: SongNote[] = [];
        if (s === 0 && pad > 0) {
          const base = placed(chord.root, 130);
          for (const tone of chord.tones.slice(0, 4)) {
            padNotes.push({ freq: midiHz(base + tone), dur: 8 * stepSeconds + 0.04, gain: pad * trim, voice: song.pad });
          }
        }
        const snareBar = snare ? (own && texture.fill && lastBar ? FILL.split(' ') : snare[bar % snare.length]) : null;
        steps.push({
          lead,
          harmony,
          arp: arpNote,
          bass: bassNote,
          pad: padNotes,
          kick: kick ? level(kick[bar % kick.length][s], 1.2) * trim : 0,
          snare: snareBar ? level(snareBar[s], 1.3) * trim : 0,
          hat: hat ? level(hat[bar % hat.length][s], 1.4) * trim : 0,
          openHat: hat ? hat[bar % hat.length][s] === 'X' : false,
          crash: at === 0 && sectionIndex > 0 && kick != null ? trim : 0,
        });
      }
    });
  });
  return { steps, stepSeconds, seconds: steps.length * stepSeconds };
}

/** The highest chord tone 3 to 9 semitones under `midi`, or null. */
export function harmonyUnder(midi: number, chord: Chord): number | null {
  for (let below = 3; below <= 9; below += 1) {
    const candidate = midi - below;
    const pc = (((candidate - chord.root) % 12) + 12) % 12;
    if (chord.tones.some((tone) => tone % 12 === pc)) return candidate;
  }
  return null;
}

const compiled = new Map<Song, [CompiledSong | null, CompiledSong | null]>();

/** Cached compile of a song's normal or boss arrangement. */
export function songOf(song: Song, boss: boolean): CompiledSong {
  let pair = compiled.get(song);
  if (!pair) {
    pair = [null, null];
    compiled.set(song, pair);
  }
  const slot = boss ? 1 : 0;
  const ready = pair[slot] ?? compileSong(song, boss);
  pair[slot] = ready;
  return ready;
}
