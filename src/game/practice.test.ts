import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bossName } from './bossNames';
import { collide } from './combat';
import { CALENDAR } from './dailyCalendarData';
import { nearestRefill } from './draw';
import { damageBoss } from './enemies';
import { practiceBossName, prepareEndless, regularEndless, spawnEndlessBoss, syncWorld } from './endless';
import { createGame, idleIntent, makeEnemy, quitToMenu, startBossPractice, step } from './logic';
import { createRng } from './rng';
import { FRESH_PROFILE, parseProfile, recordRun } from '../ui/profile';
import { alignOpeningTarget, FRESH_TUTORIAL } from '../ui/tutorial';

it('a stray tap keeps the finished Daily date while a deliberate Restart works immediately after midnight', () => {
  const game = createGame(320, 568);
  prepareEndless(game, { daily: true, dateKey: '2028-02-29' });
  step(game, idleIntent({ start: true }), 1 / 60);
  game.mode = 'over';
  const restart = { restart: true, restartDateKey: '2028-03-01' };
  step(game, idleIntent(restart), 1 / 60);
  assert.equal(game.mode, 'over');
  assert.equal(game.run.dateKey, '2028-02-29');
  step(game, idleIntent({ ...restart, restartButton: true }), 1 / 60);
  assert.equal(game.mode, 'playing');
  assert.equal(game.run.daily, true);
  assert.equal(game.run.dateKey, '2028-03-01');
});

