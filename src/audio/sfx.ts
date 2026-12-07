/**
 * Effect voices for the web synth (arcade.ts), from the Dec 2026 sound pass. Web Audio
 * oscillators, filters and noise like the rest of the game: no samples, no recordings.
 *
 * Every sound takes (ctx, dest, at). `dest` is the effects bus (or the music bus for the
 * music voices), so the volume settings still apply. Most of each sound sits between
 * 300 Hz and 5 kHz, where a phone speaker can play it; the low end is extra weight for
 * headphones.
 */
import { DEEP_THUMP, softClipCurve, sampleThump } from './shots';

/**
 * Shot trims so every ship fires at about the same loudness while fire is held.
 * Before the trims the four ships were 17 dB apart. MegaDark's thump has its own level
 * in LEVEL.darkThump and gets the knock from darkKnock().
 */
export const SHOT_TRIM: Readonly<Record<'default' | 'superpink' | 'festive', number>> = {
  default: 1.78,
  superpink: 0.65,
  festive: 0.32,
};

/** Loudness trims, set by measuring each render against the mix (see scripts/measure-audio.cjs). */
export const LEVEL = {
  pop: 0.54,
  boom: 0.55,
  chip: 0.32,
  shipHit: 0.7,
  shield: 0.65,
  bombLaunch: 0.8,
  bombTick: 0.6,
  bombBurst: 0.84,
  dryFire: 1.2,
  lowAmmo: 0.3,
  ammo: 1.9,
  gameOver: 0.73,
  waveClear: 0.77,
  newBest: 0.79,
  darkThump: 0.18,
  darkKnock: 1.3,
  laserTop: 0.16,
  kickClick: 0.3,
  kickTok: 0.38,
  bassBite: 1.6,
  bossBlast: 1.6,
  bossDown: 1,
} as const;

type Ctx = BaseAudioContext;
type Dest = AudioNode;

let random: () => number = Math.random;
/** Analysis and native renders pass a seeded generator so every run makes the same audio. */
export function setRandom(next: () => number): void {
  random = next;
}

const noiseCache = new WeakMap<Ctx, AudioBuffer>();
function noiseBuffer(ctx: Ctx): AudioBuffer {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    const length = Math.floor(ctx.sampleRate * 2);
    buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = random() * 2 - 1;
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

interface Voice {
  ctx: Ctx;
  /** Where this sound's parts meet: its level gain, or `dest` itself at level 1. */
  out: AudioNode;
  keep<T extends AudioNode>(node: T): T;
  source<T extends AudioScheduledSourceNode>(node: T, end: number): T;
  /** Disconnect every node of this sound when its longest source ends. */
  done(): void;
  /** Disconnect every node of this sound now. */
  release(): void;
}

/**
 * One sound's nodes, gathered so all of them are released together. At level 1 there is
 * no level gain: music schedules hundreds of notes, and every node costs the audio thread.
 */
function voice(ctx: Ctx, dest: Dest, level: number): Voice {
  const nodes: AudioNode[] = [];
  let out: AudioNode = dest;
  if (level !== 1) {
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(dest);
    nodes.push(gain);
    out = gain;
  }
  let last: AudioScheduledSourceNode | null = null;
  let lastEnd = -1;
  const keep = <T extends AudioNode>(node: T): T => {
    nodes.push(node);
    return node;
  };
  return {
    ctx,
    out,
    keep,
    source(node, end) {
      keep(node);
      if (end >= lastEnd) {
        lastEnd = end;
        last = node;
      }
      return node;
    },
    done() {
      const final = last as AudioScheduledSourceNode | null;
      if (!final) return;
      final.onended = () => this.release();
    },
    release() {
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    },
  };
}

function noise(v: Voice, at: number, seconds: number): AudioBufferSourceNode {
  const src = v.ctx.createBufferSource();
  src.buffer = noiseBuffer(v.ctx);
  src.start(at, random() * Math.max(0, 1.9 - seconds), seconds + 0.02);
  return v.source(src, at + seconds + 0.02);
}

function osc(v: Voice, type: OscillatorType, from: number, to: number, at: number, seconds: number, glide = seconds): OscillatorNode {
  const o = v.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + glide);
  o.start(at);
  o.stop(at + seconds + 0.02);
  return v.source(o, at + seconds + 0.02);
}

