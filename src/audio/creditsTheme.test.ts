import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CREDITS_BARS, CREDITS_CHORDS, CREDITS_SECONDS, CREDITS_STEPS, CREDITS_THEME, creditsStep } from './creditsTheme';

describe('credits theme', () => {
  it('is 60 to 90 seconds and loops on its own tonic', () => {
    assert.ok(CREDITS_SECONDS >= 60 && CREDITS_SECONDS <= 90, `${CREDITS_SECONDS}`);
    assert.equal(CREDITS_CHORDS.length, CREDITS_BARS);
    assert.equal(CREDITS_THEME.length, CREDITS_BARS);
    assert.deepEqual(CREDITS_CHORDS[CREDITS_BARS - 1], CREDITS_CHORDS[0]);
  });

  it('repeats exactly each cycle, so the loop has no seam', () => {
    for (const step of [0, 8, 33, 100, CREDITS_STEPS - 1]) {
      assert.deepEqual(creditsStep(step), creditsStep(step + CREDITS_STEPS));
    }
  });

  it('builds to the climax and settles', () => {
    const level = (bar: number) => creditsStep(bar * 8).filter((note) => note.voice === 'pad').reduce((n, note) => n + note.gain, 0);
    assert.ok(level(13) > level(1));
    assert.ok(level(13) > level(18));
    const timpani = (from: number, to: number) => Array.from({ length: (to - from) * 8 }, (_, i) => creditsStep(from * 8 + i)).flat().filter((note) => note.voice === 'timpani').length;
    assert.equal(timpani(0, 4), 0);
    assert.ok(timpani(12, 16) > timpani(8, 12));
  });

  it('keeps every note finite, audible and short enough to end before the loop', () => {
    for (let step = 0; step < CREDITS_STEPS; step += 1) {
      for (const note of creditsStep(step)) {
        assert.ok(Number.isFinite(note.freq) && note.freq > 20 && note.freq < 12000);
        assert.ok(note.gain > 0 && note.gain < 1);
        assert.ok(note.dur > 0 && note.dur < 5);
        assert.ok(note.attack <= note.dur);
      }
    }
  });
});
