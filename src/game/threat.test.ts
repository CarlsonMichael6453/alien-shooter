import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { beginBreakout, beginCampaign, tickCampaign } from './campaign';
import { createGame, idleIntent, step } from './logic';
import { createRng } from './rng';
import { fireRateTier, progressFactor, scaledHp, threatScales } from './threat';

describe('ammo doubling and enemy threat', () => {
  it('counts the 10k gun as the first endless increase and the 20k streams as the second', () => {
    const state = createGame(390, 700, createRng(1));
    state.mode = 'playing';
    assert.equal(fireRateTier(state), 0);
    assert.equal(state.ammoDoubled, false);
    state.score = 10000;
    step(state, idleIntent(), 0.05);
    assert.equal(state.weaponsUpgrade, true);
    assert.equal(fireRateTier(state), 1);
    assert.equal(state.ammoDoubled, false);
    state.upgradeFlash = 0;
    state.score = 20000;
    step(state, idleIntent(), 0.05);
    assert.equal(state.sideStreams, true);
    assert.equal(fireRateTier(state), 2);
    assert.equal(state.ammoDoubled, true);
    state.mode = 'over';
    state.overTimer = 1;
    step(state, idleIntent({ restart: true }), 0.05);
    assert.equal(state.ammoDoubled, false);
    assert.equal(fireRateTier(state), 0);
  });

  it('counts the Cinder prism as the first campaign increase and Hollow Drift streams as the second', () => {
    const state = createGame(390, 700, createRng(2));
    beginCampaign(state, 0);
    assert.equal(fireRateTier(state), 0);
    assert.equal(state.ammoDoubled, false);
    beginCampaign(state, 1);
    assert.equal(state.modFire, true);
    assert.equal(fireRateTier(state), 1);
    assert.equal(state.ammoDoubled, false);
    beginCampaign(state, 4);
    assert.equal(state.modSides, true);
    assert.equal(fireRateTier(state), 2);
    assert.equal(state.ammoDoubled, true);
    beginBreakout(state);
    assert.equal(state.ammoDoubled, false);
    assert.equal(fireRateTier(state), 0);
  });

  it('doubles every ammo box after the second increase and prints that amount', () => {
    const state = createGame(390, 700, createRng(3));
    state.mode = 'playing';
    state.ammoCooldown = 0;
    step(state, idleIntent(), 0.05);
    const plain = state.pickups.find((pickup) => pickup.kind === 'ammo');
    assert.ok(plain);
    assert.ok(plain.amount === 50 || plain.amount === 100 || plain.amount === 200);
    state.pickups = [];
    state.ammoDoubled = true;
    state.ammoCooldown = 0;
    step(state, idleIntent(), 0.05);
    const doubled = state.pickups.find((pickup) => pickup.kind === 'ammo');
    assert.ok(doubled);
    assert.ok([100, 200, 400].includes(doubled.amount));
    assert.equal(doubled.amount % 50, 0);
    assert.ok(doubled.amount >= 100);
  });

  it('leaves the opening waves and Cinder Reach at their old hit points', () => {
    const endless = createGame(390, 700, createRng(4));
    endless.mode = 'playing';
    endless.wave = 1;
    assert.equal(progressFactor(endless), 1);
    assert.equal(threatScales(endless).hp, 1);
    assert.equal(scaledHp(5, endless), 5);
    endless.wave = 3;
    assert.equal(threatScales(endless).hp, 1);
    const cinder = createGame(390, 700, createRng(5));
    beginCampaign(cinder, 0);
    cinder.commsText = '';
    cinder.hold = false;
    cinder.introTimer = 0;
    cinder.spawnCooldown = 0;
    tickCampaign(cinder, 0.05);
    const grunt = cinder.enemies[cinder.enemies.length - 1];
    assert.ok(grunt);
    assert.ok([2, 3, 4, 8].includes(grunt.maxHp));
    assert.equal(grunt.hp, grunt.maxHp);
  });

  it('raises hit points with the fire-rate tier and later waves, and caps the stack', () => {
    const state = createGame(390, 700, createRng(6));
    state.mode = 'playing';
    state.weaponsUpgrade = true;
    assert.equal(threatScales(state).hp, 1.7);
    assert.equal(scaledHp(10, state), 17);
    state.sideStreams = true;
    state.wave = 8;
    const scaled = threatScales(state);
    assert.ok(scaled.hp > 2.6);
    assert.ok(scaled.hp <= 3.2);
    assert.ok(scaled.speed > 1 && scaled.speed < scaled.hp);
    assert.ok(scaled.fire > 1 && scaled.fire < scaled.hp);
    beginCampaign(state, 5);
    state.campaignWave = 4;
    assert.equal(threatScales(state).hp, 3.2);
  });
});
