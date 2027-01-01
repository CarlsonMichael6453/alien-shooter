/**
 * WebAudio effect voices, master bus and fallback synth. engine.web.ts installs
 * streamed recordings for game playback without changing the offline synth render.
 */
import type { MusicPlace } from './audioApi';
import type { StreamedScore } from './streamedScore';
import { recordingFor, type Cue } from './soundtrack';
import { drumKit, playDrum } from './drums';
import { EFFECT_GAP, type EffectName, type EffectOptions } from './effects';
import { TITLE_SCORE } from './scores';
import * as fx from './sfx';
import { TITLE_ID } from './songs';
import { FALLBACK_WORLD, type WorldStep, type WorldTheme } from './worldThemes';
import { sampleCurvedShot, sampleDive, sampleThump, shotFor, shotGap, softClipCurve, THUMP_HANDOFF, type BellsShot, type CurvedShot, type DiveShot, type ThumpShot } from './shots';
import { pewAllowed, shipMusic, type MusicVoice } from './shipThemes';
import { CREDITS_ID, CREDITS_STEP, creditsStep, type CreditsNote } from './creditsTheme';
import { WORLD_THEMES, worldStep, worldStepSeconds, type WorldId } from './worldThemes';

/** Seconds of credits music scheduled ahead of the audio clock. */
export const CREDITS_LOOKAHEAD = 0.5;

export interface AudioSettings {
  music: number;
  sfx: number;
  musicOn: boolean;
  sfxOn: boolean;
  vibrate: boolean;
}

export const DEFAULT_AUDIO: AudioSettings = { music: 0.7, sfx: 0.85, musicOn: true, sfxOn: true, vibrate: true };
export const AUDIO_KEY = 'alien-shooter:audio';

export function parseAudioSettings(raw: string | null): AudioSettings {
  if (!raw) return { ...DEFAULT_AUDIO };
  try {
    const value = JSON.parse(raw) as Partial<AudioSettings> | null;
    if (!value || typeof value !== 'object') return { ...DEFAULT_AUDIO };
    return {
      music: clamp01(typeof value.music === 'number' ? value.music : DEFAULT_AUDIO.music),
      sfx: clamp01(typeof value.sfx === 'number' ? value.sfx : DEFAULT_AUDIO.sfx),
      musicOn: value.musicOn !== false,
      sfxOn: value.sfxOn !== false,
      vibrate: value.vibrate !== false,
    };
  } catch {
    return { ...DEFAULT_AUDIO };
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * A finished note must leave the graph. A campaign schedules thousands of
 * short oscillators, and ones left connected eventually silence the context.
 */
export function releaseAudioNodes(
  source: { addEventListener: (type: 'ended', listener: () => void) => void },
  nodes: { disconnect: () => void }[],
): void {
  source.addEventListener('ended', () => {
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
    }
  });
}

type Tone = MusicVoice;

/** Charge into the beam, then the looping body, then the fall-away. Seconds, not gameplay time. */
export const LASER_CHARGE = 0.26;
export const LASER_TAIL = 0.42;

export type LaserIntent = 'play' | 'suspend' | 'off';

/** Beam heard only while it is firing and the run is not paused. Death and quit are off. */
export function laserIntent(beamOn: boolean, paused: boolean): LaserIntent {
  if (!beamOn) return 'off';
  if (paused) return 'suspend';
  return 'play';
}

/**
 * Master bus. Before Dec 2026 the game played at about -36 LUFS, 20 dB under the
 * -16 LUFS mobile games aim for. Both buses now meet here: a gain up, a fast compressor
 * working as a limiter, and a soft ceiling that keeps every peak under -1 dBFS.
 */
export const MASTER_GAIN = 10 ** (13 / 20);
/** The settings the Dec 2026 sound check tested by ear: a hard knee at -6 dB, 20:1, fast. */
export const LIMITER = { threshold: -6, knee: 0, ratio: 20, attack: 0.002, release: 0.1 } as const;
/** Peak ceiling: -1.5 dBFS, so even the peaks between samples stay under -1 dBFS. */
export const CEILING = 0.84;
/** The ceiling shaper sees half the signal, so it rounds off peaks up to +6 dBFS before it has to clip. */
const CEILING_RANGE = 2;

/**
 * Soft ceiling for the WaveShaper: straight through up to 80% of the ceiling, then a
 * tanh bend that never passes CEILING. Input is the signal divided by CEILING_RANGE.
 */
export function ceilingCurve(samples = 4097): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(samples);
  const knee = CEILING * 0.8;
  const room = CEILING - knee;
  for (let i = 0; i < samples; i += 1) {
    const x = ((i / (samples - 1)) * 2 - 1) * CEILING_RANGE;
    const size = Math.abs(x);
    const y = size <= knee ? size : knee + room * Math.tanh((size - knee) / room);
    curve[i] = Math.sign(x) * y;
  }
  return curve;
}