function filter(v: Voice, type: BiquadFilterType, from: number, at: number, q = 0.7, to = from, seconds = 0): BiquadFilterNode {
  const f = v.keep(v.ctx.createBiquadFilter());
  f.type = type;
  f.frequency.setValueAtTime(from, at);
  if (to !== from) f.frequency.exponentialRampToValueAtTime(to, at + seconds);
  f.Q.setValueAtTime(q, at);
  return f;
}

/** Quick rise to `peak`, then an exponential fall that reaches silence at `end` seconds. */
function hit(v: Voice, dest: AudioNode, at: number, peak: number, end: number, attack = 0.002): GainNode {
  const g = v.keep(v.ctx.createGain());
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + end);
  g.connect(dest);
  return g;
}

/** Flat note with short fades, for beeps that should read as tones, not blips. */
function held(v: Voice, dest: AudioNode, at: number, peak: number, seconds: number, fade = 0.012): GainNode {
  const g = v.keep(v.ctx.createGain());
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.004);
  g.gain.setValueAtTime(peak, at + Math.max(0.005, seconds - fade));
  g.gain.linearRampToValueAtTime(0.0001, at + seconds);
  g.connect(dest);
  return g;
}

function chain(...nodes: AudioNode[]): void {
  for (let i = 0; i < nodes.length - 1; i += 1) nodes[i].connect(nodes[i + 1]);
}

function wiggle(): number {
  return 1 + (random() - 0.5) * 0.16;
}

/** The synth's classic tone: a pitch slide and an exponential fade, like arcade.ts tone(). */
function slideTone(v: Voice, type: OscillatorType, freq: number, slide: number, at: number, dur: number, gain: number): void {
  const o = osc(v, type, Math.max(40, freq), Math.max(40, freq * slide), at, dur);
  const g = v.keep(v.ctx.createGain());
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  chain(o, g, v.out);
}

/** A small enemy blowing up: a bright crack, a falling noise burst, and a round body. */
export function enemyPop(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.pop);
  const k = wiggle();
  chain(noise(v, at, 0.26), filter(v, 'bandpass', 3200 * k, at, 0.9, 420 * k, 0.24), hit(v, v.out, at, 1, 0.26));
  chain(osc(v, 'square', 520 * k, 110 * k, at, 0.17), filter(v, 'lowpass', 2400, at), hit(v, v.out, at, 0.42, 0.18));
  chain(noise(v, at, 0.016), filter(v, 'highpass', 3500, at), hit(v, v.out, at, 0.55, 0.014, 0.001));
  v.done();
}

/** Cruisers, battleships and carriers: longer and lower, with a second rumble. */
export function enemyBoom(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.boom);
  const k = wiggle();
  chain(noise(v, at, 0.62), filter(v, 'lowpass', 5200 * k, at, 0.8, 300, 0.55), hit(v, v.out, at, 1, 0.62, 0.003));
  chain(noise(v, at + 0.06, 0.6), filter(v, 'lowpass', 900, at + 0.06, 0.7, 150, 0.5), hit(v, v.out, at + 0.06, 0.7, 0.6, 0.01));
  chain(osc(v, 'sawtooth', 180 * k, 50, at, 0.5, 0.45), filter(v, 'lowpass', 1200, at), hit(v, v.out, at, 0.5, 0.5));
  chain(osc(v, 'square', 360 * k, 120, at, 0.24, 0.22), filter(v, 'lowpass', 2500, at), hit(v, v.out, at, 0.3, 0.25));
  chain(noise(v, at, 0.018), filter(v, 'highpass', 3000, at), hit(v, v.out, at, 0.5, 0.016, 0.001));
  v.done();
}

