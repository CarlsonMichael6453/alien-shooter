import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TITLE_SCORE, WORLD_SCORES } from './scores';
import { BOSS_TEMPO, compileSong, harmonyUnder, midiHz, noteMidi, parseChord, type Song } from './songs';
import { WORLD_THEMES, worldLoopSteps, worldStep, worldStepSeconds } from './worldThemes';

const ALL: Song[] = [...Object.values(WORLD_SCORES), TITLE_SCORE];

describe('composed music', () => {
  it('reads note names and chords', () => {
    assert.equal(noteMidi('A4'), 69);
    assert.equal(noteMidi('C#5'), 73);
    assert.equal(noteMidi('Bb3'), 58);
    assert.ok(Math.abs(midiHz(69) - 440) < 1e-9);
    assert.deepEqual(parseChord('F#m'), { root: 6, tones: [0, 3, 7] });
    assert.deepEqual(parseChord('Bb').root, 10);
    assert.throws(() => noteMidi('H4'));
    assert.throws(() => parseChord('Cx'));
    // The harmony voice takes a chord tone a third to a sixth below.
    assert.equal(harmonyUnder(noteMidi('C5'), parseChord('F')), noteMidi('A4'));
  });

  it('compiles every song and its boss music without a bad bar', () => {
    for (const song of ALL) {
      for (const boss of [false, true]) {
        const { steps, stepSeconds, seconds } = compileSong(song, boss);
        assert.equal(steps.length % 8, 0, song.id);
        assert.ok(Math.abs(stepSeconds - song.step * (boss ? BOSS_TEMPO : 1)) < 1e-9);
        assert.ok(Math.abs(seconds - steps.length * stepSeconds) < 1e-9);
      }
    }
  });

  it('plays tunes long enough not to wear thin: 40 s or more a world, 20 s or more a boss', () => {
    for (const song of ALL) {
      const normal = compileSong(song, false).seconds;
      assert.ok(normal >= 40 && normal <= 80, `${song.id} ${normal.toFixed(1)} s`);
      if (song === TITLE_SCORE) continue;
      const boss = compileSong(song, true).seconds;
      assert.ok(boss >= 20 && boss <= 45, `${song.id} boss ${boss.toFixed(1)} s`);
    }
  });

  it('has a melody in every section, with sections that differ', () => {
    for (const song of ALL) {
      const leads = new Set<string>();
      for (const name of song.order) {
        const melody = song.sections[name].melody.replace(/\s+/g, ' ');
        leads.add(melody);
        assert.ok(/[A-G]/.test(melody), `${song.id}.${name} has notes`);
      }
      assert.ok(leads.size >= 3, `${song.id} has at least three different tunes`);
    }
  });

  it('keeps every note in a range a phone and the mix can take', () => {
    for (const song of ALL) {
      for (const boss of [false, true]) {
        for (const step of compileSong(song, boss).steps) {
          for (const note of [step.lead, step.harmony, step.arp, ...step.pad]) {
            if (!note) continue;
            assert.ok(note.freq >= 120 && note.freq <= 2400, `${song.id} ${note.freq}`);
            assert.ok(note.gain > 0 && note.gain <= 0.6, `${song.id} gain ${note.gain}`);
            assert.ok(note.dur > 0 && note.dur < 4, `${song.id} dur ${note.dur}`);
          }
          if (step.bass) assert.ok(step.bass.freq >= 50 && step.bass.freq <= 210, `${song.id} bass ${step.bass.freq}`);
        }
      }
    }
  });

  it('plays boss fights faster, with a kick on every beat', () => {
    for (const theme of Object.values(WORLD_THEMES)) {
      assert.ok(worldStepSeconds(theme, true) < worldStepSeconds(theme, false));
      const steps = worldLoopSteps(theme, true);
      let kicks = 0;
      for (let i = 0; i < steps; i += 1) if (worldStep(theme, i, true).kick > 0) kicks += 1;
      assert.ok(kicks >= steps / 4, `${theme.id} boss kicks ${kicks}/${steps}`);
    }
  });

  it('loops exactly', () => {
    for (const theme of Object.values(WORLD_THEMES)) {
      for (const boss of [false, true]) {
        const n = worldLoopSteps(theme, boss);
        for (const step of [0, 5, n - 1]) assert.deepEqual(worldStep(theme, step, boss), worldStep(theme, step + n, boss));
      }
    }
  });
});
