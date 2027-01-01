import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BOSS_MERCY_FLOOR,
  CAMPAIGN_BOSS_SCALE,
  CAMPAIGN_MINI_SCALE,
  advanceComms,
  beginCampaign,
  bossMercy,
  bossPool,
  campaignBossHp,
  onCampaignBossDown,
  resumeCheckpoint,
  tickCampaign,
} from './campaign';
import { prepareEndless, spawnEndlessBoss } from './endless';
import { scaledHp } from './threat';
import { checkpointLabel, clearCheckpoint, loadCheckpoint, parseCheckpoint, saveCheckpoint } from './checkpoint';
import { createGame, idleIntent, step } from './logic';
import type { GameState } from './types';
import { memoryStore } from '../ui/kv';

/** Read every queued line so the sector is live. */
function advanceToQuiet(state: GameState): void {
  for (let i = 0; i < 40 && (state.commsText || state.commsQueue.length > 0); i += 1) advanceComms(state);
  state.introTimer = 0;
}

/** End the run the way play does: one fatal shot on a ship with no shield. */
function loseRun(state: GameState): void {
  state.mode = 'playing';
  state.hold = false;
  state.lives = 1;
  state.shieldHits = 0;
  state.invuln = 0;
  state.enemyBullets.push({ id: 9000 + state.enemyBullets.length, x: state.shipX, y: state.shipY, vx: 0, vy: 0, r: 6, color: '#fff' });
  step(state, idleIntent(), 0.016);
  assert.equal(state.mode, 'over', 'the run is lost');
}

