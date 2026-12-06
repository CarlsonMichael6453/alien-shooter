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
function ribbon(
  c: Ctx,
  length: number,
  width: number,
  color: string,
  taper: number,
  jitter: number,
  wave?: (s: number) => number,
  segments = 9,
): void {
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
  c.p.fillPolygon([...left, ...right.reverse()], color);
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
  const L = 52;
  const head = axis(c, 0, L);
  glow(c.p, head.x, head.y + 6, 12, 14, '255,120,40', 0.5);
  ribbon(c, L, 8.5, rgba('255,90,30', 0.26), 0.9, 0.2);
  ribbon(c, L * 0.82, 5.6, rgba('255,160,60', 0.5), 1, 0.25);
  ribbon(c, L * 0.6, 3.2, rgba('255,226,160', 0.85), 1.1, 0.3);
  embers(c, 6, ['255,150,60', '255,200,110', '255,100,40'], 14, 80, 2.2, 0.85, 11);
}

function blueComet(c: Ctx): void {
  const L = 104;
  const head = axis(c, 0, L);
  glow(c.p, head.x, head.y + 4, 15, 16, '90,170,255', 0.6);
  ribbon(c, L, 12, rgba('60,120,255', 0.2), 0.8, 0.12);
  ribbon(c, L * 0.88, 8, rgba('110,200,255', 0.42), 0.9, 0.16);
  ribbon(c, L * 0.62, 4.6, rgba('200,240,255', 0.78), 1, 0.2);
  ribbon(c, L * 0.38, 2, rgba('255,255,255', 0.95), 1.1, 0.25);
  // Ice motes shed from the tail.
  embers(c, 6, ['170,225,255', '255,255,255', '110,170,255'], 18, 108, 1.7, 0.7, 23);
}

function plasmaRibbon(c: Ctx): void {
  const L = 120;
  const head = axis(c, 0, L);
  glow(c.p, head.x, head.y + 4, 16, 16, '210,90,255', 0.5);
  const amp = 9;
  const phase = c.time * 9;
  const a = (s: number) => Math.sin(s * 8 - phase) * amp * (0.3 + s * 0.9);
  const b = (s: number) => -Math.sin(s * 8 - phase) * amp * (0.3 + s * 0.9);
  // Soft underlay, then the two ribbons crossing, then their bright cores.
  ribbon(c, L, 9, rgba('180,70,255', 0.18), 0.7, 0.1, undefined, 8);
  ribbon(c, L, 5.6, rgba('255,70,210', 0.32), 0.8, 0.15, a, 14);
  ribbon(c, L, 5.6, rgba('70,230,255', 0.32), 0.8, 0.15, b, 14);
  ribbon(c, L * 0.9, 2.5, rgba('255,200,245', 0.9), 0.9, 0.2, a, 14);
  ribbon(c, L * 0.9, 2.5, rgba('210,250,255', 0.9), 0.9, 0.2, b, 14);
  // Sparks thrown off the ribbons: a bright dot with a short streak behind it.
  for (let j = 0; j < 8; j += 1) {
    const ph = frac(c.time * 1.5 + hash01(40 + j));
    const t = axis(c, 0.1 + ph * 0.8, L);
    const side = hash01(60 + j) > 0.5 ? 1 : -1;
    const sx = t.x + side * (6 + ph * 26 * (0.5 + hash01(70 + j)));
    const alpha = 1 - ph;
    c.p.fillPolygon([[sx - 0.8, t.y - 5], [sx + 0.8, t.y - 5], [sx, t.y + 1]], rgba('255,240,255', alpha * 0.6));
    c.p.fillCircle(sx, t.y + 1, 1.6, rgba(j % 2 ? '255,120,230' : '120,240,255', alpha));
  }
}

