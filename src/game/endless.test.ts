import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGame, idleIntent, step } from './logic';
import { createRng } from './rng';
import { localDateKey, msUntilDailyReset, resetsInLabel, utcDateKey } from './daily';
import { dailySetup } from './dailyCalendar';
import {
  LOOP_WAVES,
  beginEndlessWave,
  chooseUpgrade,
  endlessQuota,
  endlessStage,
  endlessWorld,
  inventoryCap,
  noteHit,
  openOffer,
  prepareEndless,
  scoreKill,
  startEndlessRun,
  syncWorld,
} from './endless';
import { offerUpgrades, UPGRADES } from './runUpgrades';
import { formatMultiplier, streakAfterHit, streakMultiplier } from './streak';
import { activeTwists, stateTwistScale, twistForLoop, twistScale, TWISTS } from './twists';
import { perkShipId, shipPerk } from './perks';
import { threatScales } from './threat';
import { SHIPS } from './ships';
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

/** Runs a scripted, untouched fight and records what spawned. */
function spawnLog(state: GameState, frames: number): string[] {
  const seen = new Set<number>();
  const log: string[] = [];
  for (let i = 0; i < frames; i += 1) {
    step(state, idleIntent(), 1 / 30);
    state.lives = 3;
    state.invuln = 1;
    for (const enemy of state.enemies) {
      if (seen.has(enemy.id)) continue;
      seen.add(enemy.id);
      log.push(`${enemy.shape}@${Math.round(enemy.x)}`);
    }
    for (const pickup of state.pickups) {
      if (seen.has(-pickup.id)) continue;
      seen.add(-pickup.id);
      log.push(`${pickup.kind}:${pickup.amount}@${Math.round(pickup.x)}`);
    }
  }
  return log;
}

describe('endless worlds', () => {
  it('flies the six campaign worlds in order, six waves each, with the mini-boss on 3 and the boss on 6', () => {
    const worlds = Array.from({ length: LOOP_WAVES + 1 }, (_, i) => endlessWorld(0, i + 1));
    assert.deepEqual(worlds.slice(0, 7), [0, 0, 0, 0, 0, 0, 1]);
    assert.equal(worlds[35], 5);
    assert.equal(worlds[36], 0, 'wave 37 loops back to Cinder Reach');
    assert.deepEqual([1, 2, 3, 4, 5, 6].map(endlessStage), ['waves', 'waves', 'miniboss', 'waves', 'waves', 'boss']);
    for (let wave = 1; wave <= 12; wave += 1) assert.equal(endlessStage(wave) !== 'waves', wave % 3 === 0, `wave ${wave}`);
  });

  it('points the campaign tables at the current world', () => {
    const state = endless();
    state.wave = 14;
    syncWorld(state);
    assert.equal(state.campaignSector, 2);
    assert.equal(state.campaignStage, 'waves');
    state.wave = 18;
    syncWorld(state);
    assert.equal(state.campaignStage, 'boss');
  });

  it('spawns the painted world bosses with their names', () => {
    const state = endless();
    state.wave = 12;
    syncWorld(state);
    state.enemies = [];
    state.waveSpawned = 0;
    step(state, idleIntent(), 0.05);
    assert.ok(state.boss);
    assert.equal(state.introText, 'Bloom Matriarch');
  });
});

describe('loop twists', () => {
  it('adds one twist per finished loop and cycles the list', () => {
    assert.equal(twistForLoop(0), null);
    assert.equal(twistForLoop(1)?.id, TWISTS[0].id);
    assert.equal(twistForLoop(TWISTS.length + 1)?.id, TWISTS[0].id);
    assert.deepEqual(activeTwists(2), [TWISTS[0].id, TWISTS[1].id]);
    const doubled = twistScale(activeTwists(TWISTS.length + 1));
    assert.ok(Math.abs(doubled.hp - 1.25 * 1.25) < 1e-9, 'hardened hulls stacks on the second cycle');
    const far = twistScale(activeTwists(60));
    assert.ok(far.bullet <= 1.9 && far.speed <= 1.75 && far.density <= 2.4, 'far loops stay capped');
  });

  it('shows a banner and toughens enemies past the threat cap when a new loop starts', () => {
    const state = endless();
    state.wave = LOOP_WAVES;
    syncWorld(state);
    const before = threatScales(state).hp;
    beginEndlessWave(state);
    assert.equal(state.run.loop, 1);
    assert.equal(state.campaignSector, 0);
    assert.ok(state.run.banner > 0);
    assert.equal(state.run.bannerTitle, TWISTS[0].name);
    assert.ok(threatScales(state).hp > before);
    assert.ok(stateTwistScale(state).hp > 1);
  });

  it('never touches the campaign', () => {
    const state = endless();
    state.run.loop = 4;
    state.runKind = 'campaign';
    assert.deepEqual(stateTwistScale(state), twistScale([]));
  });

  it('sends more ships per wave under Swarm Tide', () => {
    const state = endless();
    state.wave = 4;
    syncWorld(state);
    const plain = endlessQuota(state);
    state.run.loop = 3;
    assert.ok(endlessQuota(state) > plain);
  });
});