describe('campaign checkpoints', () => {
  it('stores a checkpoint in local storage and ignores a broken one', async () => {
    const saved = { kind: 'finale' as const, sector: 5, score: 12840, ammo: 86, lives: 2, shieldHits: 1 };
    const store = memoryStore();
    await saveCheckpoint(store, saved);
    assert.equal((await loadCheckpoint(store))?.ammoDoubled, false);
    assert.equal((await loadCheckpoint(store))?.score, 12840);
    await saveCheckpoint(store, { ...saved, ammoDoubled: true });
    assert.equal((await loadCheckpoint(store))?.ammoDoubled, true);
    assert.equal(checkpointLabel(saved, true), 'Vera · 12,840');
    assert.equal(checkpointLabel({ ...saved, wave: 1 }), 'Unknown destination · 12,840');
    assert.equal(parseCheckpoint('nope'), null);
    assert.equal(parseCheckpoint('{"kind":"sector","sector":9,"score":1,"ammo":1,"lives":1,"shieldHits":0}'), null);
    await clearCheckpoint(store);
    assert.equal(await loadCheckpoint(store), null);
  });

  it('remembers the start of the next sector with the score, ammo, lives, and shields', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 0);
    state.campaignStage = 'boss';
    state.score = 2400;
    state.ammo = 150;
    state.lives = 2;
    state.shieldHits = 0;
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.campaignSector, 1);
    assert.equal(state.ammoDoubled, false);
    assert.deepEqual(state.checkpoint, { kind: 'sector', sector: 1, score: 2400, ammo: 150, lives: 2, shieldHits: 0, ammoDoubled: false, wave: 1 });
  });

  it('snapshots the finale before the fight strips the shield', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 5);
    state.campaignStage = 'boss';
    state.score = 12840;
    state.ammo = 86;
    state.lives = 2;
    state.shieldHits = 1;
    state.modShield = true;
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.campaignStage, 'finale');
    assert.equal(state.shieldHits, 0);
    assert.equal(state.ammoDoubled, true);
    assert.deepEqual(state.checkpoint, { kind: 'finale', sector: 5, score: 12840, ammo: 86, lives: 2, shieldHits: 1, ammoDoubled: true, wave: 1 });
  });

  it('resumes a finale checkpoint with the saved score, ammo, and shields, and all three lives', () => {
    const state = createGame(390, 700);
    state.ammo = 10;
    state.lives = 1;
    resumeCheckpoint(state, { kind: 'finale', sector: 5, score: 12840, ammo: 86, lives: 2, shieldHits: 1, ammoDoubled: true });
    assert.equal(state.campaignStage, 'finale');
    assert.equal(state.runKind, 'campaign');
    assert.equal(state.score, 12840);
    assert.equal(state.ammo, 86);
    assert.equal(state.lives, 3);
    assert.equal(state.shieldHits, 1);
    // Stage 1 is bare: the held shield carries over but is not an upgrade.
    assert.equal(state.modShield, false);
    assert.equal(state.checkpoint?.kind, 'finale');
    assert.equal(state.ammoDoubled, true);
    assert.equal(state.modSides, false);
  });

  it('gives every retry all three lives, however few the checkpoint was reached with', () => {
    for (const saved of [
      { kind: 'breakout' as const, sector: 0 },
      { kind: 'sector' as const, sector: 1, wave: 6 },
      { kind: 'shatter' as const, sector: 2 },
      { kind: 'finale' as const, sector: 5, wave: 4 },
    ]) {
      const state = createGame(390, 700);
      state.lives = 0;
      state.mode = 'over';
      resumeCheckpoint(state, { ...saved, score: 100, ammo: 40, lives: 1, shieldHits: 0, ammoDoubled: false });
      assert.equal(state.lives, 3, `${saved.kind} retry`);
      // The stored copy agrees, so a later Continue from the menu starts the same way.
      assert.equal(state.checkpoint?.lives, 3, `${saved.kind} stored checkpoint`);
      assert.equal(state.mode, 'playing');
    }
  });

  it('marks a checkpoint at the sector boss and retries the fight, not the five waves before it', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 1);
    advanceToQuiet(state);
    state.campaignWave = 10;
    state.waveSpawned = 99;
    state.enemies = [];
    state.score = 4200;
    state.ammo = 90;
    state.lives = 1;
    tickCampaign(state, 0.016);
    assert.equal(state.campaignStage, 'boss');
    assert.deepEqual(state.checkpoint, { kind: 'sector', sector: 1, score: 4200, ammo: 90, lives: 1, shieldHits: 0, ammoDoubled: false, wave: 11 });

    const saved = state.checkpoint!;
    assert.deepEqual(parseCheckpoint(JSON.stringify(saved)), saved, 'the boss checkpoint survives a save and load');
    state.lives = 0;
    state.mode = 'over';
    resumeCheckpoint(state, saved);
    assert.equal(state.mode, 'playing');
    assert.equal(state.campaignStage, 'boss');
    assert.equal(state.campaignSector, 1);
    assert.equal(state.campaignWave, 10, 'the boss keeps the last wave\u2019s threat');
    assert.equal(state.lives, 3);
    assert.equal(state.ammo, 90);
    assert.equal(state.checkpoint?.wave, 11, 'a second loss retries the boss again');
    assert.equal(state.commsQueue.length, 0, 'no sector opening lines before the boss');

    // The boss arrives after its own taunt, with no grunt wave in front of it.
    let grunts = 0;
    for (let i = 0; i < 600 && !state.boss; i += 1) {
      if (state.hold) advanceComms(state);
      tickCampaign(state, 0.05);
      grunts = Math.max(grunts, state.enemies.length);
    }
    assert.ok(state.boss, 'the boss spawned');
    assert.equal(grunts, 0);
  });

  it('gives campaign bosses a longer fight and leaves the Endless pools alone', () => {
    for (let sector = 0; sector < 6; sector += 1) {
      assert.equal(campaignBossHp(sector, false), Math.round(bossPool(sector, false) * CAMPAIGN_BOSS_SCALE));
      assert.equal(campaignBossHp(sector, true), Math.round(bossPool(sector, true) * CAMPAIGN_MINI_SCALE));
      assert.ok(campaignBossHp(sector, false) >= bossPool(sector, false) * 2);
    }
    const endless = createGame(390, 700);
    prepareEndless(endless, { daily: false });
    endless.mode = 'playing';
    endless.wave = 6;
    endless.campaignSector = 0;
    endless.campaignStage = 'boss';
    spawnEndlessBoss(endless);
    assert.equal(endless.boss?.maxHp, scaledHp(bossPool(0, false), endless));
  });

  it('eases a sector boss with every retry in a row, down to its old health and no further', () => {
    assert.equal(bossMercy(0), 1);
    assert.ok(Math.abs(bossMercy(1) - 0.85) < 1e-9);
    assert.ok(bossMercy(2) < bossMercy(1));
    assert.equal(bossMercy(4), BOSS_MERCY_FLOOR);
    assert.equal(bossMercy(40), BOSS_MERCY_FLOOR);
    for (let sector = 0; sector < 6; sector += 1) {
      // The floor is the old pool: retries never make a boss easier than it used to be.
      assert.equal(campaignBossHp(sector, false, 40), bossPool(sector, false));
      // Mini-bosses have no boss checkpoint and no easing.
      assert.equal(campaignBossHp(sector, true, 40), campaignBossHp(sector, true));
    }

    const state = createGame(390, 700);
    beginCampaign(state, 1);
    advanceToQuiet(state);
    state.campaignWave = 10;
    state.waveSpawned = 99;
    state.enemies = [];
    state.bossLosses = 7;
    tickCampaign(state, 0.016);
    assert.equal(state.campaignStage, 'boss');
    assert.equal(state.bossLosses, 0, 'a fresh arrival at the boss starts the count again');
    const saved = state.checkpoint!;
    const bossHp = (): number => {
      for (let i = 0; i < 600 && !state.boss; i += 1) {
        if (state.hold) advanceComms(state);
        tickCampaign(state, 0.05);
      }
      assert.ok(state.boss);
      return state.boss.maxHp;
    };
    const first = bossHp();
    assert.equal(first, scaledHp(campaignBossHp(1, false), state));
    // Quitting to the menu and coming back with Continue is not a loss: the boss is as it was left.
    resumeCheckpoint(state, saved);
    assert.equal(state.bossLosses, 0);
    assert.equal(bossHp(), first);
    // Losing is: the checkpoint counts it the moment the run ends, and Retry finds the boss eased.
    loseRun(state);
    assert.equal(state.checkpoint?.losses, 1);
    resumeCheckpoint(state, state.checkpoint!);
    assert.equal(state.bossLosses, 1);
    assert.equal(state.checkpoint?.losses, 1, 'a retry adds nothing of its own');
    const second = bossHp();
    assert.equal(second, scaledHp(campaignBossHp(1, false, 1), state));
    assert.ok(second < first);
    loseRun(state);
    resumeCheckpoint(state, state.checkpoint!);
    assert.equal(state.bossLosses, 2);
    assert.ok(bossHp() < second);
    // Lost, then off to the menu: Continue later finds the same eased boss, and adds nothing.
    loseRun(state);
    const kept = parseCheckpoint(JSON.stringify(state.checkpoint));
    assert.equal(kept?.losses, 3);
    const later = createGame(390, 700);
    resumeCheckpoint(later, kept!);
    assert.equal(later.bossLosses, 3);
    assert.equal(later.checkpoint?.losses, 3);
    assert.equal(parseCheckpoint(JSON.stringify(saved))?.losses, undefined, 'a save from before the count reads as none');
    // Starting the sector over forgets the count.
    beginCampaign(state, 1);
    assert.equal(state.bossLosses, 0);
  });

  it('counts a loss only at a boss checkpoint', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 2);
    advanceToQuiet(state);
    const start = state.checkpoint;
    assert.equal(start?.wave, 1);
    loseRun(state);
    assert.equal(state.checkpoint, start, 'a loss in the waves changes nothing');
    assert.equal(state.checkpoint?.losses, undefined);
  });

  it('writes a sector checkpoint when breakout opens Cinder Reach', () => {
    const state = createGame(390, 700);
    state.runKind = 'campaign';
    state.mode = 'playing';
    state.campaignStage = 'breakout';
    state.breakoutCleared = true;
    state.score = 640;
    state.ammo = 180;
    state.lives = 3;
    state.shieldHits = 0;
    tickCampaign(state, 0.016);
    assert.equal(state.campaignStage, 'waves');
    assert.deepEqual(state.checkpoint, { kind: 'sector', sector: 0, score: 640, ammo: 180, lives: 3, shieldHits: 0, ammoDoubled: false, wave: 1 });
  });
});
