import type { Painter } from '../render/painter';
import type { ShipPose } from './draw';

/**
 * Painted hulls for the three premium ships. Each sprite is drawn around the ship origin, nose up,
 * inside roughly the box the old flat ship used, so the hit circle and feel do not change. The
 * animated bits (heart glow, blinking lights, trails) are cheap shapes drawn on top.
 */
export type PremiumShipId = 'superpink' | 'festive' | 'megadark';

interface PremiumArt {
  /** Sprite file size in pixels. */
  size: readonly [number, number];
  /** On-screen height. Width follows the file's aspect. */
  height: number;
  /** Nose position, relative to the ship origin. The old ships' noses sat at -24 to -28. */
  top: number;
  /** Engine nozzle as fractions of the sprite: x from the left, y from the top. */
  nozzle: readonly [number, number];
}

export const PREMIUM_SHIP_ART: Record<PremiumShipId, PremiumArt> = {
  superpink: { size: [134, 192], height: 56, top: -26, nozzle: [0.503, 0.9] },
  festive: { size: [149, 192], height: 54, top: -28, nozzle: [0.5, 0.93] },
  megadark: { size: [123, 192], height: 62, top: -28, nozzle: [0.5, 0.965] },
};

/** Festive light bulbs as fractions of the sprite, in string order from the nose down. */
export const FESTIVE_BULBS: ReadonlyArray<readonly [number, number]> = [
  [0.403, 0.221],
  [0.592, 0.22],
  [0.346, 0.365],
  [0.649, 0.364],
  [0.245, 0.53],
  [0.752, 0.531],
  [0.138, 0.617],
  [0.862, 0.617],
  [0.087, 0.767],
  [0.907, 0.767],
  [0.188, 0.826],
  [0.808, 0.826],
];

const BULB_COLORS = ['#FF4A4A', '#46E27A', '#FFD36A', '#6CC8FF'] as const;
const BULB_GLOW = ['rgba(255,74,74,0.38)', 'rgba(70,226,122,0.38)', 'rgba(255,211,106,0.4)', 'rgba(108,200,255,0.38)'] as const;

export function premiumShipId(shipId: string): PremiumShipId | null {
  return shipId === 'superpink' || shipId === 'festive' || shipId === 'megadark' ? shipId : null;
}

export function premiumShipKey(id: PremiumShipId): string {
  return `ship-${id}`;
}

/** Sprite rectangle around the ship origin. */
export function premiumShipRect(id: PremiumShipId): { x: number; y: number; w: number; h: number } {
  const art = PREMIUM_SHIP_ART[id];
  const h = art.height;
  const w = (art.size[0] / art.size[1]) * h;
  return { x: -w / 2, y: art.top, w, h };
}

/** Where the engine glow and trail start, relative to the ship origin. */
export function premiumNozzle(id: PremiumShipId): { x: number; y: number } {
  const rect = premiumShipRect(id);
  const art = PREMIUM_SHIP_ART[id];
  return { x: rect.x + rect.w * art.nozzle[0], y: rect.y + rect.h * art.nozzle[1] };
}

/** Which bulbs are lit at this time. A chase: neighbours take turns. */
export function bulbLit(index: number, time: number): boolean {
  return (Math.floor(time * 3) + index) % 3 !== 0;
}

export function bulbColorIndex(index: number, time: number): number {
  return (Math.floor(time * 1.5) + Math.floor(index / 2)) % BULB_COLORS.length;
}

/** 0..1 phase of the n-th particle in a loop that repeats every `period` seconds. */
export function particlePhase(n: number, count: number, time: number, period: number): number {
  const raw = time / period + n / count;
  return raw - Math.floor(raw);
}

const HEART: ReadonlyArray<readonly [number, number]> = Array.from({ length: 14 }, (_, i) => {
  const t = (i / 14) * Math.PI * 2;
  const x = 16 * Math.sin(t) ** 3;
  const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
  return [x / 17, y / 17] as const;
});

function heart(cx: number, cy: number, size: number): Array<[number, number]> {
  return HEART.map(([x, y]) => [cx + x * size, cy + y * size]);
}