class ArcadeAudio {
  recordings: StreamedScore | null = null;
  settings: AudioSettings = { ...DEFAULT_AUDIO };
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private nextBeat = 0;
  private step = 0;
  private ship = '';
  private boss = false;
  private lastPew = -1;
  private unlocked = false;
  private unlockInstalled = false;
  private lastMusicCue: Cue | null = null;
  private laser: LaserBed | null = null;
  private thumpVoice: { master: GainNode; oscs: OscillatorNode[] } | null = null;
  /** One trim gain per shot sound, so every ship fires at the same loudness. */
  private shotBus: Record<string, GainNode> = {};
  private effectAt: Partial<Record<EffectName | 'bossBlast', number>> = {};

  installUnlock(): void {
    if (typeof window === 'undefined' || this.unlockInstalled) return;
    this.unlockInstalled = true;
    const unlock = (event: Event) => {
      if (event.isTrusted) this.unlock();
    };
    // Mouse-down is a valid activation, but touch-down is not on iOS. Starting a
    // pending play there can consume the lift's retry before the first rejection arrives.
    window.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') unlock(event);
    }, { capture: true });
    window.addEventListener('touchend', unlock, { capture: true });
    window.addEventListener('pointerup', unlock, { capture: true });
    window.addEventListener('click', unlock, { capture: true });
    // Capture before game navigation swallows Enter/Space; never consume the key.
    window.addEventListener('keydown', unlock, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pauseMusic();
      else if (this.unlocked) this.unlock();
    });
    window.addEventListener('pagehide', () => this.pauseMusic());
  }

  musicNeedsGesture(): boolean {
    return this.settings.musicOn && this.settings.music > 0 &&
      (!this.unlocked || this.ctx?.state !== 'running' || this.recordings?.needsGesture() === true);
  }

  unlock(): void {
    try {
      if (typeof document !== 'undefined' && document.hidden) return;
      const ctx = this.ensure();
      if (!ctx) return;
      // iOS Safari also reports 'interrupted' after a call or a trip to the home screen.
      if ((ctx.state as string) !== 'running') void ctx.resume().catch(() => {});
      this.unlocked = true;
      // Restore the exact requested cue inside this activation even after the score watchdog
      // cleared its pending request or a muted menu was waiting to be enabled.
      if (this.musicGain) this.recordings?.unlock(ctx, this.musicGain);
      if (this.lastMusicCue && this.settings.musicOn && this.settings.music > 0) this.recordings?.tick(this.lastMusicCue);
    } catch {
      // iOS only allows AudioContext from a gesture, and may still throw. Ignore it.
    }
  }

  applySettings(next: AudioSettings): void {
    const wasEnabled = this.settings.musicOn && this.settings.music > 0;
    this.settings = {
      music: clamp01(next.music),
      sfx: clamp01(next.sfx),
      musicOn: next.musicOn,
      sfxOn: next.sfxOn,
      vibrate: next.vibrate,
    };
    this.pushGains();
    // The setting change is itself a valid gesture. Don't defer a muted-to-on
    // stream start to the next animation frame, after iOS's activation expires.
    if (!wasEnabled && this.settings.musicOn && this.settings.music > 0 && this.lastMusicCue) this.unlock();
  }

  private ensure(): AudioContext | null {
    if (this.ctx?.state === 'closed') {
      this.ctx = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.laser = null;
    }
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    let ctx: AudioContext;
    try {
      ctx = new Ctx();
    } catch {
      return null;
    }
    const music = ctx.createGain();
    const effects = ctx.createGain();
    const master = ctx.createGain();
    master.gain.value = MASTER_GAIN;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = LIMITER.threshold;
    limiter.knee.value = LIMITER.knee;
    limiter.ratio.value = LIMITER.ratio;
    limiter.attack.value = LIMITER.attack;
    limiter.release.value = LIMITER.release;
    const range = ctx.createGain();
    range.gain.value = 1 / CEILING_RANGE;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = ceilingCurve();
    ceiling.oversample = '2x';
    music.connect(master);
    effects.connect(master);
    master.connect(limiter);
    limiter.connect(range);
    range.connect(ceiling);
    ceiling.connect(ctx.destination);
    this.ctx = ctx;
    this.musicGain = music;
    this.sfxGain = effects;
    this.shotBus = {};
    this.pushGains();
    return ctx;
  }

  private pushGains(): void {
    this.recordings?.volume(this.settings.music);
    if (!this.settings.musicOn || this.settings.music === 0) this.recordings?.pause();
    const music = this.settings.musicOn ? this.settings.music * 0.18 : 0;
    const sfx = this.settings.sfxOn ? this.settings.sfx * 0.35 : 0;
    const now = this.ctx?.currentTime ?? 0;
    this.musicGain?.gain.setTargetAtTime(music, now, 0.05);
    this.sfxGain?.gain.setTargetAtTime(sfx, now, 0.03);
  }

  private tone(freq: number, dur: number, type: Tone, gain: number, slide = 0.5, bus: 'sfx' | 'music' = 'sfx', when?: number): void {
    const ctx = this.ctx;
    const dest = bus === 'music' ? this.musicGain : this.sfxGain;
    if (!ctx || !dest || !this.unlocked) return;
    const at = Math.max(ctx.currentTime, when ?? ctx.currentTime);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), at + dur);
    amp.gain.setValueAtTime(gain, at);
    amp.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(amp);
    amp.connect(dest);
    osc.start(at);
    osc.stop(at + dur + 0.02);
    releaseAudioNodes(osc, [osc, amp]);
  }

  /** A short sine blip for one typed letter. Spaces stay silent. Muted when effects are off. */
  typeBlip(): void {
    if (!this.settings.sfxOn || !this.unlocked) return;
    const ctx = this.ensure();
    const dest = this.sfxGain;
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const freq = 620 + (now * 1000 % 7) * 28;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.78), now + 0.032);
    const level = 0.045 * this.settings.sfx;
    amp.gain.setValueAtTime(level, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(amp);
    amp.connect(dest);
    osc.start(now);
    osc.stop(now + 0.05);
    releaseAudioNodes(osc, [osc, amp]);
  }

  shoot(shipId = 'classic'): void {
    const ctx = this.ensure();
    if (!ctx || !this.unlocked) return;
    const now = ctx.currentTime;
    const shot = shotFor(shipId);
    if (!pewAllowed(this.lastPew, now, shotGap(shot))) return;
    this.lastPew = now;
    const dest = this.shotDest(shipId);
    if (!dest) return;
    if (shot.kind === 'thump') {
      this.playThump(shot, now, dest);
      // The thump sits under 250 Hz; the knock is what a phone speaker plays.
      if (this.sfxGain) fx.darkKnock(ctx, this.sfxGain, now);
      return;
    }
    if (shot.kind === 'bells') {
      this.playBells(shot, now, dest);
      return;
    }
    if (shot.kind === 'dive') {
      this.playDive(shot, now, dest);
      return;
    }
    this.playCurve(shot, now, dest);
  }

  /** The trim bus for this ship's shot (SHOT_TRIM, or the thump level for MegaDark). */
  private shotDest(shipId: string): GainNode | null {
    const ctx = this.ctx;
    const bus = this.sfxGain;
    if (!ctx || !bus) return null;
    const id = shipMusic(shipId).id;
    let dest = this.shotBus[id];
    if (!dest) {
      dest = ctx.createGain();
      dest.gain.value = id === 'megadark' ? fx.LEVEL.darkThump : fx.SHOT_TRIM[id as keyof typeof fx.SHOT_TRIM] ?? fx.SHOT_TRIM.default;
      dest.connect(bus);
      this.shotBus[id] = dest;
    }
    return dest;
  }

  /** Sine dive: a short rise, then the sampled fast drop, with a soft attack. */
  private playDive(shot: DiveShot, now: number, dest: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const frames = 160;
    const { freq, amp } = sampleDive(shot, frames);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = shot.type;
    const last = frames - 1;
    osc.frequency.setValueAtTime(freq[0], now);
    gain.gain.setValueAtTime(amp[0], now);
    for (let i = 1; i < frames; i += 1) {
      const at = now + (i / last) * shot.dur;
      osc.frequency.linearRampToValueAtTime(freq[i], at);
      gain.gain.linearRampToValueAtTime(amp[i], at);
    }
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + shot.dur + 0.02);
    releaseAudioNodes(osc, [osc, gain]);
  }

  /** Three stacked sine partials per strike, plus a short noise shimmer. */
  private playBells(shot: BellsShot, now: number, dest: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const hit of shot.hits) {
      const start = now + hit.at;
      for (let i = 0; i < shot.ratios.length; i += 1) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hit.freq * shot.ratios[i], start);
        const peak = Math.max(0.0001, shot.gain * shot.partials[i]);
        const end = Math.max(0.0001, peak * Math.exp(-hit.decay * hit.dur));
        gain.gain.setValueAtTime(peak, start);
        gain.gain.exponentialRampToValueAtTime(end, start + hit.dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(start);
        osc.stop(start + hit.dur + 0.02);
        releaseAudioNodes(osc, [osc, gain]);
      }
    }
    const frames = Math.max(1, Math.floor(ctx.sampleRate * shot.shimmerDur));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    const gain = ctx.createGain();
    noise.buffer = buffer;
    const peak = Math.max(0.0001, shot.gain * shot.shimmer);
    const end = Math.max(0.0001, peak * Math.exp(-shot.shimmerDecay * shot.shimmerDur));
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(end, now + shot.shimmerDur);
    noise.connect(gain);
    gain.connect(dest);
    noise.start(now);
    noise.stop(now + shot.shimmerDur + 0.02);
    releaseAudioNodes(noise, [noise, gain]);
  }

  /** Piecewise-linear schedule of the exact sweep and envelope. */
  private playCurve(shot: CurvedShot, now: number, dest: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const frames = shot.wobbleHz ? 216 : 48;
    const { freq, amp } = sampleCurvedShot(shot, frames);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = shot.type;
    const last = frames - 1;
    osc.frequency.setValueAtTime(freq[0], now);
    gain.gain.setValueAtTime(amp[0], now);
    for (let i = 1; i < frames; i += 1) {
      const at = now + (i / last) * shot.dur;
      osc.frequency.linearRampToValueAtTime(freq[i], at);
      gain.gain.linearRampToValueAtTime(amp[i], at);
    }
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + shot.dur + 0.02);
    releaseAudioNodes(osc, [osc, gain]);
  }

  /** One MegaDark thump. The previous voice fades out instead of stacking. */
  private playThump(shot: ThumpShot, now: number, dest: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.retireThump(now);
    const frames = 96;
    const { freq, fund, harm } = sampleThump(shot, frames);
    const fundamental = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const fundGain = ctx.createGain();
    const harmGain = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    const master = ctx.createGain();
    fundamental.type = 'sine';
    overtone.type = 'sine';
    shaper.curve = softClipCurve(shot.drive);
    shaper.oversample = '2x';
    master.gain.setValueAtTime(1, now);
    const last = frames - 1;
    fundamental.frequency.setValueAtTime(freq[0], now);
    overtone.frequency.setValueAtTime(freq[0] * 2, now);
    fundGain.gain.setValueAtTime(fund[0], now);
    harmGain.gain.setValueAtTime(harm[0], now);
    for (let i = 1; i < frames; i += 1) {
      const at = now + (i / last) * shot.dur;
      fundamental.frequency.linearRampToValueAtTime(freq[i], at);
      overtone.frequency.linearRampToValueAtTime(freq[i] * 2, at);
      fundGain.gain.linearRampToValueAtTime(fund[i], at);
      harmGain.gain.linearRampToValueAtTime(harm[i], at);
    }
    fundamental.connect(fundGain);
    overtone.connect(harmGain);
    fundGain.connect(shaper);
    harmGain.connect(shaper);
    shaper.connect(master);
    master.connect(dest);
    fundamental.start(now);
    overtone.start(now);
    const stop = now + shot.dur + 0.02;
    fundamental.stop(stop);
    overtone.stop(stop);
    releaseAudioNodes(fundamental, [fundamental, overtone, fundGain, harmGain, shaper, master]);
    this.thumpVoice = { master, oscs: [fundamental, overtone] };
  }

  /** 12 ms fade, then the oscillators stop. The next thump can start immediately. */
  private retireThump(now: number): void {
    const voice = this.thumpVoice;
    if (!voice) return;
    this.thumpVoice = null;
    const done = now + THUMP_HANDOFF;
    try {
      voice.master.gain.cancelScheduledValues(now);
      voice.master.gain.setValueAtTime(1, now);
      voice.master.gain.linearRampToValueAtTime(0.0001, done);
    } catch {
      // A stopped context should not block the next shot.
    }
    for (const osc of voice.oscs) {
      try {
        osc.stop(done + 0.01);
      } catch {
        // Already stopped.
      }
    }
  }

  /** A named effect from effects.ts, spaced by EFFECT_GAP so a burst of them stays one sound. */
  effect(name: EffectName, options: EffectOptions = {}): void {
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest || !this.unlocked || !this.settings.sfxOn) return;
    const at = ctx.currentTime + Math.max(0, options.delay ?? 0);
    if (!this.spaced(name, at, EFFECT_GAP[name])) return;
    try {
      switch (name) {
        case 'chip': fx.chip(ctx, dest, at); break;
        case 'enemyPop': fx.enemyPop(ctx, dest, at); break;
        case 'enemyBoom': fx.enemyBoom(ctx, dest, at); break;
        case 'shipHit': fx.shipHit(ctx, dest, at); break;
        case 'shieldHit': fx.shieldHit(ctx, dest, at); break;
        case 'bombLaunch': fx.bombLaunch(ctx, dest, at); break;
        case 'bombTick': fx.bombTick(ctx, dest, at, options.variant ?? 0); break;
        case 'bombBurst': fx.bombBurst(ctx, dest, at); break;
        case 'dryFire': fx.dryFire(ctx, dest, at); break;
        case 'lowAmmo': fx.lowAmmo(ctx, dest, at); break;
        case 'ammoPickup': fx.ammoPickup(ctx, dest, at); break;
        case 'gameOver': fx.gameOver(ctx, dest, at); break;
        case 'waveClear': fx.waveClear(ctx, dest, at); break;
        case 'newBest': fx.newBest(ctx, dest, at); break;
      }
    } catch {
      // An effect must never stop the frame.
    }
  }

  private spaced(name: EffectName | 'bossBlast', at: number, gap: number): boolean {
    const last = this.effectAt[name];
    if (last != null && at - last < gap && at >= last) return false;
    this.effectAt[name] = at;
    return true;
  }

  /** One blast in a boss's death chain. */
  explosion(): void {
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest || !this.unlocked || !this.settings.sfxOn) return;
    if (!this.spaced('bossBlast', ctx.currentTime, 0.05)) return;
    try {
      fx.bossBlast(ctx, dest, ctx.currentTime);
    } catch {
      // Never let a blast stop the frame.
    }
  }

  pickup(): void {
    this.tone(520, 0.08, 'square', 0.3, 1.4);
    this.tone(780, 0.12, 'square', 0.25, 1);
  }

  pauseMusic(): void {
    this.lastMusicCue = null;
    this.recordings?.pause();
  }

  /** Story screens stay quiet. The next run starts its theme at the first beat. */
  rest(): void {
    this.lastMusicCue = null;
    this.recordings?.rest();
    this.ship = '';
    this.world = '';
    this.step = 0;
    this.boss = false;
    this.nextBeat = 0;
    this.syncLaser(false, false);
  }

  syncLaser(beamOn: boolean, paused: boolean): void {
    try {
      this.syncLaserUnsafe(beamOn, paused);
    } catch {
      // Never let the beam synth abort the frame that fires bullets.
    }
  }

  private syncLaserUnsafe(beamOn: boolean, paused: boolean): void {
    const intent = laserIntent(beamOn, paused);
    if (intent === 'off') {
      this.laser?.end();
      return;
    }
    if (!this.unlocked || typeof window === 'undefined') return;
    const ctx = this.ensure();
    if (!ctx || !this.sfxGain) return;
    if (!this.laser || this.laser.dead) this.laser = new LaserBed(ctx, this.sfxGain);
    if (intent === 'suspend') this.laser.suspend();
    else this.laser.play();
  }

  power(kind: string, shipId = 'classic'): void {
    const theme = shipMusic(shipId);
    if (kind === 'shield') this.tone(theme.shoot * 0.75, 0.18, 'sine', 0.4, 1.6);
    else if (kind === 'warp') this.tone(theme.root * 1.4, 0.3, 'sawtooth', 0.3, 0.5);
    else if (kind === 'wingman') this.tone(theme.rapid * 0.75, 0.1, 'square', 0.3, 1.5);
    else if (kind === 'missiles') this.tone(theme.root * 2, 0.16, 'sawtooth', 0.32, 1.7);
    else if (kind === 'rapid') this.tone(theme.rapid, 0.08, 'square', 0.32, 1.4);
    else if (kind === 'laser') this.tone(theme.laser, 0.16, 'sawtooth', 0.28, 1.5);
    else this.tone(theme.rapid, 0.1, 'square', 0.28, 1.2);
  }

  bossIntro(): void {
    this.tone(110, 0.45, 'sawtooth', 0.6, 0.4);
    this.tone(82, 0.6, 'triangle', 0.5, 0.5);
  }

  bossAttack(): void {
    this.tone(180, 0.12, 'square', 0.35, 0.6);
  }

  /** A boss going down: a long low boom under the win chime, with a roar a phone can play. */
  bossDown(): void {
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest || !this.unlocked || !this.settings.sfxOn) return;
    try {
      fx.bossDown(ctx, dest, ctx.currentTime);
    } catch {
      // Never let a blast stop the frame.
    }
  }

  bossWin(): void {
    this.tone(392, 0.12, 'square', 0.4, 1);
    this.tone(523, 0.14, 'square', 0.4, 1);
    this.tone(659, 0.22, 'square', 0.45, 1);
  }

  /** Worlds play their song (boss fights their boss music), the menus the title theme, the end the credits. */
  tickMusic(shipId: string, boss: boolean, world: MusicPlace = null): void {
    try {
      if (typeof document !== 'undefined' && document.hidden) { this.pauseMusic(); return; }
      this.lastMusicCue = recordingFor(boss, world);
      if (!this.settings.musicOn || this.settings.music === 0) return;
      if (this.recordings?.tick(this.lastMusicCue)) return;
      if (world === 'prologue') return; // no unrelated synth fallback during a quiet transmission
      if (world === CREDITS_ID) this.tickCreditsMusic();
      else if (world === TITLE_ID) this.tickSong(TITLE_ID, TITLE_SCORE, false);
      else {
        const place = world ?? FALLBACK_WORLD;
        this.tickSong(place, WORLD_THEMES[place], boss);
      }
    } catch {
      // Music must not stop the game loop.
    }
  }

  private world = '';

  /** Schedules each eighth note at its own time, a little ahead, so the groove stays steady. */
  private tickSong(id: string, theme: WorldTheme, boss: boolean): void {
    const ctx = this.ctx;
    const dest = this.musicGain;
    if (!ctx || !dest || !this.unlocked || !this.settings.musicOn) return;
    const audioState = ctx.state as string;
    if (audioState === 'suspended' || audioState === 'interrupted') void ctx.resume();
    if (id !== this.world || boss !== this.boss) {
      this.world = id;
      this.boss = boss;
      this.ship = '';
      this.step = 0;
      this.nextBeat = ctx.currentTime + 0.05;
    }
    const interval = worldStepSeconds(theme, boss);
    // Fell behind (a paused tab, a story screen): pick the groove up from now.
    if (this.nextBeat < ctx.currentTime - 0.25) this.nextBeat = ctx.currentTime + 0.02;
    const horizon = ctx.currentTime + 0.12;
    let count = 0;
    while (this.nextBeat < horizon && count < 8) {
      this.playStep(ctx, dest, worldStep(theme, this.step, boss), this.nextBeat);
      this.step += 1;
      this.nextBeat += interval;
      count += 1;
    }
  }

  /** One eighth note of a song. Drums are samples (drums.ts) to keep the audio thread light on phones. */
  private playStep(ctx: AudioContext, dest: GainNode, notes: WorldStep, at: number): void {
    const pad = notes.pad[0];
    if (pad) fx.musicPadChord(ctx, dest, at, notes.pad.map((note) => note.freq), pad.dur, pad.voice, pad.gain);
    if (notes.lead) fx.musicLead(ctx, dest, at, notes.lead.freq, notes.lead.dur, notes.lead.voice, notes.lead.gain);
    if (notes.harmony) fx.musicLead(ctx, dest, at, notes.harmony.freq, notes.harmony.dur, notes.harmony.voice, notes.harmony.gain);
    if (notes.arp) fx.musicTone(ctx, dest, at, notes.arp.freq, notes.arp.dur, notes.arp.voice, notes.arp.gain);
    if (notes.bass) fx.musicBass(ctx, dest, at, notes.bass.freq, notes.bass.dur, notes.bass.voice, notes.bass.gain);
    const kit = drumKit(ctx);
    if (notes.kick) playDrum(ctx, dest, kit.kick, at, notes.kick);
    if (notes.snare) playDrum(ctx, dest, kit.snare, at, 0.3 * notes.snare);
    if (notes.hat) playDrum(ctx, dest, notes.openHat ? kit.openHat : kit.hat, at, notes.hat);
    if (notes.crash) playDrum(ctx, dest, kit.crash, at, notes.crash);
  }

  /** The credits piece: pads, theme, bells and timpani on the music bus, scheduled a little ahead like the world themes. */
  private tickCreditsMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || !this.settings.musicOn) return;
    const audioState = ctx.state as string;
    if (audioState === 'suspended' || audioState === 'interrupted') void ctx.resume();
    if (this.world !== CREDITS_ID) {
      this.world = CREDITS_ID;
      this.ship = '';
      this.boss = false;
      this.step = 0;
      this.nextBeat = ctx.currentTime + 0.05;
    }
    if (this.nextBeat < ctx.currentTime - 0.25) this.nextBeat = ctx.currentTime + 0.02;
    // Nothing on the credits reacts to input, so schedule half a second ahead: a slow phone
    // frame or a busy moment can no longer drop or bunch the notes.
    const horizon = ctx.currentTime + CREDITS_LOOKAHEAD;
    let count = 0;
    while (this.nextBeat < horizon && count < 8) {
      for (const note of creditsStep(this.step)) this.creditsVoice(note, this.nextBeat);
      this.step += 1;
      this.nextBeat += CREDITS_STEP;
      count += 1;
    }
  }

  private noiseBuffer: AudioBuffer | null = null;

  private creditsVoice(note: CreditsNote, at: number): void {
    const ctx = this.ctx;
    const dest = this.musicGain;
    if (!ctx || !dest) return;
    const hold = (amp: GainNode, peak: number): void => {
      // Fade in, hold, then a long release, so a pad or a bell blooms instead of clicking on.
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.linearRampToValueAtTime(peak, at + Math.max(0.004, note.attack));
      amp.gain.setValueAtTime(peak, at + Math.max(note.attack, note.dur * 0.55));
      amp.gain.exponentialRampToValueAtTime(0.0008, at + note.dur);
    };
    const osc = (type: OscillatorType, freq: number, detune: number, amp: GainNode, dur: number): OscillatorNode => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, at);
      o.detune.setValueAtTime(detune, at);
      o.connect(amp);
      o.start(at);
      o.stop(at + dur + 0.05);
      return o;
    };
    const filtered = (freq: number, q = 0.7): { input: BiquadFilterNode; amp: GainNode } => {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq, at);
      filter.Q.setValueAtTime(q, at);
      const amp = ctx.createGain();
      filter.connect(amp);
      amp.connect(dest);
      return { input: filter, amp };
    };
    switch (note.voice) {
      case 'pad': {
        const { input, amp } = filtered(1300);
        hold(amp, note.gain);
        const bus = ctx.createGain();
        bus.connect(input);
        osc('triangle', note.freq, -5, bus, note.dur);
        osc('triangle', note.freq, 6, bus, note.dur);
        const last = osc('sine', note.freq / 2, 0, bus, note.dur);
        releaseAudioNodes(last, [bus, input, amp, last]);
        break;
      }
      case 'strings': {
        const { input, amp } = filtered(2100, 0.5);
        hold(amp, note.gain);
        osc('sawtooth', note.freq, -7, input, note.dur);
        const last = osc('sawtooth', note.freq, 7, input, note.dur);
        releaseAudioNodes(last, [input, amp, last]);
        break;
      }
      case 'bass': {
        const amp = ctx.createGain();
        amp.connect(dest);
        hold(amp, note.gain);
        osc('sine', note.freq, 0, amp, note.dur);
        const last = osc('triangle', note.freq, 0, amp, note.dur);
        releaseAudioNodes(last, [amp, last]);
        break;
      }
      case 'lead': {
        const { input, amp } = filtered(2600, 0.9);
        amp.gain.setValueAtTime(0.0001, at);
        amp.gain.linearRampToValueAtTime(note.gain, at + note.attack);
        amp.gain.setValueAtTime(note.gain, at + note.dur - 0.28);
        amp.gain.exponentialRampToValueAtTime(0.0008, at + note.dur);
        osc('triangle', note.freq, 0, input, note.dur);
        osc('sawtooth', note.freq, 4, input, note.dur);
        const last = osc('sine', note.freq * 2, 0, input, note.dur);
        releaseAudioNodes(last, [input, amp, last]);
        break;
      }
      case 'bell': {
        const amp = ctx.createGain();
        amp.connect(dest);
        amp.gain.setValueAtTime(0.0001, at);
        amp.gain.linearRampToValueAtTime(note.gain, at + note.attack);
        amp.gain.exponentialRampToValueAtTime(0.0008, at + note.dur);
        osc('sine', note.freq, 0, amp, note.dur);
        const partial = ctx.createGain();
        partial.gain.setValueAtTime(0.28, at);
        partial.connect(amp);
        const last = osc('sine', note.freq * 2.76, 0, partial, note.dur);
        releaseAudioNodes(last, [amp, partial, last]);
        break;
      }
      case 'timpani': {
        const amp = ctx.createGain();
        amp.connect(dest);
        amp.gain.setValueAtTime(0.0001, at);
        amp.gain.exponentialRampToValueAtTime(note.gain, at + note.attack);
        amp.gain.exponentialRampToValueAtTime(0.001, at + note.dur);
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(note.freq * 1.5, at);
        o.frequency.exponentialRampToValueAtTime(note.freq * 0.55, at + 0.35);
        o.connect(amp);
        o.start(at);
        o.stop(at + note.dur + 0.05);
        releaseAudioNodes(o, [o, amp]);
        break;
      }
      case 'crash':
      case 'swell': {
        if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
          const length = Math.floor(ctx.sampleRate * 3.5);
          const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
          const data = buffer.getChannelData(0);
          // A fixed seed keeps every render of the piece identical.
          let seed = 12345;
          for (let i = 0; i < length; i += 1) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            data[i] = seed / 2147483648 - 1;
          }
          this.noiseBuffer = buffer;
        }
        const source = ctx.createBufferSource();
        source.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(note.voice === 'swell' ? 3000 : 4500, at);
        const amp = ctx.createGain();
        amp.gain.setValueAtTime(0.0001, at);
        amp.gain.linearRampToValueAtTime(note.gain, at + note.attack);
        amp.gain.exponentialRampToValueAtTime(0.0008, at + note.dur);
        source.connect(filter);
        filter.connect(amp);
        amp.connect(dest);
        source.start(at);
        source.stop(at + note.dur + 0.05);
        releaseAudioNodes(source, [source, filter, amp]);
        break;
      }
    }
  }
}

