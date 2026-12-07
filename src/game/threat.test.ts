import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { beginBreakout, beginCampaign, openingGun, tickCampaign } from './campaign';
import { dartGunWait, tickHeavyGuns } from './enemies';
import { createGame, idleIntent, makeEnemy, step } from './logic';
import { createRng } from './rng';
import { HP_CAP, OVERTIME_FIRE_CAP, OVERTIME_HP, OVERTIME_WAVE, fireRateTier, overtimeScale, progressFactor, scaledHp, threatScales } from './threat';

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

  it('keeps Endless toughening after the capped curve tops out', () => {
    const state = createGame(390, 700, createRng(8));
    state.mode = 'playing';
    state.weaponsUpgrade = true;
    state.sideStreams = true;
    // Up to the overtime wave nothing changes: the curve sits on its cap.
    state.wave = OVERTIME_WAVE;
    const capped = threatScales(state);
    assert.equal(capped.hp, HP_CAP);
    assert.deepEqual(overtimeScale(state), { hp: 1, fire: 1 });
    // Each wave after it adds hull without limit and fire rate up to a cap. Speed stays put.
    state.wave = OVERTIME_WAVE + 10;
    const later = threatScales(state);
    assert.ok(Math.abs(later.hp - HP_CAP * (1 + OVERTIME_HP * 10)) < 1e-9);
    assert.ok(later.fire > capped.fire);
    assert.equal(later.speed, capped.speed);
    assert.ok(scaledHp(10, state) > 10 * HP_CAP);
    state.wave = OVERTIME_WAVE + 500;
    assert.equal(overtimeScale(state).fire, OVERTIME_FIRE_CAP);
    assert.ok(threatScales(state).hp > HP_CAP * 20);
    assert.equal(threatScales(state).speed, capped.speed);
    // The campaign has no overtime, whatever the endless wave counter says.
    beginCampaign(state, 5);
    state.campaignWave = 4;
    state.wave = 400;
    assert.equal(threatScales(state).hp, HP_CAP);
  });

  it('keeps Rosefall a step up from Cinder Reach, not the quick-fire wall it was', () => {
    // Rosefall darts: quicker than plain darts, slower than Umbral Deep's.
    assert.ok(dartGunWait(1) < dartGunWait(0));
    assert.ok(dartGunWait(1) > dartGunWait(5));
    assert.ok(dartGunWait(1) >= 2);
    // Its ships still open fire sooner than Cinder Reach's, but not inside the first second.
    for (const shape of ['saucer', 'dart', 'cruiser'] as const) assert.ok(openingGun(1, shape) >= 1, shape);
    assert.ok(openingGun(1, 'saucer') < openingGun(0, 'saucer'));
    assert.ok(openingGun(1, 'cruiser') < openingGun(0, 'cruiser'));
    // A Rosefall dart that has just fired waits the eased time, shortened by the sector's threat.
    const state = createGame(390, 700, createRng(7));
    beginCampaign(state, 1);
    state.commsText = '';
    state.commsHold = false;
    state.hold = false;
    state.enemies = [makeEnemy({ x: 100, y: 100, shape: 'dart', gun: 0.01 })];
    tickHeavyGuns(state, 0.05);
    assert.equal(state.enemyBullets.length, 1);
    assert.ok(Math.abs(state.enemies[0].gun - 2 / threatScales(state).fire) < 1e-9);
  });
});
