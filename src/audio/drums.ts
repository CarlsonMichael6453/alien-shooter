/**
 * The music's drums as samples, computed once per audio context. A kick built from
 * oscillators and filters costs eight audio nodes every beat; a sample costs two. The
 * numbers follow sfx.ts musicKick / musicSnare / musicHat, which stay as the reference.
 * Pure functions of the sample rate, so `npm test` covers them.
 */
import { LEVEL } from './sfx';

/** mulberry32: the same noise every time, so every render of the drums matches. */
function noise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

type Kind = 'lowpass' | 'highpass' | 'bandpass';

/** A Web Audio BiquadFilterNode, sample by sample (Audio EQ Cookbook, as the spec uses). */
function biquad(kind: Kind, freq: number, q: number, sr: number): (x: number) => number {
  const w0 = (2 * Math.PI * freq) / sr;
  const cos = Math.cos(w0);
  // Web Audio reads Q in dB for low- and high-pass, as plain Q for band-pass.
  const alpha = kind === 'bandpass' ? Math.sin(w0) / (2 * q) : Math.sin(w0) / (2 * 10 ** (q / 20));
  let b0: number;
  let b1: number;
  let b2: number;
  if (kind === 'lowpass') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
  else if (kind === 'highpass') [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  else [b0, b1, b2] = [alpha, 0, -alpha];
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** Web Audio's exponential ramp: from `from` at t0 to `to` at t1. */
function ramp(from: number, to: number, t0: number, t1: number, t: number): number {
  if (t <= t0) return from;
  if (t >= t1) return to;
  return from * (to / from) ** ((t - t0) / (t1 - t0));
}

/** The sfx.ts `hit` envelope: up to `peak` in `attack`, down to silence at `end`. */
function hitLevel(peak: number, end: number, attack: number, t: number): number {
  if (t < attack) return ramp(0.0001, peak, 0, attack, t);
  return ramp(peak, 0.0001, attack, end, t);
}

/** A swept oscillator: exponential glide from `from` to `to` over `glide` seconds. */
function sweep(shape: 'sine' | 'triangle', from: number, to: number, glide: number, sr: number): (t: number) => number {
  let phase = 0;
  return (t) => {
    const freq = ramp(from, to, 0, glide, t);
    const value = shape === 'sine' ? Math.sin(2 * Math.PI * phase) : 1 - 4 * Math.abs(phase - 0.5);
    phase = (phase + freq / sr) % 1;
    return value;
  };
}

/** musicKick at level 1: a sine drop, a 520 to 260 Hz tok, and a band-passed click. */
export function kickSamples(sr: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(0.25 * sr));
  const body = sweep('sine', 130, 42, 0.12, sr);
  const tok = sweep('triangle', 520, 260, 0.03, sr);
  const click = biquad('bandpass', 3000, 0.8, sr);
  const rand = noise(11);
  for (let i = 0; i < out.length; i += 1) {
    const t = i / sr;
    const bodyGain = t < 0.004 ? ramp(0.0001, 0.75, 0, 0.004, t) : ramp(0.75, 0.001, 0.004, 0.22, t);
    let x = body(t) * bodyGain;
    if (t < 0.07) x += tok(t) * hitLevel(LEVEL.kickTok, 0.05, 0.001, t);
    const n = click(rand());
    if (t < 0.032) x += n * hitLevel(LEVEL.kickClick, 0.012, 0.0005, t);
    out[i] = x;
  }
  return out;
}

/** musicSnare at level 1: band-passed and high-passed noise with a short 190 Hz body. */
export function snareSamples(sr: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(0.18 * sr));
  const band = biquad('bandpass', 1800, 0.9, sr);
  const air = biquad('highpass', 5000, 0.7, sr);
  const body = sweep('triangle', 190, 150, 0.06, sr);
  const a = noise(23);
  const b = noise(37);
  for (let i = 0; i < out.length; i += 1) {
    const t = i / sr;
    let x = band(a()) * hitLevel(0.8, 0.16, 0.001, t);
    x += air(b()) * (t < 0.1 ? hitLevel(0.4, 0.08, 0.001, t) : 0);
    x += t < 0.1 ? body(t) * hitLevel(0.5, 0.08, 0.002, t) : 0;
    out[i] = x;
  }
  return out;
}

/** musicHat: high-passed noise falling from `level` to silence over `seconds`. */
export function hatSamples(sr: number, seconds: number, level = 0.12, seed = 41): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil((seconds + 0.01) * sr));
  const air = biquad('highpass', 7000, 0.7, sr);
  const rand = noise(seed);
  for (let i = 0; i < out.length; i += 1) {
    const t = i / sr;
    out[i] = air(rand()) * ramp(level, 0.001, 0, seconds, t);
  }
  return out;
}

export interface DrumKit {
  kick: AudioBuffer;
  snare: AudioBuffer;
  /** At level 0.12, like musicHat's default. */
  hat: AudioBuffer;
  openHat: AudioBuffer;
  /** At level 0.1. */
  crash: AudioBuffer;
}

const kits = new WeakMap<BaseAudioContext, DrumKit>();

function buffer(ctx: BaseAudioContext, samples: Float32Array<ArrayBuffer>): AudioBuffer {
  const out = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  out.getChannelData(0).set(samples);
  return out;
}

/** This context's drum samples, made on first use (a few milliseconds). */
export function drumKit(ctx: BaseAudioContext): DrumKit {
  let kit = kits.get(ctx);
  if (!kit) {
    const sr = ctx.sampleRate;
    kit = {
      kick: buffer(ctx, kickSamples(sr)),
      snare: buffer(ctx, snareSamples(sr)),
      hat: buffer(ctx, hatSamples(sr, 0.045)),
      openHat: buffer(ctx, hatSamples(sr, 0.22, 0.12, 43)),
      crash: buffer(ctx, hatSamples(sr, 1.1, 0.1, 47)),
    };
    kits.set(ctx, kit);
  }
  return kit;
}

/** One drum hit: a buffer and a gain, released when it ends. */
export function playDrum(ctx: BaseAudioContext, dest: AudioNode, sample: AudioBuffer, at: number, level: number): void {
  const source = ctx.createBufferSource();
  source.buffer = sample;
  const gain = ctx.createGain();
  gain.gain.value = level;
  source.connect(gain);
  gain.connect(dest);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start(at);
}
