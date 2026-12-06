import type { Painter } from '../render/painter';
import type { GameState } from './types';
import type { TierId } from '../leaderboard/dailyStreak';

/**
 * Streak trails: looks-only engine trails painted behind the player's ship.
 *
 * Nothing here reads or changes the simulation. Each trail is a stack of soft, translucent
 * layers (a wide glow, a body, a bright core) so the colour melts together like airbrushed
 * paint rather than reading as flat shapes, with embers, sparks, lightning or afterimages
 * on the longer streaks. A trail costs at most about 90 draw calls a frame.
 */

export type TrailId = TierId;

export interface TrailHistory {
  /** Ship position `lag` seconds ago (clamped to the oldest sample). */
  at(lag: number): { x: number; y: number };
}

interface Sample {
  t: number;
  x: number;
  y: number;
}

const HISTORY_SECONDS = 0.7;
const SAMPLE_GAP = 0.02;
const tracks = new WeakMap<GameState, Sample[]>();

/** Remembers where the ship has been for the last moments, so the trail can bend behind it. */
export function trackShip(state: GameState): TrailHistory {
  let samples = tracks.get(state);
  if (!samples) {
    samples = [];
    tracks.set(state, samples);
  }
  const last = samples[samples.length - 1];
  if (last && state.time < last.t - 0.5) samples.length = 0; // a restart rewinds the clock
  const tail = samples[samples.length - 1];
  if (!tail || state.time - tail.t >= SAMPLE_GAP) {
    samples.push({ t: state.time, x: state.shipX, y: state.shipY });
    while (samples.length > 2 && samples[0].t < state.time - HISTORY_SECONDS) samples.shift();
  } else {
    tail.x = state.shipX;
    tail.y = state.shipY;
  }
  return historyOf(samples, state.time);
}

export function historyOf(samples: readonly Sample[], now: number): TrailHistory {
  return {
    at(lag) {
      if (samples.length === 0) return { x: 0, y: 0 };
      const want = now - Math.max(0, lag);
      if (want >= samples[samples.length - 1].t) return samples[samples.length - 1];
      for (let i = samples.length - 1; i > 0; i -= 1) {
        const a = samples[i - 1];
        const b = samples[i];
        if (want >= a.t) {
          const k = b.t === a.t ? 1 : (want - a.t) / (b.t - a.t);
          return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
        }
      }
      return samples[0];
    },
  };
}

type Pt = readonly [number, number];

