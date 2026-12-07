import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WORLD_THEMES, musicWorld, worldLoopSteps, worldStep, worldStepSeconds, type WorldId } from './worldThemes';

const base = { runKind: 'campaign' as const, mode: 'playing' as const, campaignStage: 'waves', campaignSector: 0, breakoutBoss: false };

describe('world music', () => {
  it('picks a theme for every place, in the campaign and in Endless', () => {
    assert.equal(musicWorld({ ...base, runKind: 'endless', campaignSector: 3 }), 'drift');
    assert.equal(musicWorld({ ...base, runKind: 'endless', mode: 'ready' }), null);
    assert.equal(musicWorld({ ...base, mode: 'ready' }), null);
    assert.equal(musicWorld({ ...base, campaignStage: 'breakout' }), 'breakout');
    assert.equal(musicWorld({ ...base, campaignStage: 'boss', breakoutBoss: true }), 'breakout');
    assert.equal(musicWorld({ ...base, campaignStage: 'shatter', campaignSector: 2 }), 'shatter');
    assert.equal(musicWorld({ ...base, campaignStage: 'finale', campaignSector: 5 }), 'finale');
    const worlds = [0, 1, 2, 3, 4, 5].map((sector) => musicWorld({ ...base, campaignSector: sector }));
    assert.deepEqual(worlds, ['cinder', 'rose', 'tide', 'drift', 'rime', 'umbra']);
  });

  it('gives each world its own key, tempo or lead voice', () => {
    const themes = Object.values(WORLD_THEMES);
    const signature = new Set(themes.map((theme) => `${theme.sections.A.chords.split(' ')[0]}:${theme.step}:${theme.lead}`));
    assert.equal(signature.size, themes.length);
  });

  it('keeps a step function that loops with the song', () => {
    for (const id of Object.keys(WORLD_THEMES) as WorldId[]) {
      const theme = WORLD_THEMES[id];
      for (const boss of [false, true]) {
        const steps = worldLoopSteps(theme, boss);
        assert.ok(steps >= 24 * 8, `${id} is at least 24 bars`);
        assert.deepEqual(worldStep(theme, 3, boss), worldStep(theme, 3 + steps, boss));
        assert.ok(worldStepSeconds(theme, boss) > 0.1);
      }
    }
  });
});
