import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { SHIP_HIT_RADIUS } from './constants';
import { idleShipPose, paintShipSprite, type ShipPose } from './draw';
import {
  FESTIVE_BULBS,
  PREMIUM_SHIP_ART,
  bulbLit,
  particlePhase,
  paintPremiumShip,
  premiumNozzle,
  premiumShipId,
  premiumShipKey,
  premiumShipRect,
  type PremiumShipId,
} from './premiumShipArt';
import { SHIPS } from './ships';
import type { Painter } from '../render/painter';

const IDS: PremiumShipId[] = ['superpink', 'festive', 'megadark'];
const SPRITE_SOURCE = readFileSync('src/render/shipSprites.ts', 'utf8');

function recorder(loaded: boolean): Painter & { ops: number; images: string[] } {
  const painter = {
    ops: 0,
    images: [] as string[],
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    fillRect() { painter.ops += 1; },
    fillCircle() { painter.ops += 1; },
    strokeCircle() { painter.ops += 1; },
    fillEllipse() { painter.ops += 1; },
    fillPolygon() { painter.ops += 1; },
    strokePolygon() { painter.ops += 1; },
    fillRoundRect() { painter.ops += 1; },
    fillVerticalGradient() { painter.ops += 1; },
    drawImage(key: string) {
      painter.images.push(key);
      return loaded;
    },
  };
  return painter;
}

function pose(shipId: string, time = 1.3): ShipPose {
  return { shipId, blink: false, flick: 1, firing: true, muzzle: 0, invuln: false, time };
}

describe('premium ship sprites', () => {
  it('ships a transparent sprite for each premium ship at its declared size', () => {
    for (const id of IDS) {
      assert.ok(SPRITE_SOURCE.includes(`'${premiumShipKey(id)}': require('../../assets/ships/${id}.webp')`), id);
      const file = readFileSync(`assets/ships/${id}.webp`);
      assert.equal(file.toString('ascii', 8, 12), 'WEBP');
      assert.equal(file.toString('ascii', 12, 16), 'VP8X', `${id} carries alpha`);
      assert.deepEqual([file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1], [...PREMIUM_SHIP_ART[id].size], id);
    }
  });

  it('keeps each hull near the old flat ship box and the hit circle unchanged', () => {
    assert.equal(SHIP_HIT_RADIUS, 14);
    for (const id of IDS) {
      const rect = premiumShipRect(id);
      assert.ok(rect.y <= -24 && rect.y >= -30, `${id} nose`);
      assert.ok(rect.h >= 50 && rect.h <= 66, `${id} height`);
      assert.ok(rect.w >= 32 && rect.w <= 66, `${id} width`);
      assert.ok(Math.abs(rect.x + rect.w / 2) < 0.01, `${id} centered`);
      const nozzle = premiumNozzle(id);
      assert.ok(nozzle.y > 0 && nozzle.y < rect.y + rect.h, `${id} nozzle at the tail`);
      assert.ok(Math.abs(nozzle.x) < 2, `${id} nozzle on the centre line`);
    }
  });

  it('draws the sprite, then falls back to the flat ship until it has loaded', () => {
    for (const id of IDS) {
      const ready = recorder(true);
      assert.equal(paintPremiumShip(ready, pose(id)), true);
      assert.deepEqual(ready.images, [premiumShipKey(id)]);
      const early = recorder(false);
      assert.equal(paintPremiumShip(early, pose(id)), false);
      // paintShipSprite then draws the flat vector ship, so the ship is never invisible.
      const flat = recorder(false);
      paintShipSprite(flat, pose(id));
      assert.ok(flat.ops > 8, `${id} fallback`);
    }
  });

  it('gives the score ships their own paint, never a premium sprite', () => {
    for (const ship of SHIPS.filter((s) => !s.premium)) {
      assert.equal(premiumShipId(ship.id), null);
      const painter = recorder(true);
      paintShipSprite(painter, pose(ship.id));
      assert.deepEqual(painter.images, [`ship-${ship.id}`], ship.id);
      assert.ok(SPRITE_SOURCE.includes(`'ship-${ship.id}'`), `${ship.id} sprite registered`);
    }
  });

  it('falls back to the flat score ship until its sprite has loaded', () => {
    for (const ship of SHIPS.filter((s) => !s.premium)) {
      const painter = recorder(false);
      paintShipSprite(painter, pose(ship.id));
      assert.ok(painter.ops > 8, `${ship.id} drew the flat ship`);
    }
  });

  it('keeps the animation cheap: a handful of shapes per frame', () => {
    for (const id of IDS) {
      for (const time of [0.2, 1.3, 7.9]) {
        const painter = recorder(true);
        paintPremiumShip(painter, pose(id, time));
        assert.ok(painter.ops <= 48, `${id} drew ${painter.ops} shapes`);
      }
    }
  });

  it('skips the trail on icons and while the ship is flashing from a hit', () => {
    for (const id of IDS) {
      const icon = recorder(true);
      paintPremiumShip(icon, idleShipPose(id));
      const live = recorder(true);
      paintPremiumShip(live, pose(id));
      assert.ok(icon.ops < live.ops, `${id} icon is lighter than the live ship`);
      const flash = recorder(true);
      paintPremiumShip(flash, { ...pose(id), blink: true });
      assert.ok(flash.ops <= 2, `${id} blink`);
    }
  });

  it('blinks the festive lights in a chase and keeps the bulbs on the hull', () => {
    assert.equal(FESTIVE_BULBS.length, 12);
    for (const [x, y] of FESTIVE_BULBS) assert.ok(x > 0 && x < 1 && y > 0 && y < 1);
    const frames = [0, 0.34, 0.67, 1.0].map((t) => FESTIVE_BULBS.map((_, i) => bulbLit(i, t)).join(''));
    assert.ok(new Set(frames).size > 1, 'the pattern changes over time');
    assert.ok(frames.every((frame) => frame.includes('true') && frame.includes('false')), 'some on, some off');
  });

  it('loops particles evenly', () => {
    for (let n = 0; n < 7; n += 1) {
      const k = particlePhase(n, 7, 3.7, 1);
      assert.ok(k >= 0 && k < 1);
    }
    assert.ok(Math.abs(particlePhase(0, 7, 1, 1) - particlePhase(0, 7, 2, 1)) < 1e-9);
  });
});