function rgba(rgb: string, alpha: number): string {
  return `rgba(${rgb},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function frac(value: number): number {
  return value - Math.floor(value);
}

/** Small stable hash to 0..1, so embers and sparks do not need a random stream. */
function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Soft blob: a few nested ellipses, strongest in the middle. */
function glow(p: Painter, x: number, y: number, rx: number, ry: number, rgb: string, alpha: number, layers = 4): void {
  for (let i = 0; i < layers; i += 1) {
    const k = 1 - i / layers;
    p.fillEllipse(x, y, rx * (0.35 + 0.65 * k), ry * (0.35 + 0.65 * k), rgba(rgb, alpha * (0.35 + 0.65 * (1 - k)) / layers * 1.6));
  }
}

interface Ctx {
  p: Painter;
  x: number;
  y: number;
  time: number;
  hist: TrailHistory;
}

/** Where the trail's centre line sits at `s` (0 at the engine, 1 at the tip). */
function axis(c: Ctx, s: number, length: number): { x: number; y: number } {
  const base = c.hist.at(s * 0.32);
  return { x: base.x, y: c.y + 15 + s * length + (base.y - c.y) * 0.9 };
}

/** A tapered ribbon along the axis. `wave` bends the centre line (used by the ribbons). */
function ribbonPath(
  c: Ctx,
  length: number,
  width: number,
  taper: number,
  jitter: number,
  wave: ((s: number) => number) | undefined,
  segments: number,
): Pt[] {
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const s = i / segments;
    const a = axis(c, s, length);
    const flick = 1 + Math.sin(c.time * 22 + s * 9 + width) * jitter * (0.4 + s);
    const w = Math.max(0.15, width * Math.pow(1 - s, taper) * flick);
    const cx = a.x + (wave ? wave(s) : 0);
    left.push([cx - w, a.y]);
    right.push([cx + w, a.y]);
  }
  return [...left, ...right.reverse()];
}

/**
 * A soft-edged ribbon: several nested copies, each narrower and shorter than the last, so the
 * colour fades out toward the edges and the tip like an airbrushed stroke. `alpha` is the
 * opacity at the centre; the layers are weighted so they add up to it.
 */
function soft(
  c: Ctx,
  length: number,
  width: number,
  rgb: string,
  alpha: number,
  taper: number,
  jitter: number,
  wave?: (s: number) => number,
  segments = 9,
  layers = 4,
): void {
  const each = 1 - Math.pow(1 - alpha, 1 / layers);
  for (let i = 0; i < layers; i += 1) {
    const k = 1 - (i / layers) * 0.72;
    c.p.fillPolygon(ribbonPath(c, length * (1 - (i / layers) * 0.22), width * k, taper, jitter, wave, segments), rgba(rgb, each));
  }
}

function embers(c: Ctx, count: number, rgbs: readonly string[], spread: number, reach: number, size: number, speed: number, seed: number): void {
  for (let j = 0; j < count; j += 1) {
    const phase = frac(c.time * speed + hash01(seed + j) );
    const a = axis(c, phase * 0.9, reach);
    const drift = (hash01(seed * 3 + j) - 0.5) * 2 * spread * (0.25 + phase);
    const sway = Math.sin(c.time * 5 + j * 2.1) * spread * 0.25 * phase;
    const r = size * (1 - phase * 0.75) * (0.7 + hash01(seed + j * 5) * 0.6);
    const alpha = (1 - phase) * 0.95;
    const rgb = rgbs[j % rgbs.length];
    c.p.fillCircle(a.x + drift + sway, a.y, r * 1.9, rgba(rgb, alpha * 0.28));
    c.p.fillCircle(a.x + drift + sway, a.y, r, rgba(rgb, alpha));
  }
}

function emberWisp(c: Ctx): void {
  const L = 64;
  const head = axis(c, 0, L);
  glow(c.p, head.x, head.y + 8, 17, 20, '255,110,30', 0.55);
  soft(c, L, 12, '255,80,20', 0.4, 0.85, 0.22);
  soft(c, L * 0.8, 8, '255,150,50', 0.6, 0.95, 0.26);
  soft(c, L * 0.55, 4.6, '255,225,150', 0.9, 1.05, 0.3);
  embers(c, 8, ['255,150,60', '255,205,110', '255,100,40'], 18, 96, 3, 0.8, 11);
}

function blueComet(c: Ctx): void {
  const L = 118;
  const head = axis(c, 0, L);
  glow(c.p, head.x, head.y + 6, 20, 22, '80,160,255', 0.65);
  soft(c, L, 17, '50,110,255', 0.38, 0.8, 0.12);
  soft(c, L * 0.88, 11, '110,200,255', 0.62, 0.9, 0.16);
  soft(c, L * 0.64, 6.4, '205,242,255', 0.9, 1, 0.2);
  soft(c, L * 0.4, 2.6, '255,255,255', 1, 1.1, 0.25, undefined, 8, 2);
  embers(c, 9, ['170,225,255', '255,255,255', '110,170,255'], 24, 124, 2.4, 0.7, 23);
}

function plasmaRibbon(c: Ctx): void {
  const L = 136;
  const head = axis(c, 0, L);
  glow(c.p, head.x, head.y + 6, 22, 22, '210,90,255', 0.6);
  const amp = 13;
  const phase = c.time * 9;
  const a = (s: number) => Math.sin(s * 8 - phase) * amp * (0.25 + s * 0.95);
  const b = (s: number) => -Math.sin(s * 8 - phase) * amp * (0.25 + s * 0.95);
  soft(c, L, 14, '170,60,255', 0.3, 0.7, 0.1, undefined, 8, 3);
  soft(c, L, 8.5, '255,60,205', 0.55, 0.8, 0.15, a, 14, 3);
  soft(c, L, 8.5, '60,225,255', 0.55, 0.8, 0.15, b, 14, 3);
  soft(c, L * 0.92, 3.4, '255,205,246', 0.95, 0.9, 0.2, a, 14, 2);
  soft(c, L * 0.92, 3.4, '210,250,255', 0.95, 0.9, 0.2, b, 14, 2);
  // Sparks thrown off the ribbons: a bright dot with a short streak behind it.
  for (let j = 0; j < 10; j += 1) {
    const ph = frac(c.time * 1.4 + hash01(40 + j));
    const t = axis(c, 0.08 + ph * 0.82, L);
    const side = hash01(60 + j) > 0.5 ? 1 : -1;
    const sx = t.x + side * (8 + ph * 34 * (0.5 + hash01(70 + j)));
    const alpha = 1 - ph;
    c.p.fillPolygon([[sx - 1.2, t.y + 1], [sx + 1.2, t.y + 1], [sx, t.y - 10]], rgba('255,240,255', alpha * 0.55));
    c.p.fillCircle(sx, t.y + 1, 3, rgba(j % 2 ? '255,110,225' : '110,240,255', alpha * 0.3));
    c.p.fillCircle(sx, t.y + 1, 1.8, rgba(j % 2 ? '255,170,240' : '170,250,255', alpha));
  }
}

function voidFire(c: Ctx): void {
  const L = 146;
  const head = axis(c, 0, L);
  glow(c.p, head.x, head.y + 8, 26, 24, '130,40,240', 0.55);
  // A violet rim first, so the black flame still reads against a dark sky.
  soft(c, L, 24, '150,60,255', 0.5, 0.7, 0.3, undefined, 10, 4);
  soft(c, L * 0.97, 17, '84,18,190', 0.7, 0.78, 0.34, undefined, 10, 3);
  soft(c, L * 0.92, 13, '30,6,58', 0.96, 0.82, 0.38, undefined, 10, 3);
  soft(c, L * 0.76, 7.5, '6,1,12', 0.98, 0.95, 0.4, undefined, 10, 2);
  // Hot violet-pink seam licking down the middle.
  soft(c, L * 0.5, 2.6, '255,120,230', 0.8, 1, 0.4, undefined, 8, 2);
  // Smoke curling off the end.
  for (let j = 0; j < 3; j += 1) {
    const ph = frac(c.time * 0.55 + j / 3);
    const a = axis(c, 0.55 + ph * 0.45, L);
    glow(c.p, a.x + Math.sin(c.time * 2 + j * 2) * 10 * ph, a.y, 11 + ph * 16, 12 + ph * 16, '50,12,90', 0.7 * (1 - ph), 3);
  }
  embers(c, 11, ['255,70,190', '255,140,60', '200,100,255'], 30, 150, 3.2, 0.8, 31);
}

/** Jagged line from a to b, drawn out and back so it works as an open stroke. */
function bolt(c: Ctx, from: Pt, to: Pt, seed: number, color: string, width: number): void {
  const pts: Pt[] = [from];
  const steps = 7;
  for (let i = 1; i < steps; i += 1) {
    const k = i / steps;
    const jag = (hash01(seed + i * 9.3) - 0.5) * 14;
    pts.push([from[0] + (to[0] - from[0]) * k + jag, from[1] + (to[1] - from[1]) * k + (hash01(seed + i) - 0.5) * 4]);
  }
  pts.push(to);
  c.p.strokePolygon([...pts, ...pts.slice(1, -1).reverse()], color, width);
}

function novaWake(c: Ctx): void {
  const L = 170;
  const head = axis(c, 0, L);
  glow(c.p, head.x, head.y + 8, 26, 26, '255,205,80', 0.7);
  soft(c, L, 26, '255,160,20', 0.38, 0.8, 0.22, undefined, 10, 4);
  soft(c, L * 0.94, 18, '255,205,90', 0.62, 0.85, 0.26, undefined, 10, 3);
  soft(c, L * 0.8, 11, '255,238,185', 0.88, 0.95, 0.3, undefined, 10, 3);
  soft(c, L * 0.55, 5, '255,255,255', 1, 1.05, 0.34, undefined, 8, 2);
  // Afterimages: gold ghosts of the ship strung down the wake, each fainter than the last.
  for (let i = 3; i >= 1; i -= 1) {
    const past = c.hist.at(i * 0.11);
    const gx = past.x;
    const gy = c.y + 4 + i * 38 + (past.y - c.y) * 0.9;
    const alpha = 0.9 - i * 0.22;
    const hull: Pt[] = [[gx, gy - 26], [gx + 7, gy - 8], [gx + 19, gy + 12], [gx + 5, gy + 6], [gx - 5, gy + 6], [gx - 19, gy + 12], [gx - 7, gy - 8]];
    glow(c.p, gx, gy, 24, 32, '255,226,150', alpha * 0.4, 3);
    c.p.fillPolygon(hull, rgba('255,210,110', alpha * 0.4));
    c.p.strokePolygon(hull, rgba('255,252,225', alpha), 1.6);
  }
  // Lightning: two forks that re-roll a dozen times a second.
  const tick = Math.floor(c.time * 13);
  for (let k = 0; k < 2; k += 1) {
    const side = k === 0 ? -1 : 1;
    const seed = tick * 7.7 + k * 31;
    const s0 = 0.05 + hash01(seed) * 0.3;
    const top = axis(c, s0, L);
    const tip = axis(c, s0 + 0.2 + hash01(seed + 1) * 0.12, L);
    const to: Pt = [tip.x + side * (24 + hash01(seed + 2) * 20), tip.y];
    bolt(c, [top.x + side * 5, top.y], to, seed, rgba('255,246,200', 0.4), 4.5);
    bolt(c, [top.x + side * 5, top.y], to, seed, rgba('255,255,255', 0.98), 1.6);
  }
  embers(c, 9, ['255,236,170', '255,255,255', '255,196,80'], 32, 176, 2.8, 0.9, 53);
}

const PAINTERS: Record<TrailId, (c: Ctx) => void> = {
  ember: emberWisp,
  comet: blueComet,
  ribbon: plasmaRibbon,
  void: voidFire,
  nova: novaWake,
};

/** Paints one trail behind a ship at (x, y). Draw it before the ship so the hull sits on top. */
export function paintTrail(painter: Painter, id: TrailId, x: number, y: number, time: number, hist: TrailHistory): void {
  const draw = PAINTERS[id];
  if (!draw) return;
  draw({ p: painter, x, y, time, hist });
}

/** The game's own call: tracks the ship and paints the chosen trail. */
export function paintStateTrail(painter: Painter, state: GameState, calm: boolean): void {
  const id = state.trailId;
  if (!id) return;
  const hist = trackShip(state);
  paintTrail(painter, id, state.shipX, state.shipY, calm ? state.time * 0.25 : state.time, hist);
}

export const TRAIL_IDS: readonly TrailId[] = ['ember', 'comet', 'ribbon', 'void', 'nova'];
