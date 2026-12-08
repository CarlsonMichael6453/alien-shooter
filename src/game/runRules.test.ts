import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bossPool } from './campaign';
import { dailyRun } from './dailyCalendar';
import {
  RUSH_STEP,
  applyUpgrade,
  beginEndlessWave,
  chooseUpgrade,
  endlessStage,
  endlessWorld,
  inventoryCap,
  onEndlessBossDown,
  openOffer,
  prepareEndless,
  scoreKill,
  spawnEndlessBoss,
  startEndlessRun,
  worldOrder,
} from './endless';
import { createGame, fireBoost, idleIntent, step } from './logic';
import { createRng } from './rng';
import { rollPower } from './enemies';
import { PLAIN_RULES, makeRules, themedDrop, type RunRules } from './runRules';
import { scaledHp } from './threat';
import { stateTwistScale, twistScale } from './twists';
import type { GameState } from './types';

function endless(seed = 3): GameState {
  const state = createGame(390, 700, createRng(seed));
  state.mode = 'playing';
  startEndlessRun(state);
  return state;
}

function daily(dateKey: string, seed = 3): GameState {
  const state = createGame(390, 700, createRng(seed));
  prepareEndless(state, { daily: true, dateKey });
  state.mode = 'playing';
  startEndlessRun(state);
  return state;
}

/** A regular run with one rule changed, for the rules that act during play. */
function withRules(partial: Partial<RunRules>, seed = 3): GameState {
  const state = endless(seed);
  state.run.rules = makeRules(partial);
  return state;
}

/** Plays an untouched fight and lists what was seen. */
function watch(state: GameState, frames: number): { shapes: Set<string>; powers: Set<string>; ammoBoxes: number[] } {
  const seen = new Set<number>();
  const shapes = new Set<string>();
  const powers = new Set<string>();
  const ammoBoxes: number[] = [];
  for (let i = 0; i < frames; i += 1) {
    step(state, idleIntent(), 1 / 30);
    state.lives = Math.max(state.lives, 1);
    state.invuln = 1;
    state.mode = 'playing';
    for (const enemy of state.enemies) {
      if (!seen.has(enemy.id)) {
        seen.add(enemy.id);
        shapes.add(enemy.shape);
      }
    }
    for (const pickup of state.pickups) {
      if (seen.has(-pickup.id)) continue;
      seen.add(-pickup.id);
      if (pickup.kind === 'ammo') ammoBoxes.push(pickup.amount);
      else powers.add(pickup.kind);
    }
  }
  return { shapes, powers, ammoBoxes };
}

