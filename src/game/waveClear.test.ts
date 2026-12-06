import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createRng } from './rng';
import {
  FRESH_WAVE_CLEAR,
  WAVE_CLEAR_FIRST,
  WAVE_CLEAR_LINES,
  WAVE_CLEAR_SKIP,
  loadWaveClear,
  nextWaveClearLine,
  parseWaveClear,
  pickWaveClear,
  setWaveClearMemory,
  waveClearMemory,
  type WaveClearMemory,
} from './waveClear';

describe('wave clear line', () => {
  beforeEach(() => setWaveClearMemory({ ...FRESH_WAVE_CLEAR }, null));

  it('says the original line only the very first time', () => {
    const first = pickWaveClear(FRESH_WAVE_CLEAR, () => 0.99);
    assert.equal(first.line?.text, 'That wave is down. Stay with me.');
    assert.equal(first.memory.firstDone, true);
    // Even a roll that would skip never skips the first.
    assert.equal(pickWaveClear(FRESH_WAVE_CLEAR, () => 0).line, WAVE_CLEAR_FIRST);
    // After that the original line never comes back.
    const rng = createRng(7);
    let memory: WaveClearMemory = first.memory;
    for (let i = 0; i < 400; i += 1) {
      const next = pickWaveClear(memory, () => rng.next());
      assert.notEqual(next.line?.text, WAVE_CLEAR_FIRST.text);
      memory = next.memory;
    }
  });

  it('never plays the same line twice in a row', () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const rng = createRng(seed);
      let memory: WaveClearMemory = { firstDone: true, last: -1, skippedLast: false };
      let lastText = '';
      for (let i = 0; i < 500; i += 1) {
        const next = pickWaveClear(memory, () => rng.next());
        if (next.line) {
          assert.notEqual(next.line.text, lastText, `seed ${seed} step ${i}`);
          lastText = next.line.text;
        }
        memory = next.memory;
      }
    }
  });

  it('uses every variation, and sometimes stays quiet but never twice running', () => {
    const rng = createRng(5);
    let memory: WaveClearMemory = { firstDone: true, last: -1, skippedLast: false };
    const seen = new Set<string>();
    let quiet = 0;
    let quietRun = 0;
    for (let i = 0; i < 600; i += 1) {
      const next = pickWaveClear(memory, () => rng.next());
      if (next.line) {
        seen.add(next.line.text);
        quietRun = 0;
      } else {
        quiet += 1;
        quietRun += 1;
        assert.ok(quietRun <= 1);
      }
      memory = next.memory;
    }
    assert.equal(seen.size, WAVE_CLEAR_LINES.length);
    assert.ok(quiet > 600 * 0.15 && quiet < 600 * 0.45, `quiet ${quiet}`);
    assert.ok(WAVE_CLEAR_SKIP > 0 && WAVE_CLEAR_SKIP < 0.5);
  });

  it('keeps every variation short, in voice, and free of reveal hints', () => {
    assert.ok(WAVE_CLEAR_LINES.length >= 6);
    const banned = /trust|promise|never leave|betray|secret|always be|little scout|prism|take|steal/i;
    const waveNumber = /\bfirst wave\b|\bsecond wave\b|\bwave \d+\b/i;
    assert.ok(WAVE_CLEAR_LINES.some((line) => line.text === "Sky's clear for now. Eyes up."));
    for (const line of WAVE_CLEAR_LINES) {
      assert.ok(line.text.length <= 48, line.text);
      assert.ok(line.mood === 'smiling' || line.mood === 'neutral');
      assert.doesNotMatch(line.text, banned, line.text);
      assert.doesNotMatch(line.text, waveNumber, line.text);
    }
  });

  it('remembers across sessions through the saved store', async () => {
    const saved = new Map<string, string>();
    const store = {
      getItem: async (key: string) => saved.get(key) ?? null,
      setItem: async (key: string, value: string) => void saved.set(key, value),
    };
    await loadWaveClear(store);
    assert.equal(nextWaveClearLine(() => 0.5)?.text, WAVE_CLEAR_FIRST.text);
    assert.equal(parseWaveClear([...saved.values()][0]).firstDone, true);
    // A new session reads the saved memory: the first line is spent.
    setWaveClearMemory({ ...FRESH_WAVE_CLEAR }, null);
    await loadWaveClear(store);
    assert.equal(waveClearMemory().firstDone, true);
    const line = nextWaveClearLine(() => 0.9);
    assert.ok(line && line.text !== WAVE_CLEAR_FIRST.text);
    assert.equal(parseWaveClear([...saved.values()][0]).last, WAVE_CLEAR_LINES.findIndex((l) => l.text === line.text));
  });

  it('reads damaged saves as a fresh player', () => {
    assert.deepEqual(parseWaveClear(null), FRESH_WAVE_CLEAR);
    assert.deepEqual(parseWaveClear('not json'), FRESH_WAVE_CLEAR);
    assert.equal(parseWaveClear('{"firstDone":true,"last":99}').last, -1);
  });
});