function star(cx: number, cy: number, r: number): Array<[number, number]> {
  const n = r * 0.28;
  return [
    [cx, cy - r],
    [cx + n, cy - n],
    [cx + r, cy],
    [cx + n, cy + n],
    [cx, cy + r],
    [cx - n, cy + n],
    [cx - r, cy],
    [cx - n, cy - n],
  ];
}

const FADE = [1, 0.8, 0.6, 0.4, 0.2];

function fadeIndex(k: number): number {
  return Math.min(FADE.length - 1, Math.floor(k * FADE.length));
}

const SPARKLE = ['rgba(255,255,255,0.95)', 'rgba(255,214,236,0.8)', 'rgba(255,150,206,0.62)', 'rgba(255,105,180,0.42)', 'rgba(255,79,163,0.22)'];
const SPARKLE_PINK = ['rgba(255,79,163,0.95)', 'rgba(255,100,176,0.8)', 'rgba(255,130,196,0.62)', 'rgba(255,170,214,0.42)', 'rgba(255,200,228,0.22)'];
const SNOW = ['rgba(255,255,255,0.95)', 'rgba(240,248,255,0.8)', 'rgba(220,238,255,0.62)', 'rgba(200,226,255,0.42)', 'rgba(190,220,255,0.22)'];
const SMOKE = ['rgba(150,14,10,0.55)', 'rgba(120,10,8,0.45)', 'rgba(80,8,8,0.36)', 'rgba(50,6,6,0.26)', 'rgba(30,4,4,0.14)'];
const EMBER = ['rgba(255,70,40,0.9)', 'rgba(230,40,24,0.7)', 'rgba(190,20,16,0.5)', 'rgba(140,10,10,0.32)', 'rgba(90,6,6,0.16)'];

function trailSparkles(painter: Painter, nx: number, ny: number, time: number): void {
  const count = 7;
  for (let i = 0; i < count; i += 1) {
    const k = particlePhase(i, count, time, 0.9);
    const x = nx + Math.sin(i * 2.4 + time * 3) * (2 + k * 8);
    const y = ny + 3 + k * 34;
    const r = 3.4 * (1 - k * 0.7) + 0.7;
    painter.fillPolygon(star(x, y, r), (i % 2 === 0 ? SPARKLE : SPARKLE_PINK)[fadeIndex(k)]);
  }
}

function trailSnow(painter: Painter, nx: number, ny: number, time: number): void {
  const count = 7;
  for (let i = 0; i < count; i += 1) {
    const k = particlePhase(i, count, time, 1.1);
    const x = nx + Math.sin(i * 1.9 + time * 2.2) * (2 + k * 9);
    const y = ny + 4 + k * 34;
    const r = 2.6 * (1 - k * 0.5) + 0.6;
    const color = SNOW[fadeIndex(k)];
    painter.fillRect(x - r, y - 0.45, r * 2, 0.9, color);
    painter.fillRect(x - 0.45, y - r, 0.9, r * 2, color);
    painter.fillCircle(x, y, 0.8, color);
  }
}

function trailSmoke(painter: Painter, nx: number, ny: number, time: number): void {
  const count = 7;
  for (let i = 0; i < count; i += 1) {
    const k = particlePhase(i, count, time, 1.0);
    const x = nx + Math.sin(i * 2.1 + time * 2.6) * (1.5 + k * 6);
    const y = ny + 2 + k * 36;
    painter.fillCircle(x, y, 2 + k * 5.5, SMOKE[fadeIndex(k)]);
    if (i % 2 === 0) painter.fillCircle(x * 0.6 + nx * 0.4, y - 3, 1.3 * (1 - k) + 0.4, EMBER[fadeIndex(k)]);
  }
}

/**
 * Paints a premium ship if its sprite has loaded. Returns false while it has not, so the caller
 * can draw the old flat ship instead.
 */