class LaserBed {
  dead = false;
  private phase: 'idle' | 'play' | 'suspended' = 'idle';
  private bed: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private hums: OscillatorNode[] = [];
  /** The 1 kHz buzz a phone hears; it fades on its own over the power-down tail. */
  private top: fx.LaserTop | null = null;

  constructor(
    private ctx: AudioContext,
    private dest: GainNode,
  ) {}

  play(): void {
    if (this.dead || this.phase === 'play') return;
    if (this.phase === 'suspended' && this.bed) {
      this.phase = 'play';
      const now = this.ctx.currentTime;
      this.bed.gain.cancelScheduledValues(now);
      this.bed.gain.setValueAtTime(Math.max(0.0001, this.bed.gain.value), now);
      this.bed.gain.exponentialRampToValueAtTime(1, now + 0.08);
      this.gateTop(1, now, 0.08);
      return;
    }
    this.silence(0.03);
    this.start();
    this.phase = 'play';
  }

  suspend(): void {
    if (this.dead || this.phase !== 'play' || !this.bed) return;
    this.phase = 'suspended';
    const now = this.ctx.currentTime;
    this.bed.gain.cancelScheduledValues(now);
    this.bed.gain.setValueAtTime(Math.max(0.0001, this.bed.gain.value), now);
    this.bed.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    this.gateTop(0.0001, now, 0.07);
  }