/** Runs `fn` with the process clock set to `zone`, then puts the old zone back. */
function withTimeZone<T>(zone: string, fn: () => T): T {
  const old = process.env.TZ;
  process.env.TZ = zone;
  try {
    return fn();
  } finally {
    if (old === undefined) delete process.env.TZ;
    else process.env.TZ = old;
  }
}

describe('daily challenge seeding', () => {
  it('keeps the old UTC key for reading older saves', () => {
    assert.equal(utcDateKey(new Date(Date.UTC(2026, 11, 5, 23, 59))), '2026-12-05');
    assert.equal(utcDateKey(new Date('2026-12-06T07:30:00-08:00')), '2026-12-06');
  });

  it('keys the day off the LOCAL calendar date and rolls over at local midnight', () => {
    withTimeZone('America/Los_Angeles', () => {
      // 11:59 pm Pacific on Dec 5 is already Dec 6 in UTC. The local day is still the 5th.
      assert.equal(localDateKey(new Date('2026-12-05T23:59:00-08:00')), '2026-12-05');
      assert.equal(utcDateKey(new Date('2026-12-05T23:59:00-08:00')), '2026-12-06');
      assert.equal(localDateKey(new Date('2026-12-06T00:00:00-08:00')), '2026-12-06');
    });
    withTimeZone('Pacific/Auckland', () => {
      // 8 am on Dec 6 in New Zealand is still Dec 5 in UTC.
      assert.equal(localDateKey(new Date('2026-12-06T08:00:00+13:00')), '2026-12-06');
      assert.equal(utcDateKey(new Date('2026-12-06T08:00:00+13:00')), '2026-12-05');
    });
  });

  it('gives players in different timezones the same daily run for the same calendar date', () => {
    const keys = ['America/Los_Angeles', 'Asia/Tokyo'].map((zone) => withTimeZone(zone, () => localDateKey(new Date(2026, 11, 5, 12, 0))));
    assert.deepEqual(keys, ['2026-12-05', '2026-12-05']);
    assert.deepEqual(dailySetup(keys[0]), dailySetup(keys[1]));
  });

  it('counts down to the next local midnight, including 23 and 25 hour daylight-saving days', () => {
    withTimeZone('America/Los_Angeles', () => {
      assert.equal(msUntilDailyReset(new Date('2026-12-05T22:30:00-08:00')), 90 * 60_000);
      assert.equal(resetsInLabel(new Date('2026-12-05T21:00:00-08:00')), 'Resets in 3h 0m');
      // Spring forward (Mar 8 2026): midnight to midnight is 23 hours.
      assert.equal(msUntilDailyReset(new Date(2026, 2, 8, 0, 0, 0)), 23 * 3_600_000);
      // Fall back (Nov 1 2026): 25 hours.
      assert.equal(msUntilDailyReset(new Date(2026, 10, 1, 0, 0, 0)), 25 * 3_600_000);
      // The last minute of the day is never zero or negative.
      assert.equal(resetsInLabel(new Date(2026, 11, 5, 23, 59, 40)), 'Resets in 1m');
    });
  });

  it('gives everyone the same setup, spawns and drops on the same day', () => {
    assert.deepEqual(dailySetup('2026-12-05'), dailySetup('2026-12-05'));
    const a = spawnLog(daily('2026-12-05', 1), 900);
    const b = spawnLog(daily('2026-12-05', 999), 900);
    assert.ok(a.length > 10);
    assert.deepEqual(a, b);
  });

  it('changes from day to day', () => {
    const days = ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].map((key) => JSON.stringify(spawnLog(daily(key), 600)));
    assert.ok(new Set(days).size > 1);
  });

  it('restarts the daily run on the same seed', () => {
    const state = daily('2026-12-05');
    const first = state.run.seed;
    state.mode = 'over';
    state.overTimer = 1;
    step(state, idleIntent({ restart: true }), 0.05);
    assert.equal(state.run.daily, true);
    assert.equal(state.run.seed, first);
  });

  it('turns ship perks off in the daily and the campaign, on in endless', () => {
    const state = endless();
    state.shipId = 'gold';
    assert.equal(perkShipId(state), 'gold');
    state.run.daily = true;
    assert.equal(perkShipId(state), 'classic');
    state.run.daily = false;
    state.runKind = 'campaign';
    assert.equal(perkShipId(state), 'classic');
  });
});