export function paintPremiumShip(painter: Painter, pose: ShipPose): boolean {
  const id = premiumShipId(pose.shipId);
  if (!id || !painter.drawImage) return false;
  const rect = premiumShipRect(id);
  const nozzle = premiumNozzle(id);
  const art = PREMIUM_SHIP_ART[id];
  const { time, blink, firing } = pose;
  const live = time > 0;
  const hull = blink ? 0.4 : 1;
  // Trail and glow sit behind the hull, so they draw first. Icons (time 0) skip the trail.
  if (id === 'megadark' && !blink) {
    // An obsidian hull vanishes on a dark sky, so it carries a faint red halo.
    const cy = rect.y + rect.h * 0.5;
    painter.fillEllipse(0, cy, rect.w * 0.95, rect.h * 0.6, 'rgba(190,10,6,0.035)');
    painter.fillEllipse(0, cy, rect.w * 0.72, rect.h * 0.46, 'rgba(190,10,6,0.05)');
    painter.fillEllipse(0, cy, rect.w * 0.5, rect.h * 0.34, 'rgba(190,10,6,0.07)');
  }
  if (live && !blink) {
    if (id === 'superpink') trailSparkles(painter, nozzle.x, nozzle.y, time);
    else if (id === 'festive') trailSnow(painter, nozzle.x, nozzle.y, time);
    else trailSmoke(painter, nozzle.x, nozzle.y, time);
  }
  const power = firing ? 1.3 : 1;
  if (id === 'superpink' && !blink) {
    const pulse = 1 + Math.sin(time * 6) * 0.14;
    const size = 5.2 * pulse * power;
    painter.fillPolygon(heart(nozzle.x, nozzle.y + 6, size * 1.9), 'rgba(255,79,163,0.2)');
    painter.fillPolygon(heart(nozzle.x, nozzle.y + 5, size * 1.35), 'rgba(255,110,184,0.5)');
    painter.fillPolygon(heart(nozzle.x, nozzle.y + 4, size * 0.85), 'rgba(255,236,246,0.92)');
  } else if (id === 'festive' && !blink) {
    const length = (firing ? 14 : 8) * pose.flick;
    painter.fillPolygon(
      [
        [nozzle.x - 3, nozzle.y],
        [nozzle.x, nozzle.y + length],
        [nozzle.x + 3, nozzle.y],
      ],
      '#FFE08A',
    );
  } else if (id === 'megadark' && !blink) {
    const length = (firing ? 14 : 8) * pose.flick;
    painter.fillPolygon(
      [
        [nozzle.x - 3.4, nozzle.y],
        [nozzle.x, nozzle.y + length],
        [nozzle.x + 3.4, nozzle.y],
      ],
      '#E10600',
    );
  }
  if (!painter.drawImage(premiumShipKey(id), rect.x, rect.y, rect.w, rect.h, hull)) return false;
  if (id === 'festive' && !blink) {
    for (let i = 0; i < FESTIVE_BULBS.length; i += 1) {
      const bx = rect.x + rect.w * FESTIVE_BULBS[i][0];
      const by = rect.y + rect.h * FESTIVE_BULBS[i][1];
      if (bulbLit(i, time)) {
        const c = bulbColorIndex(i, time);
        painter.fillCircle(bx, by, 3.6, BULB_GLOW[c]);
        painter.fillCircle(bx, by, 1.7, BULB_COLORS[c]);
      } else {
        painter.fillCircle(bx, by, 1.9, 'rgba(46,40,36,0.78)');
      }
    }
  } else if (id === 'megadark' && !blink) {
    // The cockpit slit breathes.
    const glow = 0.5 + Math.sin(time * 5) * 0.3;
    painter.fillCircle(rect.x + rect.w * 0.5, rect.y + rect.h * 0.549, 5.5, `rgba(255,30,20,${(glow * 0.35).toFixed(2)})`);
  }
  if (pose.muzzle > 0) painter.fillCircle(0, art.top, 8, 'rgba(231,251,255,0.85)');
  if (pose.invuln) painter.strokeCircle(0, 0, 30, 'rgba(154,246,255,0.75)', 1.5);
  return true;
}