/** A bullet that lands without killing: a short metal tink. The engine rate-limits it. */
export function chip(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.chip);
  const k = wiggle();
  chain(osc(v, 'sine', 1700 * k, 1150 * k, at, 0.045, 0.03), hit(v, v.out, at, 0.55, 0.045, 0.001));
  chain(noise(v, at, 0.02), filter(v, 'bandpass', 4200 * k, at, 2.5), hit(v, v.out, at, 0.6, 0.02, 0.001));
  v.done();
}

/** Your ship takes a hit: a gritty crunch with a falling power-down whine, unlike any enemy kill. */
export function shipHit(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.shipHit);
  const grit = v.keep(ctx.createWaveShaper());
  grit.curve = softClipCurve(3);
  chain(noise(v, at, 0.6), grit, filter(v, 'lowpass', 6000, at, 0.8, 350, 0.55), hit(v, v.out, at, 0.5, 0.6));
  for (const cents of [-12, 12]) {
    const r = 2 ** (cents / 1200);
    chain(osc(v, 'sawtooth', 880 * r, 110 * r, at, 0.85, 0.8), filter(v, 'lowpass', 4000, at, 1.2, 1100, 0.8), hit(v, v.out, at, 0.5, 0.85, 0.006));
  }
  chain(osc(v, 'sine', 140, 45, at, 0.3, 0.25), hit(v, v.out, at, 0.7, 0.3, 0.003));
  v.done();
}

/** The shield soaks a hit: a glassy ring, a crackle, and a short drain downward. */
export function shieldHit(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.shield);
  const partials: ReadonlyArray<readonly [number, number, number]> = [
    [1250, 0.32, 0.5],
    [1887, 0.22, 0.4],
    [2775, 0.14, 0.3],
    [3610, 0.09, 0.22],
  ];
  for (const [freq, peak, end] of partials) chain(osc(v, 'sine', freq, freq, at, end), hit(v, v.out, at, peak, end, 0.002));
  chain(noise(v, at, 0.12), filter(v, 'highpass', 2500, at), hit(v, v.out, at, 0.35, 0.12, 0.001));
  chain(osc(v, 'triangle', 1400, 380, at, 0.32, 0.3), hit(v, v.out, at, 0.18, 0.32, 0.004));
  v.done();
}

/** The bomb leaves the ship: a low thunk and a rising whoosh. */
export function bombLaunch(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.bombLaunch);
  chain(osc(v, 'square', 330, 165, at, 0.12, 0.09), filter(v, 'lowpass', 2200, at), hit(v, v.out, at, 0.45, 0.12));
  chain(noise(v, at, 0.26), filter(v, 'bandpass', 700, at, 1.2, 2600, 0.22), hit(v, v.out, at, 0.4, 0.26, 0.04));
  v.done();
}

/** Pitches of the three fuse ticks, climbing so the burst feels due. */
export const BOMB_TICK_HZ = [1175, 1319, 1568] as const;

/** One fuse tick. `n` = 0, 1, 2. */
export function bombTick(ctx: Ctx, dest: Dest, at: number, n = 0): void {
  const v = voice(ctx, dest, LEVEL.bombTick);
  const freq = BOMB_TICK_HZ[Math.max(0, Math.min(2, Math.floor(n)))];
  chain(osc(v, 'square', freq, freq, at, 0.06), filter(v, 'lowpass', 5000, at), hit(v, v.out, at, 0.5, 0.06, 0.001));
  chain(osc(v, 'sine', freq * 2, freq * 2, at, 0.05), hit(v, v.out, at, 0.25, 0.05, 0.001));
  v.done();
}

/** The bomb goes off: the biggest blast in the game. */
export function bombBurst(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.bombBurst);
  chain(noise(v, at, 1.2), filter(v, 'lowpass', 6000, at, 0.8, 180, 1.1), hit(v, v.out, at, 1, 1.2, 0.003));
  chain(noise(v, at + 0.05, 1.1), filter(v, 'lowpass', 700, at + 0.05, 0.7, 90, 1), hit(v, v.out, at + 0.05, 0.7, 1.1, 0.01));
  chain(osc(v, 'sawtooth', 140, 38, at, 0.9, 0.8), filter(v, 'lowpass', 1000, at), hit(v, v.out, at, 0.55, 0.9));
  chain(osc(v, 'square', 300, 80, at, 0.36, 0.3), filter(v, 'lowpass', 2200, at), hit(v, v.out, at, 0.35, 0.35));
  chain(noise(v, at, 0.02), filter(v, 'highpass', 2800, at), hit(v, v.out, at, 0.6, 0.018, 0.001));
  v.done();
}