describe('upgrade picks', () => {
  it('offers three distinct cards, the same for the same seed and boss', () => {
    const a = offerUpgrades(42, 0, {}, 3);
    assert.equal(a.length, 3);
    assert.equal(new Set(a).size, 3);
    assert.deepEqual(offerUpgrades(42, 0, {}, 3), a);
    const many = new Set(Array.from({ length: 20 }, (_, i) => offerUpgrades(42, i, {}, 3).join()));
    assert.ok(many.size > 5);
    assert.ok(!a.includes('repair'), 'no repair at full health');
  });

  it('respects caps and fills with the score cache once everything is maxed', () => {
    const maxed = Object.fromEntries(UPGRADES.map((def) => [def.id, def.cap]));
    assert.deepEqual(offerUpgrades(7, 3, maxed, 3), ['cache', 'cache', 'cache']);
    const picks = offerUpgrades(7, 3, { pierce: 1, battery: 1 }, 3);
    assert.ok(!picks.includes('pierce') && !picks.includes('battery'));
  });

  it('opens after a boss falls, freezes the fight, and applies the pick', () => {
    const state = endless();
    state.run.bosses = 1;
    openOffer(state);
    assert.ok(state.run.offer);
    const enemyY = 120;
    state.enemies = [{ ...{ id: 99, kind: 'alien', shape: 'dart', x: 100, y: enemyY, baseX: 100, vx: 0, vy: 200, r: 14, rot: 0, rotSpeed: 0, phase: 0, wobbleAmp: 0, wobbleFreq: 1, tint: 0, score: 50, hp: 3, maxHp: 3, gun: 999 } }];
    step(state, idleIntent(), 0.05);
    assert.equal(state.enemies[0].y, enemyY, 'frozen while choosing');
    state.run.offer = ['slot', 'wide', 'overclock'];
    assert.equal(chooseUpgrade(state, 0), 'slot');
    assert.equal(state.run.offer, null);
    assert.equal(inventoryCap(state), 4);
    state.run.offer = ['slot', 'wide', 'overclock'];
    chooseUpgrade(state, 0);
    state.run.offer = ['slot', 'wide', 'overclock'];
    chooseUpgrade(state, 0);
    assert.equal(inventoryCap(state), 5, 'two extra slots at most');
  });

  it('resets upgrades with the run and keeps them deterministic in the daily', () => {
    const a = daily('2026-12-05');
    const b = daily('2026-12-05', 77);
    a.run.bosses = 2;
    b.run.bosses = 2;
    openOffer(a);
    openOffer(b);
    assert.deepEqual(a.run.offer, b.run.offer);
    a.run.upgrades = { wide: 2, pierce: 1, slot: 2 };
    startEndlessRun(a);
    // Back to what the day's run starts with, which is the same for everyone.
    assert.deepEqual(a.run.upgrades, daily('2026-12-05', 5).run.upgrades);
    assert.equal(a.run.upgrades.slot, undefined);
  });
});

describe('kill-streak multiplier', () => {
  it('grows every 10 kills to x4, drops a step on a shield hit and resets on a life lost', () => {
    assert.equal(streakMultiplier(0), 1);
    assert.equal(streakMultiplier(9), 1);
    assert.equal(streakMultiplier(10), 1.5);
    assert.equal(streakMultiplier(500), 4);
    assert.equal(streakAfterHit(34, true), 20);
    assert.equal(streakAfterHit(34, false), 0);
    assert.equal(formatMultiplier(2.5), 'x2.5');
    assert.equal(formatMultiplier(2), 'x2');
  });

  it('multiplies endless kill scores and leaves campaign scores alone', () => {
    const state = endless();
    for (let i = 0; i < 10; i += 1) assert.equal(scoreKill(state, 100), 100);
    assert.equal(scoreKill(state, 100), 150);
    noteHit(state, false);
    assert.equal(state.run.streak, 0);
    assert.equal(state.run.bestMultiplier, 1.5);
    state.run.loop = 1;
    assert.equal(scoreKill(state, 100), 125, 'each loop adds a quarter');
    state.runKind = 'campaign';
    state.run.streak = 50;
    assert.equal(scoreKill(state, 100), 100);
  });
});

