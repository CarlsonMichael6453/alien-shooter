import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createGame } from './logic';
import { FINALE_STAGES, GEM_LIFT, GEM_TRANSFER, beginFinale, onCampaignBossDown, resumeCampaign, tickCampaign } from './campaign';
import { PRISM_GEMS, prismArtKey, type BossFrame } from './bossArt';

type Game = ReturnType<typeof createGame>;

/** One campaign tick with the talk skipped. */
function tick(state: Game, dt = 0.05): void {
  state.commsText = '';
  state.commsQueue = [];
  state.hold = false;
  tickCampaign(state, dt);
}

function untilBoss(state: Game): void {
  for (let i = 0; i < 300 && !state.boss; i += 1) tick(state);
  assert.ok(state.boss, 'the Engine arrives');
}

function run(state: Game, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) tick(state);
}

/** Win the current stage and wait for the next one to open. */
function winStage(state: Game): void {
  const stage = state.finaleStage;
  state.boss = null;
  assert.equal(onCampaignBossDown(state), false);
  for (let i = 0; i < 200 && state.finaleStage === stage; i += 1) tick(state);
  assert.equal(state.finaleStage, stage + 1);
}

describe("Vera's gems", () => {
  it('has a painted frame for every gem count and pose', () => {
    for (let k = 0; k <= PRISM_GEMS.length; k += 1) {
      for (const frame of ['idle', 'attack', 'hurt'] as BossFrame[]) {
        const key = prismArtKey(k, frame);
        assert.ok(existsSync(`assets/bosses/${key}.webp`), `${key}: ${k} taken, ${frame}`);
      }
    }
    assert.equal(prismArtKey(0, 'attack'), 'prism-attack');
    assert.equal(prismArtKey(3, 'attack'), 'prism3-attack');
    assert.equal(prismArtKey(5, 'hurt'), 'prism5-hurt');
    assert.equal(prismArtKey(6, 'hurt'), 'prism6-hurt');
  });

  it('leaves her ship one at a time, in the order the pilots hand their powers back', () => {
    const state = createGame(390, 844);
    beginFinale(state);
    untilBoss(state);
    run(state, 3);
    assert.equal(state.finaleTaken, 0, 'stage 1 keeps all six');
    assert.equal(state.finaleTransferGem, -1);
    for (let stage = 2; stage <= FINALE_STAGES; stage += 1) {
      winStage(state);
      assert.equal(state.finaleTaken, stage - 2, `the stage ${stage} pilot's gem is still in her ship`);
      untilBoss(state);
      assert.equal(state.finaleTransferGem, stage - 2, 'its light starts for your ship as she arrives');
      const cues = state.cues.powerPickup;
      // The arrival banner, then the gem glows and lets go.
      run(state, 1.2 + GEM_LIFT + 0.1);
      assert.equal(state.finaleTaken, stage - 1, `stage ${stage}: ${stage - 1} gems gone`);
      assert.equal(state.cues.powerPickup, cues + 1, 'one pickup sound as it leaves her');
      run(state, GEM_TRANSFER);
      assert.equal(state.finaleTransferGem, -1, 'and it has landed');
      assert.equal(state.finaleTaken, stage - 1);
    }
    assert.equal(state.finaleTaken, PRISM_GEMS.length, 'the last stage has none left');
  });

  it('starts a stage from the list or a checkpoint with the light already on its way, and a restart with the gem gone', () => {
    const state = createGame(390, 844);
    beginFinale(state, 4);
    assert.equal(state.finaleTaken, 2, 'Ember and Bloom are gone; the Tide pilot is arriving');
    untilBoss(state);
    run(state, 1.2 + GEM_LIFT + 0.1);
    assert.equal(state.finaleTaken, 3);
    // A restart mid-stage (the restart path in logic.ts) brings the stage back without the flight.
    state.mode = 'playing';
    resumeCampaign(state);
    assert.equal(state.finaleStage, 4);
    assert.equal(state.finaleTaken, 3);
    untilBoss(state);
    assert.equal(state.finaleTransferGem, -1);
  });
});