/** Fire held with no ammo: a dry click-clack. The simulation spaces these about four a second. */
export function dryFire(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.dryFire);
  chain(noise(v, at, 0.008), filter(v, 'bandpass', 2800, at, 3), hit(v, v.out, at, 1, 0.008, 0.0005));
  chain(osc(v, 'square', 950, 950, at, 0.008), hit(v, v.out, at, 0.25, 0.008, 0.0005));
  chain(noise(v, at + 0.03, 0.01), filter(v, 'bandpass', 1900, at + 0.03, 3), hit(v, v.out, at + 0.03, 0.9, 0.01, 0.0005));
  v.done();
}

/** Ammo drops under LOW_AMMO: two falling beeps, once. */
export function lowAmmo(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.lowAmmo);
  const lp = filter(v, 'lowpass', 3500, at);
  lp.connect(v.out);
  chain(osc(v, 'square', 1046.5, 1046.5, at, 0.07), held(v, lp, at, 0.5, 0.07));
  chain(osc(v, 'square', 784, 784, at + 0.11, 0.09), held(v, lp, at + 0.11, 0.5, 0.09));
  v.done();
}

/** Ammo box: a reload click, a slide, a second click and a small up-chirp. Power-ups keep their own sound. */
export function ammoPickup(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.ammo);
  chain(noise(v, at, 0.012), filter(v, 'bandpass', 3200, at, 2), hit(v, v.out, at, 0.6, 0.012, 0.0005));
  chain(noise(v, at + 0.015, 0.09), filter(v, 'bandpass', 1400, at + 0.015, 1.5, 3000, 0.07), hit(v, v.out, at + 0.015, 0.3, 0.09, 0.02));
  chain(noise(v, at + 0.1, 0.015), filter(v, 'bandpass', 1800, at + 0.1, 2), hit(v, v.out, at + 0.1, 0.7, 0.015, 0.0005));
  chain(osc(v, 'square', 380, 380, at + 0.1, 0.012), hit(v, v.out, at + 0.1, 0.3, 0.012, 0.0005));
  chain(osc(v, 'square', 660, 990, at + 0.12, 0.09, 0.06), filter(v, 'lowpass', 3000, at + 0.12), hit(v, v.out, at + 0.12, 0.22, 0.09));
  chain(osc(v, 'triangle', 990, 990, at + 0.18, 0.08), hit(v, v.out, at + 0.18, 0.2, 0.08));
  v.done();
}

/** Game over: a falling minor line that sags on its last note. */
export function gameOver(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.gameOver);
  const notes: ReadonlyArray<readonly [number, number, number]> = [
    [392, 0, 0.18],
    [311.1, 0.2, 0.18],
    [261.6, 0.4, 0.2],
    [196, 0.62, 1.1],
  ];
  for (const [freq, start, seconds] of notes) {
    const t = at + start;
    const lp = filter(v, 'lowpass', 2600, t, 1, 900, seconds);
    const g = v.keep(ctx.createGain());
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.42, t + 0.008);
    g.gain.setValueAtTime(0.42, t + seconds * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    chain(lp, g, v.out);
    const last = start > 0.5;
    for (const cents of [-6, 6]) {
      const f = freq * 2 ** (cents / 1200);
      const o = osc(v, 'sawtooth', f, f, t, seconds);
      if (last) {
        o.frequency.setValueAtTime(f, t + 0.45);
        o.frequency.exponentialRampToValueAtTime(f / 2 ** (1 / 12), t + seconds);
        const lfo = v.source(ctx.createOscillator(), t + seconds + 0.02);
        const depth = v.keep(ctx.createGain());
        lfo.frequency.setValueAtTime(5.5, t);
        depth.gain.setValueAtTime(f * 0.009, t);
        chain(lfo, depth);
        depth.connect(o.frequency);
        lfo.start(t);
        lfo.stop(t + seconds + 0.02);
      }
      o.connect(lp);
    }
    chain(osc(v, 'triangle', freq / 2, freq / 2, t, seconds), hit(v, lp, t, 0.5, seconds, 0.008));
  }
  v.done();
}

