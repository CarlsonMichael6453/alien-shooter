import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOSS_BLAST_TAKES, EFFECT_GAP, EFFECT_TAKES, EFFECTS, LOW_AMMO, bossBlastFile, effectFile, lowAmmoCrossed } from './effects';

describe('named effects', () => {
  it('gives every effect a spacing and at least one take, with distinct file names', () => {
    const files = new Set<string>();
    for (const name of EFFECTS) {
      assert.ok(EFFECT_GAP[name] > 0, name);
      assert.ok(EFFECT_TAKES[name] >= 1, name);
      for (let take = 0; take < EFFECT_TAKES[name]; take += 1) files.add(effectFile(name, take));
    }
    for (let take = 0; take < BOSS_BLAST_TAKES; take += 1) files.add(bossBlastFile(take));
    const expected = EFFECTS.reduce((n, name) => n + EFFECT_TAKES[name], 0) + BOSS_BLAST_TAKES;
    assert.equal(files.size, expected);
    for (const file of files) assert.match(file, /^[a-z]+(-[a-z0-9]+)*$/);
  });

  it('spaces chips so a spray of hits stays one sound, and the dry click under four a second', () => {
    assert.ok(EFFECT_GAP.chip >= 0.03);
    assert.ok(EFFECT_GAP.dryFire <= 0.25);
  });

  it('beeps for low ammo only on the way down through the mark', () => {
    assert.equal(lowAmmoCrossed(LOW_AMMO, LOW_AMMO - 1), true);
    assert.equal(lowAmmoCrossed(LOW_AMMO - 1, LOW_AMMO - 2), false);
    assert.equal(lowAmmoCrossed(LOW_AMMO - 5, LOW_AMMO + 40), false);
    assert.equal(lowAmmoCrossed(100, 99), false);
  });
});
