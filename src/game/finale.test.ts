import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  FINALE_STAGES,
  FINALE_STAGE_HP,
  advanceComms,
  beginCampaign,
  beginFinale,
  finaleAlly,
  finaleStagePower,
  onCampaignBossDown,
  resumeCampaign,
  resumeCheckpoint,
  tickCampaign,
} from './campaign';
import { createGame } from './logic';
import { ALLY_RETURNS, BETRAYAL_LINES, ENDING_LINES, STORY_SECTORS, VERA_STAGE_FALLS } from './story';
import type { GameState } from './types';

/** Read every queued line, collecting who said what. */
function readAll(state: GameState, heard: { name: string; text: string }[]): void {
  for (let i = 0; i < 40 && state.commsText; i += 1) {
    heard.push({ name: state.commsName, text: state.commsText });
    advanceComms(state);
  }
}

/** Tick until the Prism Engine is up for the current stage, reading lines as they come. */
function toBoss(state: GameState, heard: { name: string; text: string }[]): void {
  for (let i = 0; i < 200 && !state.boss; i += 1) {
    readAll(state, heard);
    state.hold = false;
    tickCampaign(state, 0.1);
  }
  readAll(state, heard);
  assert.ok(state.boss, `stage ${state.finaleStage} Engine spawns`);
}

function mods(state: GameState) {
  return [state.modFire, state.modShield, state.modTorpedo, state.modSides, state.modLaser, state.modNova];
}

describe('seven-stage finale', () => {
  it('runs seven stages in order, one returning pilot per stage, with stacking upgrades', () => {
    const state = createGame(390, 700);
    beginFinale(state);
    const heard: { name: string; text: string }[] = [];
    toBoss(state, heard);
    assert.ok(BETRAYAL_LINES.every((line) => heard.some((h) => h.text === line.text)), 'betrayal plays before stage 1');
    for (let stage = 1; stage <= FINALE_STAGES; stage += 1) {
      assert.equal(state.finaleStage, stage);
      assert.equal(state.finalePower, finaleStagePower(stage));
      // Upgrades returned so far: stage n holds the first n-1 upgrades.
      assert.deepEqual(mods(state), [0, 1, 2, 3, 4, 5].map((i) => i < stage - 1), `stage ${stage} upgrades`);
      if (stage === 1) {
        assert.equal(state.vera, false, 'stage 1 has no ally');
        assert.equal(finaleAlly(state), -1);
      } else {
        assert.equal(state.vera, true, `stage ${stage} ally is flying`);
        assert.equal(finaleAlly(state), stage - 2);
        const pilot = STORY_SECTORS[stage - 2].bossVoice.name;
        assert.ok(heard.some((h) => h.name === pilot && h.text === ALLY_RETURNS[stage - 2].line), `${pilot} joins with a line`);
      }
      assert.equal(state.checkpoint?.kind, 'finale');
      assert.equal(state.checkpoint?.wave, stage, 'checkpoint holds the stage');
      // Beat the stage.
      state.boss = null;
      onCampaignBossDown(state);
      assert.equal(state.commsName, 'Vera');
      assert.equal(state.commsText, VERA_STAGE_FALLS[stage - 1].text, `Vera's line after stage ${stage}`);
      if (stage > 1) assert.equal(state.veraLeaving, true, 'the ally flies off once the stage is done');
      if (stage === FINALE_STAGES) break;
      toBoss(state, heard);
    }
    assert.equal(state.campaignCleared, true);
    // Her last line, the ally's exit and the short beat, then the ending.
    for (let i = 0; i < 100 && state.mode === 'playing'; i += 1) {
      readAll(state, heard);
      state.hold = false;
      tickCampaign(state, 0.1);
    }
    assert.equal(state.mode, 'over');
    assert.equal(state.introText, ENDING_LINES.join(' '));
    // Allies came in the order you met them.
    const order = heard.filter((h) => ALLY_RETURNS.some((a) => a.line === h.text)).map((h) => h.name);
    assert.deepEqual(order, STORY_SECTORS.map((place) => place.bossVoice.name));
  });

  it('keeps stage 1 bare and survivable, with HP and powers per stage', () => {
    assert.equal(FINALE_STAGE_HP.length, FINALE_STAGES);
    assert.ok(FINALE_STAGE_HP[0] <= Math.min(...FINALE_STAGE_HP));
    assert.ok(FINALE_STAGE_HP[6] >= Math.max(...FINALE_STAGE_HP));
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(finaleStagePower), [-1, 0, 1, 2, 3, 4, 5]);
    const state = createGame(390, 700);
    beginCampaign(state, 5);
    state.modShield = true;
    beginFinale(state);
    assert.deepEqual(mods(state), [false, false, false, false, false, false]);
  });

  it('gives every stage its own Vera line and every pilot a distinct join line', () => {
    assert.equal(VERA_STAGE_FALLS.length, 7);
    assert.equal(new Set(VERA_STAGE_FALLS.map((line) => line.text)).size, 7);
    assert.equal(new Set(ALLY_RETURNS.map((ally) => ally.line)).size, 6);
    ALLY_RETURNS.forEach((ally, i) => assert.equal(ally.faction, STORY_SECTORS[i].faction));
    for (let i = 1; i <= 7; i += 1) assert.ok(existsSync(`assets/vera/vera-finale-${i}.webp`));
  });

  it('restarts a death mid-finale at the same stage with its upgrades and ally', () => {
    const state = createGame(390, 700);
    beginFinale(state, 4);
    const heard: { name: string; text: string }[] = [];
    toBoss(state, heard);
    state.lives = 1;
    state.boss = null;
    resumeCampaign(state);
    assert.equal(state.finaleStage, 4);
    assert.deepEqual(mods(state), [true, true, true, false, false, false]);
    assert.equal(finaleAlly(state), 2, 'Old Murrow is back on the wing');
    toBoss(state, heard);
    assert.ok((state as GameState).boss);
  });

  it('resumes a saved finale checkpoint at its stage, skipping the betrayal', () => {
    const state = createGame(390, 700);
    resumeCheckpoint(state, { kind: 'finale', sector: 5, score: 9000, ammo: 70, lives: 2, shieldHits: 0, wave: 6 });
    assert.equal(state.campaignStage, 'finale');
    assert.equal(state.finaleStage, 6);
    assert.equal(state.checkpoint?.wave, 6);
    assert.deepEqual(mods(state), [true, true, true, true, true, false]);
    assert.equal(finaleAlly(state), 4);
    assert.equal(state.commsName, STORY_SECTORS[4].bossVoice.name);
    assert.equal(state.commsQueue.some((line) => BETRAYAL_LINES.some((b) => b.text === line.text)), false);
    assert.equal(state.score, 9000);
  });

  it('fires the Red Nova in the last stage', () => {
    const state = createGame(390, 700);
    beginFinale(state, 7);
    toBoss(state, []);
    const before = state.bullets.length;
    for (let i = 0; i < 40 && state.novaFlash <= 0; i += 1) {
      state.commsText = '';
      state.commsQueue = [];
      state.hold = false;
      tickCampaign(state, 0.1);
    }
    assert.ok(state.novaFlash > 0);
    assert.ok(state.bullets.filter((b) => b.tint === '#FF2A2A').length >= 12 || state.bullets.length - before >= 12);
  });
});