/** Wave cleared: two quick bright chords. */
export function waveClear(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.waveClear);
  const lp = filter(v, 'lowpass', 4500, at);
  lp.connect(v.out);
  const notes: ReadonlyArray<readonly [number, number, number, OscillatorType]> = [
    [523.3, 0, 0.09, 'square'],
    [659.3, 0, 0.09, 'triangle'],
    [784, 0.1, 0.35, 'square'],
    [1046.5, 0.1, 0.35, 'triangle'],
  ];
  for (const [freq, start, seconds, type] of notes) {
    chain(osc(v, type, freq, freq, at + start, seconds), hit(v, lp, at + start, type === 'square' ? 0.28 : 0.4, seconds, 0.004));
  }
  chain(noise(v, at + 0.1, 0.25), filter(v, 'highpass', 6000, at + 0.1), hit(v, v.out, at + 0.1, 0.08, 0.25, 0.01));
  v.done();
}

/** New best score or a new medal: a climbing arpeggio that lands on a sparkle. */
export function newBest(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.newBest);
  const lp = filter(v, 'lowpass', 4000, at);
  lp.connect(v.out);
  [523.3, 659.3, 784, 1046.5, 1318.5].forEach((freq, i) => {
    const t = at + i * 0.065;
    chain(osc(v, 'square', freq, freq, t, 0.18), hit(v, lp, t, 0.3, 0.18, 0.003));
  });
  const t = at + 0.33;
  const sparkle: ReadonlyArray<readonly [number, number, number]> = [
    [2093, 0.7, 0.3],
    [3136, 0.5, 0.18],
    [4186, 0.35, 0.1],
  ];
  for (const [freq, end, peak] of sparkle) chain(osc(v, 'sine', freq, freq, t, end), hit(v, v.out, t, peak, end, 0.003));
  chain(noise(v, t, 0.4), filter(v, 'highpass', 6000, t), hit(v, v.out, t, 0.12, 0.4, 0.01));
  v.done();
}

/**
 * The mid knock on MegaDark's shot. The deep thump itself (arcade.ts playThump, at
 * LEVEL.darkThump) sits under 250 Hz, which a phone speaker barely plays; this short
 * square knock and noise tick carry the shot there.
 */
export function darkKnock(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.darkKnock);
  chain(osc(v, 'square', 620, 300, at, 0.055, 0.035), filter(v, 'lowpass', 2000, at), hit(v, v.out, at, 0.35, 0.055, 0.001));
  chain(noise(v, at, 0.014), filter(v, 'bandpass', 1500, at, 1.2), hit(v, v.out, at, 0.4, 0.014, 0.0005));
  v.done();
}

/** MegaDark's whole shot in one call (thump plus knock), for renders and tests. The game uses playThump + darkKnock. */
export function darkShot(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, 1);
  const shot = DEEP_THUMP;
  const frames = 96;
  const { freq, fund, harm } = sampleThump(shot, frames);
  const fundamental = osc(v, 'sine', freq[0], freq[0], at, shot.dur);
  const overtone = osc(v, 'sine', freq[0] * 2, freq[0] * 2, at, shot.dur);
  const fundGain = v.keep(ctx.createGain());
  const harmGain = v.keep(ctx.createGain());
  const shaper = v.keep(ctx.createWaveShaper());
  const thump = v.keep(ctx.createGain());
  shaper.curve = softClipCurve(shot.drive);
  shaper.oversample = '2x';
  thump.gain.value = LEVEL.darkThump;
  fundGain.gain.setValueAtTime(fund[0], at);
  harmGain.gain.setValueAtTime(harm[0], at);
  for (let i = 1; i < frames; i += 1) {
    const t = at + (i / (frames - 1)) * shot.dur;
    fundamental.frequency.linearRampToValueAtTime(freq[i], t);
    overtone.frequency.linearRampToValueAtTime(freq[i] * 2, t);
    fundGain.gain.linearRampToValueAtTime(fund[i], t);
    harmGain.gain.linearRampToValueAtTime(harm[i], t);
  }
  chain(fundamental, fundGain, shaper);
  chain(overtone, harmGain, shaper);
  chain(shaper, thump, v.out);
  v.done();
  darkKnock(ctx, dest, at);
}