describe('boss practice', () => {
  it('replays every regular boss and mini-boss with the corresponding health and world, then stops', () => {
    for (let wave = 3; wave <= 72; wave += 3) {
      const game = createGame(390, 664, createRng(7));
      step(game, idleIntent({ start: true }), 1 / 60);
      game.wave = wave;
      syncWorld(game);
      spawnEndlessBoss(game);
      const expected = [bossName(game), game.boss?.maxHp, game.campaignSector, game.run.loop];
      const practice = createGame(390, 664, createRng(11));
      practice.best = 400;
      assert.equal(startBossPractice(practice, wave), true);
      assert.equal(regularEndless(practice), false);
      assert.equal(practice.run.daily, false);
      assert.equal(practice.run.practice, true);
      assert.equal(practiceBossName(wave), expected[0]);
      assert.deepEqual([bossName(practice), practice.boss?.maxHp, practice.campaignSector, practice.run.loop], expected);
      damageBoss(practice, 1000000);
      assert.equal(practice.mode, 'over');
      assert.equal(practice.run.bosses, 1);
      assert.equal(practice.run.offerPending, false);
      assert.equal(practice.score, 0);
      assert.equal(practice.best, 400);
      for (let i = 0; i < 120; i++) step(practice, idleIntent(), 1 / 60);
      assert.equal(practice.run.offer, null);
      assert.equal(practice.wave, wave);
      step(practice, idleIntent({ restart: true }), 1 / 60);
      assert.equal(practice.mode, 'playing');
      assert.equal(practice.wave, wave);
      assert.equal(practice.run.practice, true);
      assert.equal(practice.run.bosses, 0);
      assert.equal(bossName(practice), expected[0]);
      quitToMenu(practice);
      step(practice, idleIntent({ start: true }), 1 / 60);
      assert.equal(regularEndless(practice), true);
      assert.equal(practice.wave, 1);
      assert.equal(practice.boss, null);
    }
  });

  it('keeps regular scores on loss and starts a separate daily without practice state', () => {
    const state = createGame(320, 568);
    state.best = 200;
    startBossPractice(state, 6);
    state.score = 9999;
    state.lives = 1;
    state.enemies = [makeEnemy({ x: state.shipX, y: state.shipY })];
    collide(state, 1 / 60);
    assert.equal(state.mode, 'over');
    assert.equal(state.run.bosses, 0);
    assert.equal(state.best, 200);
    quitToMenu(state);
    prepareEndless(state, { daily: true, dateKey: '2028-02-29' });
    step(state, idleIntent({ start: true }), 1 / 60);
    assert.equal(state.run.daily, true);
    assert.equal(state.run.practice, false);
    assert.equal(state.score, 0);
  });

  it('an old or malformed save never opens practice or replaces the current run', () => {
    const state = createGame(320, 568);
    for (const wave of [-3, 0, 1, 2, 4, 6.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      assert.equal(startBossPractice(state, wave), false);
      assert.equal(state.mode, 'ready');
      assert.equal(parseProfile(JSON.stringify({ lastBossWave: wave })).lastBossWave, null);
    }
    assert.equal(parseProfile('{}').lastBossWave, null);
    const record = recordRun({ ...FRESH_PROFILE, lastBossWave: 9 }, 8, 1, 0);
    assert.equal(parseProfile(JSON.stringify(record)).lastBossWave, 9);
  });
});

describe('aim and refill hints', () => {
  it('lines up the first target once and smoothly returns it to its regular pattern', () => {
    const state = createGame(390, 664, createRng(97));
    step(state, idleIntent({ start: true }), 1 / 60);
    for (let i = 0; i < 40 && !state.enemies.length; i++) step(state, idleIntent(), 1 / 60);
    const first = state.enemies[0];
    assert.ok(first);
    const x = state.shipX;
    alignOpeningTarget(state, FRESH_TUTORIAL);
    assert.equal(first.x, x);
    state.shipX += 50;
    alignOpeningTarget(state, FRESH_TUTORIAL);
    assert.equal(first.baseX, x);
    for (let i = 0; i < 90; i++) step(state, idleIntent(), 1 / 60);
    assert.equal(first.x, x);
    for (let i = 0; i < 120; i++) step(state, idleIntent(), 1 / 60);
    assert.notEqual(first.x, x);
    assert.equal(state.enemies[1]?.aimUntil, undefined);
  });

  it('only highlights the nearest visible box at 30 rounds or less without changing it', () => {
    const state = createGame(390, 664);
    step(state, idleIntent({ start: true }), 1 / 60);
    const box = { kind: 'ammo' as const, x: state.shipX, y: state.shipY - 10, amount: 50, id: 3, r: 22, vy: 70, spin: 0 };
    state.pickups = [{ ...box, id: 1, y: -50 }, { ...box, id: 2, y: 80 }, box, { ...box, kind: 'rapid', id: 4, y: state.shipY }];
    state.ammo = 31;
    assert.equal(nearestRefill(state), null);
    state.ammo = 30;
    assert.equal(nearestRefill(state), box);
    assert.equal(box.amount, 50);
    state.ammo = 0;
    assert.equal(nearestRefill(state), box);
    state.run.daily = true;
    assert.equal(nearestRefill(state), null);
  });

  it('keeps the opening of all 366 daily challenges independent of ship perks and training', () => {
    for (const entry of CALENDAR) {
      const opening = (ship: string, seed: number) => {
        const state = createGame(390, 664, createRng(seed));
        state.shipId = ship;
        prepareEndless(state, { daily: true, dateKey: '2028-' + entry.day });
        step(state, idleIntent({ start: true }), 1 / 60);
        assert.equal(regularEndless(state), false);
        for (let i = 0; i < 70; i++) {
          step(state, idleIntent({ firing: true }), 1 / 60);
          alignOpeningTarget(state, FRESH_TUTORIAL);
        }
        return [state.wave, state.campaignSector, state.shotsFired, state.ammo, state.lives, state.shieldHits, state.boss?.hp, state.inventory, state.enemies, state.pickups];
      };
      const classic = opening('classic', 1);
      for (const ship of ['ember', 'violet', 'gold', 'megadark']) {
        assert.deepEqual(opening(ship, 4), classic, entry.day + ' ' + ship);
      }
    }
  });
});
