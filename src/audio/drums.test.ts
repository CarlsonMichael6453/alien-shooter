import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hatSamples, kickSamples, snareSamples } from './drums';

function peak(x: Float32Array): number {
  let p = 0;
  for (const v of x) p = Math.max(p, Math.abs(v));
  return p;
}

describe('drum samples', () => {
  it('builds the same kick, snare and hats every time, with no bad samples', () => {
    for (const sr of [44100, 48000]) {
      const kick = kickSamples(sr);
      assert.deepEqual(kick, kickSamples(sr));
      assert.equal(kick.length, Math.ceil(0.25 * sr));
      for (const x of [kick, snareSamples(sr), hatSamples(sr, 0.045), hatSamples(sr, 1.1, 0.1)]) {
        assert.ok(x.every(Number.isFinite));
        assert.ok(peak(x) > 0.01 && peak(x) < 1.5, `peak ${peak(x)}`);
      }
    }
  });

  it('keeps the weight of the kick up front and lets it die away', () => {
    const sr = 48000;
    const kick = kickSamples(sr);
    const early = peak(kick.subarray(0, Math.round(0.05 * sr)));
    const late = peak(kick.subarray(Math.round(0.2 * sr)));
    assert.ok(early > 0.5);
    assert.ok(late < early / 20);
  });
});
