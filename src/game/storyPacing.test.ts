import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOSS_FX_COMMS, advanceComms, beginCampaign, beginFinale, onCampaignBossDown, tickCampaign } from './campaign';
import { BOSS_FX_LENGTH, BOSS_HIT_STOP, damageBoss } from './enemies';
import { createGame, idleIntent, step } from './logic';
import { AURELITH_LESSON, BETRAYAL_LINES, STORY_SECTORS, prismSocketLine } from './story';
import type { GameState } from './types';

function quiet(state: GameState): void {
  state.commsText = '';
  state.commsQueue = [];
  state.commsHold = false;
  state.hold = false;
  state.introTimer = 0;
}

function bossFight(sector: number): GameState {
  const state = createGame(390, 700);
  beginCampaign(state, sector);
  quiet(state);
  state.campaignStage = 'boss';
  state.campaignBriefed = true;
  tickCampaign(state, 0.1);
  assert.ok(state.boss, 'the boss spawns');
  return state;
}

describe('story pacing', () => {
  it('opens Cinder Reach with two lines instead of four', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 0);
    const heard = [state.commsText, ...state.commsQueue.map((line) => line.text)];
    assert.deepEqual(heard, AURELITH_LESSON.map((line) => line.text));
    assert.ok(heard.every((text) => text.length <= 130), 'each line fits a short read');
  });

  it("lets a mini-boss pilot's defeat line play over the next waves", () => {
    for (let sector = 0; sector < STORY_SECTORS.length; sector += 1) {
      const state = createGame(390, 700);
      beginCampaign(state, sector);
      quiet(state);
      state.campaignStage = 'miniboss';
      state.campaignBriefed = true;
      tickCampaign(state, 0.1);
      assert.ok(state.boss);
      onCampaignBossDown(state);
      assert.equal(state.commsText, STORY_SECTORS[sector].miniDefeat);
      assert.equal(state.commsHold, false, 'a bark');
      assert.equal(state.hold, false, 'the fight keeps going');
    }
  });

  it('keeps boss taunts as held lines, like a break', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 1);
    quiet(state);
    state.campaignStage = 'boss';
    state.campaignBriefed = false;
    tickCampaign(state, 0.1);
    assert.equal(state.commsText, STORY_SECTORS[1].taunt);
    assert.equal(state.commsHold, true);
    assert.equal(state.hold, true);
    assert.equal(state.boss, null, 'the boss waits for the taunt');
  });

  it('cuts a bark short when a held line is waiting', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 2);
    quiet(state);
    state.campaignStage = 'miniboss';
    state.campaignBriefed = true;
    tickCampaign(state, 0.1);
    onCampaignBossDown(state);
    assert.equal(state.commsHold, false);
    // The boss briefing arrives while the bark is still up.
    state.campaignStage = 'boss';
    state.campaignBriefed = false;
    state.enemies = [];
    state.waveSpawned = 99;
    state.introTimer = 0;
    tickCampaign(state, 0.1);
    assert.equal(state.commsText, STORY_SECTORS[2].taunt, 'the held line takes over');
    assert.equal(state.commsHold, true);
  });

  it('plays a boss kill before anyone speaks over it', () => {
    const state = bossFight(1);
    const boss = state.boss!;
    damageBoss(state, boss.hp + 1);
    assert.equal(state.boss, null);
    assert.ok(state.bossFx, 'the kill effect starts');
    assert.equal(state.bossFx?.key, 'bloom-hurt', 'the painted frame burns out');
    assert.ok(state.hitStop > 0 && state.hitStop <= BOSS_HIT_STOP);
    assert.ok(state.flash > 0);
    assert.equal(state.commsText, '', 'the socket line waits');
    const intent = idleIntent();
    let t = 0;
    while (state.bossFx && state.bossFx.t < BOSS_FX_COMMS - 0.05) {
      step(state, intent, 1 / 60);
      t += 1 / 60;
      assert.equal(state.commsText, '', `no line at ${t.toFixed(2)}s`);
      assert.ok(t < 3, 'the effect advances');
    }
    for (let i = 0; i < 12; i += 1) step(state, intent, 1 / 60);
    assert.equal(state.commsText, prismSocketLine('Shield').text, 'then the socket line');
  });

  it('freezes for a beat, then sets off chained blasts and clears itself', () => {
    const state = bossFight(0);
    const before = state.particles.length;
    damageBoss(state, state.boss!.hp + 1);
    const frozenAt = state.time;
    step(state, idleIntent(), 1 / 60);
    assert.equal(state.time, frozenAt, 'hit-stop holds the frame');
    for (let i = 0; i < 20; i += 1) step(state, idleIntent(), 1 / 60);
    assert.ok(state.particles.length > before, 'blasts went off');
    assert.ok((state.bossFx?.booms ?? 0) >= 2);
    for (let i = 0; i < Math.ceil(BOSS_FX_LENGTH * 60) + 30; i += 1) step(state, idleIntent(), 1 / 60);
    assert.equal(state.bossFx, null);
  });

  it("keeps Vera's own face through the betrayal until she says what she is", () => {
    const state = createGame(390, 700);
    beginFinale(state, 1);
    const forms: number[] = [state.commsForm];
    while (state.commsQueue.length > 0) {
      advanceComms(state);
      forms.push(state.commsForm);
    }
    assert.equal(BETRAYAL_LINES.length, 5, 'the turn is five lines now');
    const reveal = BETRAYAL_LINES.findIndex((line) => line.text.startsWith('I am Azhurel'));
    assert.ok(reveal > 0);
    forms.forEach((form, i) => assert.equal(form, i < reveal ? 0 : 1, `line ${i + 1}`));
  });
});
