/**
 * Original music and sound effects, synthesized in the browser with WebAudio.
 * There are no sampled recordings and no third-party audio files.
 */
import { sampleCurvedShot, sampleDive, sampleThump, shotFor, shotGap, softClipCurve, THUMP_HANDOFF, type BellsShot, type CurvedShot, type DiveShot, type ThumpShot } from './shots';
import { musicNotesDue, pewAllowed, shipMusic, type MusicVoice } from './shipThemes';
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

class ArcadeAudio {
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
  private laser: LaserBed | null = null;
  private thumpVoice: { master: GainNode; oscs: OscillatorNode[] } | null = null;

  installUnlock(): void {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('touchstart', unlock, { capture: true });
    // Phones only let a page start sound when a finger lifts (touchend, pointerup, click),
    // so listen for those too: a touch that only lands may not wake the audio.
    window.addEventListener('touchend', unlock, { capture: true });
    window.addEventListener('pointerup', unlock, { capture: true });
    window.addEventListener('click', unlock, { capture: true });
    window.addEventListener('keydown', unlock);
  }

  unlock(): void {
    try {
      const ctx = this.ensure();
      if (!ctx) return;
      // iOS Safari also reports 'interrupted' after a call or a trip to the home screen.
      if ((ctx.state as string) !== 'running') void ctx.resume();
      this.unlocked = true;
    } catch {
      // iOS only allows AudioContext from a gesture, and may still throw. Ignore it.
    }
  }

  applySettings(next: AudioSettings): void {
    this.settings = {
      music: clamp01(next.music),
      sfx: clamp01(next.sfx),
      musicOn: next.musicOn,
      sfxOn: next.sfxOn,
      vibrate: next.vibrate,
    };
    this.pushGains();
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
    const sfx = ctx.createGain();
    music.connect(ctx.destination);
    sfx.connect(ctx.destination);
    this.ctx = ctx;
    this.musicGain = music;
    this.sfxGain = sfx;
    this.pushGains();
    return ctx;
  }

