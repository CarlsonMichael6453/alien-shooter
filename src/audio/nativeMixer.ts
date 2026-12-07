/**
 * Pure rules for the native sound player (engine.native.ts): which rendered file plays,
 * how loud, and when a sound is allowed. No React Native imports, so `npm test` covers it.
 */
import type { AudioSettings } from './arcade';
import type { MusicPlace } from './audioApi';
import { pewAllowed, shipMusic } from './shipThemes';
import { shotFor, shotGap } from './shots';
import { CREDITS_ID } from './creditsTheme';
import { TITLE_ID } from './songs';
import { FALLBACK_WORLD } from './worldThemes';

export const NATIVE_POWERS = ['shield', 'warp', 'wingman', 'missiles', 'rapid', 'laser'] as const;

/** Each world plays its song in the campaign and in Endless, boss fights its boss music; the menus play the title theme. */
export function musicTrack(boss: boolean, place: MusicPlace): string {
  if (place === CREDITS_ID) return 'music-credits';
  if (place === TITLE_ID) return 'music-title';
  const base = `music-${place ?? FALLBACK_WORLD}`;
  return boss ? `${base}-boss` : base;
}

export function shotSound(shipId: string): string {
  return `shot-${shipMusic(shipId).id}`;
}

export function powerSound(kind: string, shipId: string): string {
  const known = (NATIVE_POWERS as readonly string[]).includes(kind) ? kind : 'rapid';
  return `power-${known}-${shipMusic(shipId).id}`;
}

/** Player volume for a file that was scaled up by `fileGain` when it was encoded. */
export function busVolume(on: boolean, level: number, fileGain: number): number {
  if (!on || !(fileGain > 0)) return 0;
  return Math.max(0, Math.min(1, level / fileGain));
}

/**
 * Phones mix the players with no limiter, so stacked sounds would clip where the web
 * limiter (arcade.ts) catches them. 3.5 dB of headroom kept a heavy 90 s test session
 * (bombs, a boss kill, music) under 0 dBFS; it plays about 3.5 dB under the web mix.
 */
export const NATIVE_HEADROOM = 10 ** (-3.5 / 20);

export function musicVolume(settings: AudioSettings, fileGain: number): number {
  return busVolume(settings.musicOn, settings.music, fileGain) * NATIVE_HEADROOM;
}

export function sfxVolume(settings: AudioSettings, fileGain: number): number {
  return busVolume(settings.sfxOn, settings.sfx, fileGain) * NATIVE_HEADROOM;
}

/** The typing blip also scales with the effects level inside the synth, so it is level squared. */
export function typeBlipVolume(settings: AudioSettings, fileGain: number): number {
  return sfxVolume(settings, fileGain) * (settings.sfxOn ? settings.sfx : 0);
}

/** The same spacing the web synth keeps between player shots, so rapid fire never stacks into a buzz. */
export function shotAllowed(lastAt: number, now: number, shipId: string): boolean {
  return pewAllowed(lastAt, now, shotGap(shotFor(shipId)));
}

/** Voices per file. Shots overlap a lot; MegaDark's thump cuts its own tail like the synth's handoff. */
export function voicesFor(name: string): number {
  if (name === 'shot-megadark') return 1;
  if (name.startsWith('shot-')) return 4;
  if (name.startsWith('chip-') || name.startsWith('enemy-pop-')) return 2;
  if (name.startsWith('type-')) return 1;
  return 2;
}

/**
 * Minimum seconds between two starts of the same file, for the sounds that are not named
 * effects (those use EFFECT_GAP in effects.ts).
 */
export function minGap(name: string): number {
  if (name === 'boss-attack') return 0.08;
  if (name.startsWith('type-')) return 0.03;
  return 0;
}

/** Round-robin voice choice that skips nothing: the oldest voice is reused. */
export class VoiceRing {
  private next = 0;
  private last = -Infinity;

  constructor(readonly size: number) {}

  /** Returns the voice to start, or -1 when the sound fired too recently. */
  take(now: number, gap: number): number {
    if (gap > 0 && now - this.last < gap) return -1;
    this.last = now;
    const voice = this.next;
    this.next = (this.next + 1) % Math.max(1, this.size);
    return voice;
  }
}

/** The synth only plays music while the game ticks it. Native loops keep going, so stop them after a gap. */
export const MUSIC_IDLE = 0.4;

export function musicIdle(lastTick: number, now: number): boolean {
  return now - lastTick > MUSIC_IDLE;
}

/** Linear fade value at time `t` of a fade from `from` to `to` over `seconds`. */
export function fadeAt(from: number, to: number, seconds: number, t: number): number {
  if (seconds <= 0 || t >= seconds) return to;
  if (t <= 0) return from;
  return from + (to - from) * (t / seconds);
}