export interface LaserTop {
  /** Gain the beam ramps when it is suspended and resumed. */
  gate: GainNode;
  /** Fade out over `tail` seconds from `when`, falling an octave like the hum. */
  stop(when: number, tail: number): void;
}

/**
 * A top layer for the laser beam. The beam hum sits at 61 to 185 Hz, which a phone barely
 * plays; this adds a buzzing band around 1 kHz with the same 14 Hz flutter.
 */
export function laserTop(ctx: Ctx, dest: Dest, at: number): LaserTop {
  const v = voice(ctx, dest, LEVEL.laserTop);
  const gate = v.keep(ctx.createGain());
  gate.gain.setValueAtTime(1, at);
  const swell = v.keep(ctx.createGain());
  swell.gain.setValueAtTime(0.0001, at);
  swell.gain.exponentialRampToValueAtTime(1, at + 0.3);
  const flutter = v.keep(ctx.createGain());
  flutter.gain.setValueAtTime(0.75, at);
  const band = filter(v, 'bandpass', 1100, at, 1.2);
  chain(band, flutter, swell, gate, v.out);
  const oscs: OscillatorNode[] = [];
  const parts: ReadonlyArray<readonly [number, OscillatorType]> = [
    [276, 'sawtooth'],
    [368.5, 'sawtooth'],
    [552.8, 'square'],
  ];
  for (const [freq, type] of parts) {
    const o = v.keep(ctx.createOscillator());
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    o.connect(band);
    o.start(at);
    oscs.push(o);
  }
  const lfo = v.keep(ctx.createOscillator());
  const depth = v.keep(ctx.createGain());
  lfo.frequency.setValueAtTime(14, at);
  depth.gain.setValueAtTime(0.25, at);
  lfo.connect(depth);
  depth.connect(flutter.gain);
  lfo.start(at);
  let stopped = false;
  return {
    gate,
    stop(when, tail) {
      if (stopped) return;
      stopped = true;
      const end = when + Math.max(0.03, tail);
      try {
        swell.gain.cancelScheduledValues(when);
        swell.gain.setValueAtTime(Math.max(0.0001, swell.gain.value), when);
        swell.gain.exponentialRampToValueAtTime(0.0001, end);
        for (const o of oscs) {
          o.frequency.cancelScheduledValues(when);
          o.frequency.setValueAtTime(o.frequency.value, when);
          o.frequency.exponentialRampToValueAtTime(o.frequency.value * 0.5, end);
          o.stop(end + 0.02);
        }
        lfo.stop(end + 0.02);
      } catch {
        // A closed context: nothing left to fade.
      }
      oscs[0].onended = () => v.release();
    },
  };
}

/**
 * One blast in a boss's death chain. The synth's old low boom stays for weight; a falling
 * noise crunch and a square growl carry it on a phone.
 */
export function bossBlast(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.bossBlast);
  const k = wiggle();
  slideTone(v, 'sawtooth', 140 * k, 0.25, at, 0.28, 0.55);
  slideTone(v, 'triangle', 70 * k, 0.3, at, 0.36, 0.4);
  chain(noise(v, at, 0.5), filter(v, 'lowpass', 4200 * k, at, 0.8, 260, 0.45), hit(v, v.out, at, 0.9, 0.5, 0.003));
  chain(osc(v, 'square', 330 * k, 100 * k, at, 0.24, 0.22), filter(v, 'lowpass', 2200, at), hit(v, v.out, at, 0.3, 0.24));
  chain(noise(v, at, 0.016), filter(v, 'highpass', 3000, at), hit(v, v.out, at, 0.45, 0.015, 0.001));
  v.done();
}