  private pushGains(): void {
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

  /** A short sine kick for the campaign themes. */
  private kick(at: number): void {
    const ctx = this.ctx;
    const dest = this.musicGain;
    if (!ctx || !dest || !this.unlocked) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.12);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(0.75, at + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
    osc.connect(amp);
    amp.connect(dest);
    osc.start(at);
    osc.stop(at + 0.25);
    releaseAudioNodes(osc, [osc, amp]);
  }

  private hatNoise: AudioBuffer | null = null;

  /** A short high-passed noise tick for the campaign themes. */
  private hat(at: number): void {
    const ctx = this.ctx;
    const dest = this.musicGain;
    if (!ctx || !dest || !this.unlocked) return;
    if (!this.hatNoise || this.hatNoise.sampleRate !== ctx.sampleRate) {
      const length = Math.max(1, Math.floor(ctx.sampleRate * 0.06));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      this.hatNoise = buffer;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.hatNoise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(7000, at);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.12, at);
    amp.gain.exponentialRampToValueAtTime(0.001, at + 0.045);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(dest);
    source.start(at);
    source.stop(at + 0.06);
    releaseAudioNodes(source, [source, filter, amp]);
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
    if (shot.kind === 'thump') {
      this.playThump(shot, now);
      return;
    }
    if (shot.kind === 'bells') {
      this.playBells(shot, now);
      return;
    }
    if (shot.kind === 'dive') {
      this.playDive(shot, now);
      return;
    }
    this.playCurve(shot, now);
  }

  /** Sine dive: a short rise, then the sampled fast drop, with a soft attack. */
  private playDive(shot: DiveShot, now: number): void {
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest) return;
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
  private playBells(shot: BellsShot, now: number): void {
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest) return;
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
  private playCurve(shot: CurvedShot, now: number): void {
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest) return;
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
  private playThump(shot: ThumpShot, now: number): void {
    const ctx = this.ctx;
    const dest = this.sfxGain;
    if (!ctx || !dest) return;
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

  hit(): void {
    this.tone(220, 0.08, 'square', 0.4, 0.4);
  }

  explosion(): void {
    this.tone(140, 0.28, 'sawtooth', 0.55, 0.25);
    this.tone(70, 0.36, 'triangle', 0.4, 0.3);
  }

  pickup(): void {
    this.tone(520, 0.08, 'square', 0.3, 1.4);
    this.tone(780, 0.12, 'square', 0.25, 1);
  }

  /** Story screens and the menu stay quiet. The next run starts its theme at the first beat. */
  rest(): void {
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

  /** A boss going down: a long low boom under the win chime. */
  bossDown(): void {
    this.tone(150, 0.75, 'sawtooth', 0.42, 0.18);
    this.tone(70, 1.1, 'sine', 0.85, 0.4);
    this.tone(46, 1.3, 'triangle', 0.55, 0.6);
  }

  bossWin(): void {
    this.tone(392, 0.12, 'square', 0.4, 1);
    this.tone(523, 0.14, 'square', 0.4, 1);
    this.tone(659, 0.22, 'square', 0.45, 1);
  }

  /** Campaign places play their own theme; Endless plays the ship's theme. */
  tickMusic(shipId: string, boss: boolean, world: WorldId | typeof CREDITS_ID | null = null): void {
    try {
      if (world === CREDITS_ID) this.tickCreditsMusic();
      else if (world) this.tickWorldMusic(world, boss);
      else this.tickMusicUnsafe(shipId, boss);
    } catch {
      // Music must not stop the game loop.
    }
  }

  private world = '';

  /** Schedules each eighth note at its own time, a little ahead, so the groove stays steady. */
  private tickWorldMusic(world: WorldId, boss: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || !this.settings.musicOn) return;
    const audioState = ctx.state as string;
    if (audioState === 'suspended' || audioState === 'interrupted') void ctx.resume();
    const theme = WORLD_THEMES[world];
    if (world !== this.world || boss !== this.boss) {
      this.world = world;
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
      const at = this.nextBeat;
      const notes = worldStep(theme, this.step, boss);
      if (notes.lead) this.tone(notes.lead.freq, notes.lead.dur, notes.lead.voice, notes.lead.gain, 1, 'music', at);
      if (notes.bass) this.tone(notes.bass.freq, notes.bass.dur, notes.bass.voice, notes.bass.gain, 1, 'music', at);
      if (notes.kick) this.kick(at);
      if (notes.hat) this.hat(at);
      this.step += 1;
      this.nextBeat += interval;
      count += 1;
    }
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

  private tickMusicUnsafe(shipId: string, boss: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked || !this.settings.musicOn) return;
    const audioState = ctx.state as string;
    if (audioState === 'suspended' || audioState === 'interrupted') void ctx.resume();
    const theme = shipMusic(shipId);
    if (theme.id !== this.ship || boss !== this.boss) {
      this.world = '';
      this.ship = theme.id;
      this.boss = boss;
      this.step = 0;
      this.nextBeat = ctx.currentTime;
    }
    const root = theme.root * (boss ? 0.5 : 1);
    const scale = boss ? [0, 3, 5, 6, 7, 10] : theme.scale;
    const interval = boss ? Math.max(0.14, theme.interval * 0.7) : theme.interval;
    const due = musicNotesDue(this.nextBeat, ctx.currentTime, interval);
    this.nextBeat = due.next;
    for (let i = 0; i < due.count; i += 1) {
      const degree = scale[this.step % scale.length];
      const freq = root * 2 ** (degree / 12) * (this.step % 8 === 0 ? 0.5 : 1);
      this.tone(freq, boss ? 0.12 : 0.16, boss ? 'sawtooth' : theme.voice, this.step % 4 === 0 ? 0.7 : 0.4, 1, 'music');
      if (this.step % 2 === 0) this.tone(boss ? theme.root * 0.4 : theme.root * 0.35, 0.05, 'square', 0.25, 0.5, 'music');
      this.step += 1;
    }
  }
}

class LaserBed {
  dead = false;
  private phase: 'idle' | 'play' | 'suspended' = 'idle';
  private bed: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private hums: OscillatorNode[] = [];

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
