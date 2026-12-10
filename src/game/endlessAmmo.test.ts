import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SIDE_STREAM_SCORE, WEAPONS_UPGRADE_SCORE } from './constants';
import { prepareEndless } from './endless';
import { createGame, idleIntent, step } from './logic';
import type { GameState } from './types';

function startEndless(): GameState {
  const state = createGame(390, 700);
  prepareEndless(state, { daily: false });
  step(state, idleIntent({ start: true }), 1 / 60);
  return state;
}

/** Plays frames until an ammo box has dropped, returns its size. Ship stays out of the way. */
function nextAmmoBox(state: GameState): number {
  state.pickups = [];
  for (let i = 0; i < 60 * 120 && !state.pickups.some((p) => p.kind === 'ammo'); i += 1) {
    state.lives = 3;
    step(state, idleIntent(), 1 / 60);
  }
  const box = state.pickups.find((p) => p.kind === 'ammo');
  assert.ok(box, 'an ammo box dropped');
  return box.amount;
}

describe('endless ammo', () => {
  it('starts a run with 200 ammo', () => {
    const state = startEndless();
    assert.equal(state.runKind, 'endless');
    assert.equal(state.ammo, 200);
    assert.equal(state.ammoDoubled, false);
  });

  it('doubles ammo boxes only after the second fire-rate step, not the first', () => {
    const state = startEndless();
    state.score = WEAPONS_UPGRADE_SCORE;
    step(state, idleIntent(), 1 / 60);
    assert.equal(state.weaponsUpgrade, true);
    assert.equal(state.ammoDoubled, false, 'first fire-rate step does not double boxes');
    const before = nextAmmoBox(state);
    assert.ok([50, 100, 200].includes(before), `plain box size ${before}`);

    state.score = SIDE_STREAM_SCORE;
    step(state, idleIntent(), 1 / 60);
    assert.equal(state.sideStreams, true);
    assert.equal(state.ammoDoubled, true, 'second fire-rate step doubles boxes');
    // Every box is now at least 100 (the smallest plain box, 50, is doubled).
    for (let i = 0; i < 6; i += 1) {
      const after = nextAmmoBox(state);
      assert.ok([100, 200, 400].includes(after), `doubled box size ${after}`);
    }
  });
});
