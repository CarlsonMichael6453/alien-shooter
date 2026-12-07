import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOMB_FUSE } from './constants';
import { DRY_FIRE_GAP, createGame, idleIntent, makeEnemy, step } from './logic';
import { createRng } from './rng';

function playing(width = 400, height = 800) {
  const state = createGame(width, height, createRng(7));
  state.mode = 'playing';
  state.spawnCooldown = 50;
  state.ammoCooldown = 50;
  state.powerCooldown = 50;
  state.enemies = [];
  state.bullets = [];
  state.pickups = [];
  state.fireCooldown = 0;
  return state;
}

describe('sound cues', () => {
  it('counts a collected ammo box, not one that drifts off the bottom', () => {
    const state = playing();
    state.pickups.push({ id: 900, kind: 'ammo', amount: 20, x: 40, y: state.height + 30, vy: 400, r: 14, spin: 0 });
    for (let i = 0; i < 10; i += 1) step(state, idleIntent(), 0.05);
    assert.equal(state.pickups.length, 0);
    assert.equal(state.cues.ammoPickup, 0);
    assert.equal(state.cues.powerPickup, 0);

    state.pickups.push({ id: 901, kind: 'ammo', amount: 20, x: state.shipX, y: state.shipY, vy: 0, r: 14, spin: 0 });
    step(state, idleIntent(), 0.016);
    assert.equal(state.cues.ammoPickup, 1);
    state.pickups.push({ id: 902, kind: 'rapid', amount: 0, x: state.shipX, y: state.shipY, vy: 0, r: 14, spin: 0 });
    step(state, idleIntent(), 0.016);
    assert.equal(state.cues.powerPickup, 1);
    assert.equal(state.cues.ammoPickup, 1);
  });

  it('tells a chip from a kill, and a small kill from a big one', () => {
    const state = playing();
    state.enemies.push(makeEnemy({ id: 1, x: 100, y: 200, r: 16, hp: 2, maxHp: 2, vy: 0 }));
    state.bullets.push({ id: 50, x: 100, y: 200, vx: 0, vy: 0, r: 4 });
    step(state, idleIntent(), 0.001);
    assert.equal(state.cues.chip, 1);
    assert.equal(state.cues.pop, 0);
    state.bullets.push({ id: 51, x: 100, y: 200, vx: 0, vy: 0, r: 4 });
    step(state, idleIntent(), 0.001);
    assert.equal(state.cues.pop, 1);
    assert.equal(state.cues.chip, 1);

    state.enemies.push(makeEnemy({ id: 2, x: 300, y: 200, r: 30, hp: 1, maxHp: 1, vy: 0, shape: 'battleship' }));
    state.bullets.push({ id: 52, x: 300, y: 200, vx: 0, vy: 0, r: 4 });
    step(state, idleIntent(), 0.001);
    assert.equal(state.cues.boom, 1);
    assert.equal(state.cues.pop, 1);
  });

  it('counts shield hits, ship hits and the game over apart', () => {
    const state = playing();
    state.shieldHits = 1;
    state.lives = 1;
    state.enemyBullets.push({ id: 60, x: state.shipX, y: state.shipY, vx: 0, vy: 0, r: 5, color: '#fff' });
    step(state, idleIntent(), 0.016);
    assert.equal(state.cues.shieldHit, 1);
    assert.equal(state.cues.shipHit, 0);
    state.invuln = 0;
    state.enemyBullets.push({ id: 61, x: state.shipX, y: state.shipY, vx: 0, vy: 0, r: 5, color: '#fff' });
    step(state, idleIntent(), 0.016);
    assert.equal(state.cues.shipHit, 1);
    assert.equal(state.cues.gameOver, 1);
    assert.equal(state.mode, 'over');
  });

  it('launches a bomb, ticks its fuse three times, then bursts once', () => {
    const state = playing();
    state.inventory = ['bomb'];
    step(state, idleIntent({ activateSlot: 0 }), 0.016);
    assert.equal(state.cues.bombLaunch, 1);
    const ticks: number[] = [];
    for (let t = 0; t < BOMB_FUSE + 0.5; t += 0.02) {
      const before = state.cues.bombTick;
      step(state, idleIntent(), 0.02);
      if (state.cues.bombTick > before) ticks.push(state.bomb?.ticks ?? -1);
    }
    assert.deepEqual(ticks, [1, 2, 3]);
    assert.equal(state.cues.bombBurst, 1);
  });

  it('clicks on an empty trigger about four times a second, not every frame', () => {
    const state = playing();
    state.ammo = 0;
    for (let i = 0; i < 60; i += 1) step(state, idleIntent({ firing: true }), 1 / 60);
    assert.equal(state.cues.dryFire, Math.ceil(1 / DRY_FIRE_GAP));
    step(state, idleIntent(), 1 / 60);
    const before = state.cues.dryFire;
    step(state, idleIntent({ firing: true }), 1 / 60);
    assert.equal(state.cues.dryFire, before + 1, 'a fresh press clicks at once');
    state.ammo = 10;
    const loaded = state.cues.dryFire;
    for (let i = 0; i < 30; i += 1) step(state, idleIntent({ firing: true }), 1 / 60);
    assert.equal(state.cues.dryFire, loaded);
  });
});