  private gateTop(to: number, now: number, seconds: number): void {
    const gate = this.top?.gate.gain;
    if (!gate) return;
    gate.cancelScheduledValues(now);
    gate.setValueAtTime(Math.max(0.0001, gate.value), now);
    gate.exponentialRampToValueAtTime(to, now + seconds);
  }

  end(): void {
    if (this.dead || this.phase === 'idle') return;
    const tail = this.phase === 'suspended' ? 0.06 : LASER_TAIL;
    this.phase = 'idle';
    this.powerDown(tail);
    this.dead = true;
  }

  private start(): void {
    const now = this.ctx.currentTime;
    const bed = this.ctx.createGain();
    bed.gain.setValueAtTime(1, now);
    bed.connect(this.dest);
    this.bed = bed;

    const charge = this.ctx.createGain();
    charge.gain.setValueAtTime(0.0001, now);
    charge.gain.exponentialRampToValueAtTime(0.32, now + LASER_CHARGE * 0.72);
    charge.gain.exponentialRampToValueAtTime(0.0001, now + LASER_CHARGE + 0.08);
    charge.connect(bed);
    this.voice(180, 760, 'sine', 0.7, charge, now, LASER_CHARGE);
    this.voice(90, 380, 'sawtooth', 0.28, charge, now, LASER_CHARGE);

    const sustain = this.ctx.createGain();
    sustain.gain.setValueAtTime(0.0001, now);
    sustain.gain.exponentialRampToValueAtTime(1, now + LASER_CHARGE + 0.05);
    sustain.connect(bed);

    this.hum(92, 0.16, sustain, now);
    this.hum(184.6, 0.07, sustain, now);
    this.top?.stop(now, 0.03);
    this.top = fx.laserTop(this.ctx, this.dest, now);

    const buzzFilter = this.ctx.createBiquadFilter();
    buzzFilter.type = 'lowpass';
    buzzFilter.frequency.setValueAtTime(480, now);
    buzzFilter.Q.setValueAtTime(3.2, now);
    const buzzAmp = this.ctx.createGain();
    buzzAmp.gain.setValueAtTime(0.11, now);
    buzzFilter.connect(buzzAmp);
    buzzAmp.connect(sustain);
    const buzz = this.osc(61, 'sawtooth', now);
    buzz.connect(buzzFilter);
    this.wobble(buzz.frequency, 7, 14, now);

    const noiseAmp = this.ctx.createGain();
    noiseAmp.gain.setValueAtTime(0.05, now);
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(1700, now);
    band.Q.setValueAtTime(0.7, now);
    band.connect(noiseAmp);
    noiseAmp.connect(sustain);
    const noise = this.ctx.createBufferSource();
    noise.buffer = crackleBuffer(this.ctx);
    noise.loop = true;
    noise.connect(band);
    noise.start(now);
    this.sources.push(noise);
    releaseAudioNodes(noise, [noise]);
    this.wobble(noiseAmp.gain, 0.035, 31, now);
  }

