import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WORLD_THEMES, musicWorld, worldStep, worldStepSeconds, type WorldId } from './worldThemes';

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

  it('gives each world its own key and tempo', () => {
    const themes = Object.values(WORLD_THEMES);
    const signature = new Set(themes.map((theme) => `${theme.root}:${theme.step}:${theme.lead}`));
    assert.equal(signature.size, themes.length);
  });

  it('keeps every note in a sane range and loops after four bars', () => {
    for (const id of Object.keys(WORLD_THEMES) as WorldId[]) {
      const theme = WORLD_THEMES[id];
      assert.equal(theme.arp.length, 8, id);
      assert.equal(theme.bars.length, 4, id);
      for (const boss of [false, true]) {
        for (let step = 0; step < 32; step += 1) {
          const now = worldStep(theme, step, boss);
          const later = worldStep(theme, step + 32, boss);
          assert.deepEqual(now, later, `${id} loops`);
          if (now.lead) {
            assert.ok(now.lead.freq > 60 && now.lead.freq < 2500, `${id} lead ${now.lead.freq}`);
            assert.ok(now.lead.gain > 0 && now.lead.gain <= 0.6);
            assert.ok(now.lead.dur > 0 && now.lead.dur <= 0.3);
          }
          if (now.bass) assert.ok(now.bass.freq > 20 && now.bass.freq < 200, `${id} bass ${now.bass.freq}`);
        }
      }
    }
  });

  it('plays boss fights faster and harder over the same harmony', () => {
    for (const theme of Object.values(WORLD_THEMES)) {
      assert.ok(worldStepSeconds(theme, true) < worldStepSeconds(theme, false));
      const kicks = Array.from({ length: 8 }, (_, i) => worldStep(theme, i, true).kick).filter(Boolean).length;
      assert.equal(kicks, 4, `${theme.id} boss kick on every beat`);
      const lead = Array.from({ length: 8 }, (_, i) => worldStep(theme, i, true).lead).find((note) => note);
      assert.equal(lead?.voice, 'sawtooth');
    }
  });
});
