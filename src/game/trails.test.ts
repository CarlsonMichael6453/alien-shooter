import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Painter } from '../render/painter';
import { createGame } from './logic';
import { createRng } from './rng';
import { TRAIL_IDS, paintStateTrail, paintTrail, trackShip, historyOf } from './trails';
import { paintGame } from './draw';

function counter(): { painter: Painter; calls: () => number; bad: () => number } {
  let calls = 0;
  let bad = 0;
  const check = (...nums: number[]) => {
    for (const n of nums) if (!Number.isFinite(n)) bad += 1;
  };
  const painter = new Proxy({} as Painter, {
    get: (_t, name) => (...args: unknown[]) => {
      if (name !== 'save' && name !== 'restore' && name !== 'translate' && name !== 'rotate' && name !== 'scale') calls += 1;
      check(...(args.filter((a) => typeof a === 'number') as number[]));
      for (const a of args) if (Array.isArray(a)) for (const p of a) check(...(p as number[]));
      return true;
    },
  });
  return { painter, calls: () => calls, bad: () => bad };
}

describe('streak trails', () => {
  it('keeps every trail cheap and numerically clean, still and moving', () => {
    const hist = historyOf(
      Array.from({ length: 30 }, (_, i) => ({ t: i * 0.02, x: 195 + Math.sin(i / 3) * 30, y: 600 - i })),
      0.6,
    );
    for (const id of TRAIL_IDS) {
      for (const time of [0, 0.37, 5.5, 123.4]) {
        const c = counter();
        paintTrail(c.painter, id, 195, 580, time, hist);
        assert.ok(c.calls() > 8, `${id} draws something`);
        assert.ok(c.calls() <= 95, `${id} stays under 95 draw calls (got ${c.calls()})`);
        assert.equal(c.bad(), 0, `${id} paints only finite numbers`);
      }
    }
  });

  it('gets heavier with the tier, so longer streaks look like more', () => {
    const hist = historyOf([{ t: 0, x: 195, y: 580 }], 0);
    const costs = TRAIL_IDS.map((id) => {
      const c = counter();
      paintTrail(c.painter, id, 195, 580, 1.3, hist);
      return c.calls();
    });
    assert.ok(costs[4] > costs[0], `Nova Wake (${costs[4]}) is richer than Ember Wisp (${costs[0]})`);
    assert.ok(costs[2] >= costs[1] - 4);
  });

  it('draws only when a trail is chosen, and never in the simulation', () => {
    const state = createGame(390, 700, createRng(5));
    state.mode = 'playing';
    const none = counter();
    paintStateTrail(none.painter, state, false);
    assert.equal(none.calls(), 0);
    state.trailId = 'nova';
    const some = counter();
    paintStateTrail(some.painter, state, false);
    assert.ok(some.calls() > 20);
  });

  it('adds trail drawing to the frame on every ship, and nothing to the state', () => {
    for (const shipId of ['classic', 'ember', 'violet', 'gold', 'superpink', 'festive', 'megadark']) {
      const state = createGame(390, 700, createRng(9));
      state.mode = 'playing';
      state.shipId = shipId;
      const before = counter();
      paintGame(before.painter, state);
      state.trailId = 'void';
      const after = counter();
      paintGame(after.painter, state);
      assert.ok(after.calls() > before.calls(), `${shipId} shows the trail`);
      assert.equal(after.bad(), before.bad(), `${shipId}: the trail adds no non-finite numbers`);
    }
  });

  it('tracks the ship and rewinds with a restart', () => {
    const state = createGame(390, 700, createRng(2));
    for (let i = 0; i < 40; i += 1) {
      state.time = i * 0.02;
      state.shipX = 100 + i * 4;
      trackShip(state);
    }
    state.time = 0.8;
    const h = trackShip(state);
    assert.ok(h.at(0.2).x < state.shipX);
    state.time = 0; // restart
    state.shipX = 50;
    const again = trackShip(state);
    assert.equal(again.at(0.3).x, 50);
  });
});