describe('ship perks', () => {
  it('gives the three free score ships a distinct perk and the paid ships none', () => {
    const perks = SHIPS.filter((ship) => !ship.premium && ship.id !== 'classic').map((ship) => shipPerk(ship.id).id);
    assert.equal(new Set(perks).size, 3);
    assert.ok(perks.every((id) => id !== 'none'));
    for (const ship of SHIPS.filter((item) => item.premium)) assert.equal(shipPerk(ship.id).id, 'none');
    assert.equal(shipPerk('classic').id, 'none');
  });

  it('starts a Gold endless run with a shield', () => {
    const state = createGame(390, 700, createRng(2));
    state.shipId = 'gold';
    state.mode = 'playing';
    startEndlessRun(state);
    assert.equal(state.shieldHits, 1);
  });
});

it('an ammo pickup tops up ammo and never lands in a power-up slot', () => {
  const state = endless();
  const before = state.ammo;
  state.pickups.push({ id: 9001, kind: 'ammo', amount: 100, x: state.shipX, y: state.shipY, vy: 0, r: 22, spin: 0 });
  step(state, idleIntent(), 1 / 60);
  assert.ok(state.ammo >= before + 100 - 5);
  assert.ok(!(state.inventory as string[]).includes('ammo'));
  (state.inventory as string[]).push('ammo');
  state.pickups = [];
  step(state, idleIntent(), 1 / 60);
  assert.ok(!(state.inventory as string[]).includes('ammo'));
});

/**
 * A pilot who plays by sight: slides under the lowest ship on screen and fires only while
 * one is on screen. It cannot be hurt, so a wave that does not end is a stall, not a loss.
 */
function flyBySight(state: GameState, seconds: number, until: () => boolean): number {
  const dt = 1 / 60;
  let t = 0;
  while (t < seconds && !until()) {
    const seen = state.enemies.filter((enemy) => enemy.y + enemy.r > 0 && enemy.y - enemy.r < state.height);
    const target = seen.reduce<GameState['enemies'][number] | null>((low, enemy) => (!low || enemy.y > low.y ? enemy : low), null);
    step(
      state,
      idleIntent({
        moveActive: target != null,
        targetX: target ? target.x : state.shipX,
        targetY: state.shipY,
        firing: target != null || state.boss != null,
      }),
      dt,
    );
    state.lives = 3;
    state.invuln = 1;
    state.ammo = 200;
    if (state.run.offer) chooseUpgrade(state, 0);
    t += dt;
  }
  return t;
}

describe('Umbral Deep walkers', () => {
  /** Wave 31 is the first wave of the sixth world on a plain Endless run. */
  function umbral(seed: number): GameState {
    const state = endless(seed);
    state.wave = 31;
    state.waveSpawned = 0;
    syncWorld(state);
    assert.equal(state.campaignSector, 5);
    assert.equal(endlessStage(state.wave), 'waves');
    return state;
  }

  it('walks every walker down onto the screen', () => {
    const state = umbral(7);
    const walkers = new Map<number, number>();
    for (let i = 0; i < 60 * 8; i += 1) {
      step(state, idleIntent(), 1 / 60);
      state.lives = 3;
      state.invuln = 1;
      for (const enemy of state.enemies) {
        if (enemy.shape !== 'robot') continue;
        if (!walkers.has(enemy.id)) {
          walkers.set(enemy.id, i);
          assert.equal(enemy.phase, 0, 'a walker comes in with its muzzle beam dark');
        }
        // Two seconds after it is sent, the whole walker is below the top edge.
        if (i - walkers.get(enemy.id)! > 120) assert.ok(enemy.y - enemy.r > 0, `walker ${enemy.id} is still above the screen at y ${enemy.y.toFixed(1)}`);
      }
    }
    assert.ok(walkers.size >= 2, 'the wave sent walkers');
  });

  it('fires its straight-down shot only once it is on screen', () => {
    const state = umbral(7);
    let fired = false;
    for (let i = 0; i < 60 * 6 && !fired; i += 1) {
      const before = state.enemyBullets.length;
      const walkersBefore = state.enemies.filter((enemy) => enemy.shape === 'robot');
      step(state, idleIntent(), 1 / 60);
      state.lives = 3;
      state.invuln = 1;
      const shot = state.enemyBullets.slice(before).find((bullet) => bullet.vx === 0 && bullet.vy > 400);
      if (!shot) continue;
      fired = true;
      const from = walkersBefore.find((enemy) => Math.abs(enemy.x - shot.x) < 1);
      assert.ok(from, 'the fast straight shot came from a walker');
      assert.ok(from.y >= -from.r, 'and that walker was on screen');
    }
    assert.ok(fired, 'a walker fired');
  });

  it('lets a pilot who only shoots what is on screen clear the waves, for six different runs', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const state = umbral(seed);
      // Waves 31 and 32 are ordinary waves; 33 is the mini-boss.
      const took = flyBySight(state, 240, () => state.wave >= 33);
      assert.ok(state.wave >= 33, `seed ${seed}: stuck on wave ${state.wave} after ${took.toFixed(0)} s with ${state.enemies.length} ships left`);
    }
  });

  it('opens a daily that starts in Umbral Deep without a stall', () => {
    // Find a calendar day whose run starts in the sixth world with the world's own waves.
    let dateKey = '';
    for (let day = 1; day <= 366 && !dateKey; day += 1) {
      const date = new Date(Date.UTC(2028, 0, day));
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
      const setup = dailySetup(key);
      if (setup.startWorld === 5 && !setup.run.rules.rush && !setup.run.rules.mix && !setup.run.rules.reverse) dateKey = key;
    }
    assert.ok(dateKey, 'the calendar has a day that opens in Umbral Deep');
    const state = daily(dateKey);
    assert.equal(state.campaignSector, 5);
    const took = flyBySight(state, 240, () => state.wave >= 3);
    assert.ok(state.wave >= 3, `${dateKey}: stuck on wave ${state.wave} after ${took.toFixed(0)} s`);
  });
});