function voidFire(c: Ctx): void {
  const L = 128;
  const head = axis(c, 0, L);
  glow(c.p, head.x, head.y + 6, 18, 18, '140,50,255', 0.5);
  // A violet rim first, so the black flame still reads against a dark sky.
  ribbon(c, L, 15, rgba('150,60,255', 0.3), 0.75, 0.3);
  ribbon(c, L * 0.96, 12, rgba('96,24,200', 0.55), 0.8, 0.34);
  ribbon(c, L * 0.9, 9, rgba('34,8,64', 0.92), 0.85, 0.38);
  ribbon(c, L * 0.74, 5, rgba('8,2,16', 0.96), 0.95, 0.4);
  // Thin hot violet-pink seam down the middle.
  ribbon(c, L * 0.5, 1.6, rgba('255,120,230', 0.7), 1, 0.4);
  // Smoke curling off the end.
  for (let j = 0; j < 3; j += 1) {
    const ph = frac(c.time * 0.55 + j / 3);
    const a = axis(c, 0.55 + ph * 0.45, L);
    glow(c.p, a.x + Math.sin(c.time * 2 + j * 2) * 8 * ph, a.y, 8 + ph * 12, 9 + ph * 12, '40,10,70', 0.5 * (1 - ph), 3);
  }
  embers(c, 9, ['255,70,190', '255,130,60', '190,90,255'], 22, 130, 2.5, 0.8, 31);
}

/** Jagged line from a to b, drawn out and back so it works as an open stroke. */
function bolt(c: Ctx, from: Pt, to: Pt, seed: number, color: string, width: number): void {
  const pts: Pt[] = [from];
  const steps = 5;
  for (let i = 1; i < steps; i += 1) {
    const k = i / steps;
    const jag = (hash01(seed + i * 9.3) - 0.5) * 12;
    pts.push([from[0] + (to[0] - from[0]) * k + jag, from[1] + (to[1] - from[1]) * k + (hash01(seed + i) - 0.5) * 4]);
  }
  pts.push(to);
  c.p.strokePolygon([...pts, ...pts.slice(1, -1).reverse()], color, width);
}

function novaWake(c: Ctx): void {
  const L = 148;
  const head = axis(c, 0, L);
  // Afterimages: gold ghosts of the ship strung down the wake, fading as they go.
  for (let i = 3; i >= 1; i -= 1) {
    const lag = i * 0.075;
    const past = c.hist.at(lag);
    const gx = past.x;
    const gy = c.y + i * 26 + (past.y - c.y) * 0.9;
    const alpha = 0.34 - i * 0.075;
    c.p.fillPolygon([[gx, gy - 26], [gx + 18, gy + 12], [gx + 5, gy + 6], [gx - 5, gy + 6], [gx - 18, gy + 12]], rgba('255,214,110', alpha));
    glow(c.p, gx, gy, 10, 18, '255,240,200', alpha * 0.8, 2);
  }
  glow(c.p, head.x, head.y + 6, 20, 20, '255,210,90', 0.65);
  ribbon(c, L, 17, rgba('255,170,30', 0.22), 0.8, 0.22);
  ribbon(c, L * 0.94, 12.5, rgba('255,206,90', 0.46), 0.85, 0.26);
  ribbon(c, L * 0.8, 8, rgba('255,240,190', 0.8), 0.95, 0.3);
  ribbon(c, L * 0.55, 3.8, rgba('255,255,255', 0.98), 1.05, 0.34);
  // Lightning: two forks that re-roll a dozen times a second.
  const tick = Math.floor(c.time * 13);
  for (let k = 0; k < 2; k += 1) {
    const side = k === 0 ? -1 : 1;
    const seed = tick * 7.7 + k * 31;
    const top = axis(c, 0.08 + hash01(seed) * 0.15, L);
    const tip = axis(c, 0.45 + hash01(seed + 1) * 0.4, L);
    const to: Pt = [tip.x + side * (16 + hash01(seed + 2) * 18), tip.y];
    bolt(c, [top.x + side * 4, top.y], to, seed, rgba('255,250,225', 0.35), 3.2);
    bolt(c, [top.x + side * 4, top.y], to, seed, rgba('255,255,255', 0.95), 1.2);
  }
  embers(c, 7, ['255,236,170', '255,255,255', '255,196,80'], 24, 150, 2.2, 0.9, 53);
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