/**
 * A boss going down, under the win chime: the old long low boom, plus a roar that sweeps
 * down from 3.5 kHz and two late crackles, so a phone hears the wreck fall apart.
 */
export function bossDown(ctx: Ctx, dest: Dest, at: number): void {
  const v = voice(ctx, dest, LEVEL.bossDown);
  slideTone(v, 'sawtooth', 150, 0.18, at, 0.75, 0.42);
  slideTone(v, 'sine', 70, 0.4, at, 1.1, 0.85);
  slideTone(v, 'triangle', 46, 0.6, at, 1.3, 0.55);
  chain(noise(v, at, 1.5), filter(v, 'lowpass', 3500, at, 0.7, 160, 1.4), hit(v, v.out, at, 0.85, 1.5, 0.004));
  chain(osc(v, 'sawtooth', 240, 60, at, 0.9, 0.85), filter(v, 'lowpass', 1400, at, 0.9, 500, 0.8), hit(v, v.out, at, 0.3, 0.9, 0.006));
  for (const [delay, center] of [
    [0.16, 1800],
    [0.38, 1200],
  ] as const) {
    chain(noise(v, at + delay, 0.18), filter(v, 'bandpass', center, at + delay, 1.1), hit(v, v.out, at + delay, 0.5, 0.18, 0.002));
  }
  v.done();
}

/* ---------- music voices (on the music bus) ---------- */

/** A plain synth note for the music: square, saw, triangle or sine, with an exponential fade. */
export function musicTone(ctx: Ctx, dest: Dest, at: number, freq: number, dur: number, type: OscillatorType, gain: number): void {
  const v = voice(ctx, dest, 1);
  const o = osc(v, type, Math.max(40, freq), Math.max(40, freq), at, dur);
  const g = v.keep(ctx.createGain());
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  chain(o, g, v.out);
  v.done();
}

/**
 * A melody note: quick attack, a short fall to a held level, a soft release, and a little
 * vibrato on long notes. Square and saw leads go through a low-pass so they sing, not buzz.
 */
export function musicLead(ctx: Ctx, dest: Dest, at: number, freq: number, dur: number, type: OscillatorType, gain: number): void {
  const v = voice(ctx, dest, 1);
  const o = osc(v, type, freq, freq, at, dur);
  if (dur > 0.45) {
    const lfo = v.source(ctx.createOscillator(), at + dur + 0.02);
    const depth = v.keep(ctx.createGain());
    lfo.frequency.setValueAtTime(5.2, at);
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(freq * 0.006, at + Math.min(0.5, dur * 0.6));
    lfo.connect(depth);
    depth.connect(o.frequency);
    lfo.start(at);
    lfo.stop(at + dur + 0.02);
  }
  const g = v.keep(ctx.createGain());
  const release = Math.min(0.12, dur * 0.4);
  const settle = Math.min(0.18, Math.max(0.01, dur - release - 0.005));
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.006);
  g.gain.exponentialRampToValueAtTime(gain * 0.62, at + 0.006 + settle);
  g.gain.setValueAtTime(gain * 0.62, at + Math.max(0.006 + settle, dur - release));
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  if (type === 'square' || type === 'sawtooth') {
    const lp = filter(v, 'lowpass', Math.min(7000, Math.max(2200, freq * 7)), at, 0.6);
    chain(o, lp, g, v.out);
  } else chain(o, g, v.out);
  v.done();
}

/**
 * Bass with bite: the low note for depth, plus a driven sawtooth band-passed into the
 * 300 to 900 Hz range whose overtones carry the bass line on a phone.
 */