describe('a ceasefire for a first-run pilot', () => {
  /** An untouched opening: the ship sits still and never fires. It cannot be hurt, so the run goes on. */
  function watch(state: GameState, seconds: number, each?: () => void): { shots: number; seen: number } {
    const dt = 1 / 60;
    const ids = new Set<number>();
    const ships = new Set<number>();
    for (let t = 0; t < seconds; t += dt) {
      step(state, idleIntent(), dt);
      state.lives = 3;
      state.invuln = 1;
      for (const bullet of state.enemyBullets) ids.add(bullet.id);
      for (const enemy of state.enemies) if (enemy.y + enemy.r > 0 && enemy.y - enemy.r < state.height) ships.add(enemy.id);
      each?.();
    }
    return { shots: ids.size, seen: ships.size };
  }

  it('is off unless the screen asks for it: the opening shoots back as it always did', () => {
    for (const seed of [3, 11, 29]) {
      const state = endless(seed);
      const open = watch(state, 12);
      assert.ok(open.shots > 0, `seed ${seed}: nothing fired in the first 12 seconds of an ordinary run`);
    }
  });

  // Only the guns of ordinary ships are held. Ships still ram, and a boss, which an untouched run
  // meets after half a minute, still attacks; the screen ends the ceasefire before then.
  it('holds the guns of ordinary ships while it lasts, though the ships still arrive', () => {
    for (const seed of [3, 11, 29]) {
      const state = endless(seed);
      state.ceasefire = true;
      const held = watch(state, 12);
      assert.equal(held.shots, 0, `seed ${seed}: an enemy fired during the ceasefire`);
      assert.ok(held.seen > 0, `seed ${seed}: no ship came on screen`);
    }
  });

  it('makes the gun timers wait, so lifting it is not a volley', () => {
    const state = endless(3);
    state.ceasefire = true;
    watch(state, 4);
    const armed = state.enemies.filter((enemy) => enemy.gun < 900 && enemy.y >= -enemy.r);
    assert.ok(armed.length > 0, 'a ship with a gun is on screen');
    const before = new Map(armed.map((enemy) => [enemy.id, enemy.gun]));
    watch(state, 1);
    for (const enemy of state.enemies) {
      const was = before.get(enemy.id);
      if (was != null) assert.equal(enemy.gun, was, 'a held gun kept counting down');
    }
    state.ceasefire = false;
    let first = -1;
    let sameFrame = 0;
    const start = state.time;
    watch(state, 6, () => {
      if (first < 0 && state.enemyBullets.length > 0) {
        first = state.time - start;
        sameFrame = state.enemyBullets.length;
      }
    });
    assert.ok(first > 0, 'the guns answer once the ceasefire lifts');
    assert.ok(sameFrame <= 2, `${sameFrame} shots left on the very frame it lifted`);
  });

  it('ends with the run: a restart clears it', () => {
    const state = endless(5);
    state.ceasefire = true;
    state.mode = 'over';
    state.overTimer = 1;
    step(state, idleIntent({ restart: true, restartButton: true }), 1 / 60);
    assert.equal(state.mode, 'playing');
    assert.equal(state.ceasefire, false);
  });
});