describe('run rules in play', () => {
  it('leaves regular Endless on the plain rules', () => {
    const state = endless();
    assert.equal(state.run.rules, PLAIN_RULES);
    assert.equal(state.wave, 1);
    assert.equal(state.lives, 3);
    assert.deepEqual(state.inventory, []);
    assert.deepEqual(state.run.upgrades, {});
    assert.equal(fireBoost(state), 1);
    assert.equal(scoreKill(state, 100), 100);
  });

  it('starts a daily run with the day’s lives, power-ups and upgrades', () => {
    const moonshot = daily('2027-07-20');
    assert.equal(moonshot.lives, 1);
    assert.deepEqual(moonshot.inventory, ['shield', 'laser', 'missiles']);
    assert.equal(moonshot.run.bannerTitle, 'Moonshot');
    assert.equal(moonshot.run.bannerKicker, 'SPECIAL · JUL 20');
    assert.match(moonshot.run.bannerText, /One life/);

    const lucky = daily('2027-03-17');
    assert.equal(lucky.run.upgrades.lucky, 2);
    assert.equal(lucky.lives, 3);

    const gift = daily('2026-12-25');
    assert.equal(gift.run.bannerKicker, 'FROSTFALL · DEC 25');
    assert.equal(gift.inventory.length, 3);
    assert.equal(gift.run.upgrades.lucky, 1);
    assert.equal(gift.campaignSector, 4, 'opens in Rime Expanse');

    // Restarting the same day starts it the same way.
    moonshot.mode = 'over';
    moonshot.overTimer = 1;
    moonshot.inventory = [];
    step(moonshot, idleIntent({ restart: true }), 0.05);
    assert.equal(moonshot.lives, 1);
    assert.deepEqual(moonshot.inventory, ['shield', 'laser', 'missiles']);
  });

  it('opens with the day’s twists and stacks the loop twists on top', () => {
    const state = daily('2027-03-03');
    assert.deepEqual(state.run.rules.twists, ['hulls', 'bullets', 'fuse']);
    assert.deepEqual(stateTwistScale(state), twistScale(['hulls', 'bullets', 'fuse']));
    state.run.loop = 1;
    assert.deepEqual(stateTwistScale(state), twistScale(['hulls', 'bullets', 'fuse', 'hulls']));
  });

  it('makes every power-up the day’s kind or a shield, the boss’s drop included', () => {
    const state = withRules({ drops: 'laser' });
    state.powerCooldown = 0.1;
    const seen = watch(state, 6000);
    assert.deepEqual([...seen.powers].sort(), ['laser', 'shield'], 'lasers, and the shields the roll would have sent anyway');
    const boss = withRules({ drops: 'laser' });
    boss.campaignStage = 'boss';
    onEndlessBossDown(boss, 100, 100, 'bomb');
    assert.equal(boss.pickups[boss.pickups.length - 1].kind, 'laser');
    onEndlessBossDown(boss, 100, 100, 'shield');
    assert.equal(boss.pickups[boss.pickups.length - 1].kind, 'shield');
  });

  it('swaps every rolled power-up but a shield for the day’s kind', () => {
    const kinds = ['rapid', 'bomb', 'laser', 'shield', 'wingman', 'warp', 'missiles'] as const;
    for (const rolled of kinds) {
      assert.equal(themedDrop(PLAIN_RULES, rolled), rolled, 'a plain run sends what was rolled');
      assert.equal(themedDrop(null, rolled), rolled);
      assert.equal(themedDrop(makeRules({ drops: 'bomb' }), rolled), rolled === 'shield' ? 'shield' : 'bomb');
      assert.equal(themedDrop(makeRules({ drops: 'shield' }), rolled), 'shield');
    }
    // The share of shields is the plain game's: the theme takes none away and adds none.
    let shields = 0;
    for (let i = 0; i < 1000; i += 1) if (themedDrop(makeRules({ drops: 'warp' }), rollPower(i / 1000)) === 'shield') shields += 1;
    let plain = 0;
    for (let i = 0; i < 1000; i += 1) if (rollPower(i / 1000) === 'shield') plain += 1;
    assert.equal(shields, plain);
    assert.ok(plain > 100 && plain < 200);
  });

  it('builds every wave from one shape under a mix', () => {
    for (const [mix, shape] of [
      ['darts', 'dart'],
      ['saucers', 'saucer'],
      ['cruisers', 'cruiser'],
    ] as const) {
      const state = withRules({ mix });
      const seen = watch(state, 240);
      assert.deepEqual([...seen.shapes], [shape], mix);
    }
    assert.ok(watch(endless(), 240).shapes.size > 1, 'a regular run mixes its ships');
  });

  it('scales every kill and every boss by the day’s score rules', () => {
    const state = withRules({ score: 2 });
    assert.equal(scoreKill(state, 100), 200);
    const titans = withRules({ bossHp: 2, bossScore: 2 });
    const plain = endless();
    for (const run of [titans, plain]) {
      run.wave = 6;
      run.campaignSector = 0;
      run.campaignStage = 'boss';
      spawnEndlessBoss(run);
    }
    assert.equal(titans.boss?.maxHp, scaledHp(bossPool(0, false) * 2, titans));
    assert.ok(Math.abs(titans.boss!.maxHp - plain.boss!.maxHp * 2) <= 1, 'double, give or take rounding');
    onEndlessBossDown(titans, 100, 100, 'bomb');
    onEndlessBossDown(plain, 100, 100, 'bomb');
    assert.equal(titans.score, plain.score * 2);
  });

  it('never spends ammo and sends no boxes on a free-ammo day', () => {
    const state = withRules({ ammo: 'free' });
    const before = state.ammo;
    for (let i = 0; i < 120; i += 1) step(state, idleIntent({ firing: true }), 1 / 60);
    assert.ok(state.shotsFired > 10);
    assert.equal(state.ammo, before);
    state.ammoCooldown = 0.1;
    assert.deepEqual(watch(state, 900).ammoBoxes, []);
    const plain = endless();
    for (let i = 0; i < 120; i += 1) step(plain, idleIntent({ firing: true }), 1 / 60);
    assert.ok(plain.ammo < before);
  });

  it('halves or doubles the ammo boxes', () => {
    const sizes = (partial: Partial<RunRules>) => {
      const state = withRules(partial, 9);
      state.ammoCooldown = 0.1;
      return watch(state, 1500).ammoBoxes;
    };
    const plain = sizes({});
    const lean = sizes({ ammo: 'lean' });
    const rich = sizes({ ammo: 'rich' });
    assert.ok(plain.length > 3);
    assert.deepEqual(lean, plain.map((amount) => amount / 2));
    assert.deepEqual(rich, plain.map((amount) => amount * 2));
  });

  it('runs a boss rush in boss waves: 3, 6, 9, with a new world every second boss', () => {
    const state = daily('2027-10-10');
    assert.equal(state.run.rules.rush, true);
    assert.equal(state.wave, RUSH_STEP);
    const start = state.campaignSector;
    const stages: string[] = [];
    const worlds: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      stages.push(endlessStage(state.wave));
      worlds.push(state.campaignSector);
      assert.equal(state.campaignStage, endlessStage(state.wave));
      beginEndlessWave(state);
    }
    assert.deepEqual(stages, ['miniboss', 'boss', 'miniboss', 'boss', 'miniboss', 'boss']);
    assert.deepEqual(worlds, [start, start, (start + 1) % 6, (start + 1) % 6, (start + 2) % 6, (start + 2) % 6]);
    assert.equal(state.wave, RUSH_STEP * 7);
    // No grunt wave ever spawns: the first thing on the field is a boss.
    const fresh = daily('2027-10-10');
    let grunts = 0;
    for (let i = 0; i < 200 && !fresh.boss; i += 1) {
      step(fresh, idleIntent(), 1 / 30);
      grunts = Math.max(grunts, fresh.enemies.length);
    }
    assert.ok(fresh.boss, 'a boss on the first wave');
    assert.equal(grunts, 0);
  });

  it('runs the worlds backwards, or not at all', () => {
    assert.equal(worldOrder(makeRules({ reverse: true })), 'reverse');
    assert.equal(worldOrder(makeRules({ homeTurf: true })), 'stay');
    assert.equal(worldOrder(PLAIN_RULES), 'forward');
    assert.deepEqual([1, 7, 13, 19, 25, 31, 37].map((wave) => endlessWorld(5, wave, 'reverse')), [5, 4, 3, 2, 1, 0, 5]);
    assert.deepEqual([1, 7, 13, 100].map((wave) => endlessWorld(2, wave, 'stay')), [2, 2, 2, 2]);
    assert.deepEqual([1, 7, 13].map((wave) => endlessWorld(4, wave)), [4, 5, 0]);

    const fools = daily('2027-04-01');
    assert.equal(fools.campaignSector, 5);
    for (let i = 0; i < 6; i += 1) beginEndlessWave(fools);
    assert.equal(fools.campaignSector, 4, 'Umbral Deep, then Rime Expanse');

    const home = daily('2027-10-31');
    const world = home.campaignSector;
    for (let i = 0; i < 40; i += 1) beginEndlessWave(home);
    assert.equal(home.campaignSector, world);
    assert.equal(home.run.loop, 1, 'loops still count, so the twists still come');
  });

  it('lets a two-pick day take two cards from one offer', () => {
    const state = withRules({ picks: 2 });
    state.run.bosses = 1;
    openOffer(state);
    assert.equal(state.run.picksLeft, 2);
    state.run.offer = ['slot', 'wide', 'overclock'];
    assert.equal(chooseUpgrade(state, 1), 'wide');
    assert.deepEqual(state.run.offer, ['slot', 'overclock'], 'the other two stay up');
    assert.equal(chooseUpgrade(state, 0), 'slot');
    assert.equal(state.run.offer, null);
    assert.equal(state.run.picksLeft, 0);
    assert.equal(state.run.upgrades.wide, 1);
    assert.equal(state.run.upgrades.slot, 1);

    const plain = endless();
    plain.run.bosses = 1;
    openOffer(plain);
    plain.run.offer = ['slot', 'wide', 'overclock'];
    chooseUpgrade(plain, 1);
    assert.equal(plain.run.offer, null, 'a regular run takes one');
  });

  it('hands out no cards on a no-upgrade day', () => {
    const state = withRules({ noUpgrades: true });
    state.campaignStage = 'boss';
    onEndlessBossDown(state, 100, 100, 'bomb');
    assert.equal(state.run.offerPending, false);
    const plain = endless();
    plain.campaignStage = 'boss';
    onEndlessBossDown(plain, 100, 100, 'bomb');
    assert.equal(plain.run.offerPending, true);
  });

  it('keeps Hull Repair inside the day’s lives', () => {
    const glass = daily('2027-07-20');
    assert.equal(glass.lives, 1);
    for (let boss = 1; boss <= 12; boss += 1) {
      glass.run.bosses = boss;
      openOffer(glass);
      assert.ok(!glass.run.offer!.includes('repair'), 'no repair on a one-life day');
      glass.run.offer = null;
    }
    applyUpgrade(glass, 'repair');
    assert.equal(glass.lives, 1);

    const two = withRules({ lives: 2 });
    two.lives = 1;
    applyUpgrade(two, 'repair');
    assert.equal(two.lives, 2);
    applyUpgrade(two, 'repair');
    assert.equal(two.lives, 2);
  });

  it('brings the shield back each wave on a fortress day', () => {
    const state = withRules({ fortress: true });
    state.shieldHits = 0;
    beginEndlessWave(state);
    assert.equal(state.shieldHits, 1);
    beginEndlessWave(state);
    assert.equal(state.shieldHits, 1, 'one charge, not a pile of them');
    const plain = endless();
    plain.shieldHits = 0;
    beginEndlessWave(plain);
    assert.equal(plain.shieldHits, 0);
  });

  it('speeds the guns and the drops by the day’s rates', () => {
    assert.equal(fireBoost(withRules({ fire: 1.5 })), 1.5);
    const fast = withRules({ dropRate: 2 });
    const plain = endless();
    for (const run of [fast, plain]) {
      run.powerCooldown = 0.01;
      step(run, idleIntent(), 0.05);
    }
    assert.ok(Math.abs(fast.powerCooldown - plain.powerCooldown / 2) < 1e-9);
  });

  it('fits the starting power-ups into the slots the ship has', () => {
    const state = daily('2026-12-25');
    assert.ok(state.inventory.length <= inventoryCap(state));
    assert.equal(dailyRun('2026-12-25').rules.kit.length, 3);
  });
});
