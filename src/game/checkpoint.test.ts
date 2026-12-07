import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { beginCampaign, onCampaignBossDown, resumeCheckpoint, tickCampaign } from './campaign';
import { checkpointLabel, clearCheckpoint, loadCheckpoint, parseCheckpoint, saveCheckpoint } from './checkpoint';
import { createGame } from './logic';
import { memoryStore } from '../ui/kv';

describe('campaign checkpoints', () => {
  it('stores a checkpoint in local storage and ignores a broken one', async () => {
    const saved = { kind: 'finale' as const, sector: 5, score: 12840, ammo: 86, lives: 2, shieldHits: 1 };
    const store = memoryStore();
    await saveCheckpoint(store, saved);
    assert.equal((await loadCheckpoint(store))?.ammoDoubled, false);
    assert.equal((await loadCheckpoint(store))?.score, 12840);
    await saveCheckpoint(store, { ...saved, ammoDoubled: true });
    assert.equal((await loadCheckpoint(store))?.ammoDoubled, true);
    assert.equal(checkpointLabel(saved), 'Vera · 12,840');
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