  private voice(from: number, to: number, type: Tone, gain: number, dest: GainNode, now: number, dur: number): void {
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.connect(dest);
    const osc = this.osc(from, type, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + dur);
    osc.connect(amp);
    this.hums.push(osc);
  }

  private hum(freq: number, gain: number, dest: GainNode, now: number): void {
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.connect(dest);
    const osc = this.osc(freq, 'sine', now);
    osc.connect(amp);
    this.hums.push(osc);
  }

  private osc(freq: number, type: Tone, now: number): OscillatorNode {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.start(now);
    this.sources.push(osc);
    releaseAudioNodes(osc, [osc]);
    return osc;
  }

  private wobble(param: AudioParam, depth: number, rate: number, now: number): void {
    const lfo = this.ctx.createOscillator();
    const amount = this.ctx.createGain();
    lfo.frequency.setValueAtTime(rate, now);
    amount.gain.setValueAtTime(depth, now);
    lfo.connect(amount);
    amount.connect(param);
    lfo.start(now);
    this.sources.push(lfo);
    releaseAudioNodes(lfo, [lfo, amount]);
  }

  private powerDown(seconds: number): void {
    const now = this.ctx.currentTime;
    const end = now + Math.max(0.03, seconds);
    this.top?.stop(now, seconds);
    this.top = null;
    if (this.bed) {
      this.bed.gain.cancelScheduledValues(now);
      this.bed.gain.setValueAtTime(Math.max(0.0001, this.bed.gain.value), now);
      this.bed.gain.exponentialRampToValueAtTime(0.0001, end);
    }
    for (const hum of this.hums) {
      try {
        hum.frequency.cancelScheduledValues(now);
        hum.frequency.setValueAtTime(Math.max(40, hum.frequency.value), now);
        hum.frequency.exponentialRampToValueAtTime(46, end);
      } catch {
        // A finished oscillator no longer accepts automation.
      }
    }
    this.silence(seconds);
    this.bed = null;
    this.hums = [];
  }

  private silence(seconds: number): void {
    const when = this.ctx.currentTime + Math.max(0.02, seconds);
    for (const source of this.sources) {
      try {
        source.stop(when);
      } catch {
        // Already stopped.
      }
    }
    this.sources = [];
  }
}

function crackleBuffer(ctx: AudioContext): AudioBuffer {
  const length = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    brown = brown * 0.86 + white * 0.14;
    let sample = brown;
    if (Math.random() < 0.003) sample += white * 1.6;
    data[i] = Math.max(-1, Math.min(1, sample));
  }
  return buffer;
}

export const audio = new ArcadeAudio();

/** Seeded noise for renders, so every render of a sound is the same file. */
export { setRandom } from './sfx';

export async function loadAudio(store: { getItem(key: string): Promise<string | null> }): Promise<AudioSettings> {
  const settings = parseAudioSettings(await store.getItem(AUDIO_KEY));
  audio.applySettings(settings);
  return settings;
}

export async function saveAudio(
  store: { setItem(key: string, value: string): Promise<void> },
  settings: AudioSettings,
): Promise<void> {
  audio.applySettings(settings);
  await store.setItem(AUDIO_KEY, JSON.stringify(settings));
}
