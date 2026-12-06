/**
 * Pure rules for the native sound player (engine.native.ts): which rendered file plays,
 * how loud, and when a sound is allowed. No React Native imports, so `npm test` covers it.
 */
import type { AudioSettings } from './arcade';
import { pewAllowed, shipMusic } from './shipThemes';
import { shotFor, shotGap } from './shots';
import { CREDITS_ID } from './creditsTheme';
import type { WorldId } from './worldThemes';

export const NATIVE_POWERS = ['shield', 'warp', 'wingman', 'missiles', 'rapid', 'laser'] as const;

/** Campaign places play their world theme; Endless plays the ship's theme. Boss fights use the boss loop. */
export function musicTrack(shipId: string, boss: boolean, world: WorldId | typeof CREDITS_ID | null): string {
  if (world === CREDITS_ID) return 'music-credits';
  const base = world ? `music-${world}` : `music-ship-${shipMusic(shipId).id}`;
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

export function musicVolume(settings: AudioSettings, fileGain: number): number {
  return busVolume(settings.musicOn, settings.music, fileGain);
}

export function sfxVolume(settings: AudioSettings, fileGain: number): number {
  return busVolume(settings.sfxOn, settings.sfx, fileGain);
}

/** The typing blip also scales with the effects level inside the synth, so it is level squared. */
export function typeBlipVolume(settings: AudioSettings, fileGain: number): number {
  return sfxVolume(settings, fileGain) * (settings.sfxOn ? settings.sfx : 0);
}

/** The same spacing the web synth keeps between player shots, so rapid fire never stacks into a buzz. */
export function shotAllowed(lastAt: number, now: number, shipId: string): boolean {
  return pewAllowed(lastAt, now, shotGap(shotFor(shipId)));
}

/** Voices per sound. Shots and hits overlap a lot; MegaDark's thump cuts its own tail like the synth's handoff. */
export function voicesFor(name: string): number {
  if (name === 'shot-megadark') return 1;
  if (name.startsWith('shot-')) return 4;
  if (name === 'hit' || name === 'explosion') return 4;
  if (name.startsWith('type-')) return 1;
  return 2;
}

/** Minimum seconds between two starts of the same sound. Many hits in one frame are one hit to the ear. */
export function minGap(name: string): number {
  if (name === 'hit') return 0.03;
  if (name === 'explosion') return 0.05;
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