export function musicBass(ctx: Ctx, dest: Dest, at: number, freq: number, dur: number, type: OscillatorType, gain: number): void {
  musicTone(ctx, dest, at, freq, dur, type, gain);
  const v = voice(ctx, dest, 1);
  const o = osc(v, 'sawtooth', freq, freq, at, dur);
  const drive = v.keep(ctx.createWaveShaper());
  drive.curve = biteCurve();
  // Fixed filters: a swept filter recomputes its coefficients every sample.
  const band = filter(v, 'bandpass', 520, at, 0.8);
  const lp = filter(v, 'lowpass', 1100, at, 0.7);
  chain(o, drive, band, lp, hit(v, v.out, at, gain * LEVEL.bassBite, dur, 0.004));
  v.done();
}

let bite: Float32Array<ArrayBuffer> | null = null;
function biteCurve(): Float32Array<ArrayBuffer> {
  bite ??= softClipCurve(2.5);
  return bite;
}

/** The kick: a sine drop for weight, a 520 to 260 Hz "tok" and a click a phone can play. */
export function musicKick(ctx: Ctx, dest: Dest, at: number, level = 1): void {
  const v = voice(ctx, dest, level);
  const body = osc(v, 'sine', 130, 42, at, 0.23, 0.12);
  const g = v.keep(ctx.createGain());
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.75, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
  chain(body, g, v.out);
  chain(osc(v, 'triangle', 520, 260, at, 0.05, 0.03), hit(v, v.out, at, LEVEL.kickTok, 0.05, 0.001));
  chain(noise(v, at, 0.012), filter(v, 'bandpass', 3000, at, 0.8), hit(v, v.out, at, LEVEL.kickClick, 0.012, 0.0005));
  v.done();
}

/** A short high-passed noise tick. */
export function musicHat(ctx: Ctx, dest: Dest, at: number, level = 0.12, seconds = 0.045): void {
  const v = voice(ctx, dest, 1);
  const n = noise(v, at, seconds);
  const hp = filter(v, 'highpass', 7000, at);
  const g = v.keep(ctx.createGain());
  g.gain.setValueAtTime(level, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  chain(n, hp, g, v.out);
  v.done();
}

/** A snare: a noise burst through a 1.8 kHz band, with a short 190 Hz body. */
export function musicSnare(ctx: Ctx, dest: Dest, at: number, level = 0.3): void {
  const v = voice(ctx, dest, level);
  chain(noise(v, at, 0.16), filter(v, 'bandpass', 1800, at, 0.9), hit(v, v.out, at, 0.8, 0.16, 0.001));
  chain(noise(v, at, 0.08), filter(v, 'highpass', 5000, at), hit(v, v.out, at, 0.4, 0.08, 0.001));
  chain(osc(v, 'triangle', 190, 150, at, 0.08, 0.06), hit(v, v.out, at, 0.5, 0.08, 0.002));
  v.done();
}

/** A held chord for the pad: all its tones through one filter and one envelope. */
export function musicPadChord(ctx: Ctx, dest: Dest, at: number, freqs: readonly number[], dur: number, type: OscillatorType, gain: number, attack = 0.08): void {
  if (freqs.length === 0) return;
  const v = voice(ctx, dest, 1);
  const lp = filter(v, 'lowpass', Math.min(5000, Math.min(...freqs) * 6), at, 0.5);
  const g = v.keep(ctx.createGain());
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(gain, at + Math.min(attack, dur * 0.5));
  g.gain.setValueAtTime(gain, at + Math.max(attack, dur * 0.6));
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  for (const freq of freqs) osc(v, type, freq, freq, at, dur).connect(lp);
  chain(lp, g, v.out);
  v.done();
}

/** A soft held chord tone with a slow attack, for pads and bells under the melody. */
export function musicPad(ctx: Ctx, dest: Dest, at: number, freq: number, dur: number, type: OscillatorType, gain: number, attack = 0.08): void {
  const v = voice(ctx, dest, 1);
  const o = osc(v, type, freq, freq, at, dur);
  const lp = filter(v, 'lowpass', Math.min(5000, freq * 6), at, 0.5);
  const g = v.keep(ctx.createGain());
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(gain, at + Math.min(attack, dur * 0.5));
  g.gain.setValueAtTime(gain, at + Math.max(attack, dur * 0.6));
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  chain(o, lp, g, v.out);
  v.done();
}
