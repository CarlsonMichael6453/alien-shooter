import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGame } from './logic';
import { BETRAYAL_LINES } from './story';
import { FRESH_CAMPAIGN, beginBreakout, beginCampaign, beginFinale, beginShatter, mergeProgress, parseCampaign, progressFromState, type CampaignProgress } from './campaign';

/** What the game screen does every frame of a campaign run: fold the run's position into the save. */
function play(saved: CampaignProgress, start: (state: ReturnType<typeof createGame>) => void): CampaignProgress {
  const state = createGame(390, 700);
  start(state);
  return mergeProgress(saved, progressFromState(state));
}

describe('saved campaign progress', () => {
  it('only ever grows', () => {
    const far: CampaignProgress = { sector: 5, cleared: false, breakout: true, finale: false, belt: true };
    const near: CampaignProgress = { sector: 1, cleared: false, breakout: false, finale: false, belt: false };
    assert.deepEqual(mergeProgress(far, near), far);
    assert.deepEqual(mergeProgress(near, far), far);
    assert.deepEqual(mergeProgress(FRESH_CAMPAIGN, FRESH_CAMPAIGN), FRESH_CAMPAIGN);
    const done: CampaignProgress = { sector: 5, cleared: true, breakout: true, finale: true, belt: true, veraRevealed: true };
    assert.deepEqual(mergeProgress(done, near), done);
    assert.deepEqual(mergeProgress(near, done), done);
  });

  it('keeps the later worlds open when an earlier one is replayed', () => {
    // The pilot has reached Umbral Deep, the sixth world.
    let saved = play(FRESH_CAMPAIGN, (state) => beginCampaign(state, 5));
    assert.equal(saved.sector, 5);
    assert.equal(saved.breakout, true);
    assert.equal(saved.belt, true);
    // Then goes back to the second world from the sector list.
    saved = play(saved, (state) => beginCampaign(state, 1));
    assert.equal(saved.sector, 5, 'the worlds after Rosefall stay open');
    assert.equal(saved.belt, true);
    // The run on its own would have said world two: that is what used to be saved.
    const alone = play(FRESH_CAMPAIGN, (state) => beginCampaign(state, 1));
    assert.equal(alone.sector, 1);
  });

  it('keeps everything open when the Breakout is replayed after the ending', () => {
    const done: CampaignProgress = { sector: 5, cleared: true, breakout: true, finale: true, belt: true, veraRevealed: true };
    const after = play(done, (state) => beginBreakout(state));
    assert.deepEqual(after, done);
    // A Breakout in progress reports nothing unlocked: saved as it was, it sent the pilot back to the intro.
    const alone = play(FRESH_CAMPAIGN, (state) => beginBreakout(state));
    assert.equal(alone.breakout, false);
    assert.equal(alone.sector, 0);
  });

  it('opens the last stage once it has been reached, and keeps it open', () => {
    let saved = play(FRESH_CAMPAIGN, (state) => beginCampaign(state, 5));
    assert.equal(saved.finale, false);
    saved = play(saved, (state) => beginFinale(state));
    assert.equal(saved.finale, true);
    saved = play(saved, (state) => beginCampaign(state, 0));
    assert.equal(saved.finale, true);
    saved = play(saved, (state) => beginShatter(state, saved.sector));
    assert.equal(saved.finale, true);
    assert.equal(saved.sector, 5);
  });

  it('keeps the finale title secret until the revelation, then preserves it on replay', () => {
    const state = createGame(390, 700);
    beginFinale(state);
    const lockedName = progressFromState(state);
    assert.equal(lockedName.finale, true);
    assert.equal(lockedName.veraRevealed, undefined);
    state.commsText = BETRAYAL_LINES[BETRAYAL_LINES.length - 1].text;
    const seen = mergeProgress(lockedName, progressFromState(state));
    assert.equal(seen.veraRevealed, true);
    assert.equal(play(seen, beginBreakout).veraRevealed, true);
    assert.equal(parseCampaign(JSON.stringify(seen)).veraRevealed, true);
    assert.equal(parseCampaign('{"sector":5,"finale":true}').veraRevealed, undefined);
    assert.equal(parseCampaign('{"sector":5,"cleared":true}').veraRevealed, true);
  });

  it('still reads an old save', () => {
    const old = parseCampaign('{"sector":3,"cleared":false,"breakout":true}');
    assert.equal(mergeProgress(old, FRESH_CAMPAIGN).sector, 3);
  });
});
