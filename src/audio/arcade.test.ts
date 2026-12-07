import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CEILING, ceilingCurve, LIMITER, MASTER_GAIN, laserIntent, parseAudioSettings, releaseAudioNodes } from './arcade';

describe('audio settings', () => {
  it('starts with music and effects on', () => {
    const settings = parseAudioSettings(null);
    assert.equal(settings.musicOn, true);
    assert.equal(settings.sfxOn, true);
    assert.equal(settings.vibrate, true);
    assert.ok(settings.music > 0 && settings.music <= 1);
    assert.ok(settings.sfx > 0 && settings.sfx <= 1);
  });

  it('keeps a saved mute and clamps the volumes', () => {
    const settings = parseAudioSettings('{"music":2,"sfx":-1,"musicOn":false,"sfxOn":true}');
    assert.equal(settings.music, 1);
    assert.equal(settings.sfx, 0);
    assert.equal(settings.musicOn, false);
    assert.equal(settings.sfxOn, true);
    assert.deepEqual(parseAudioSettings('nope').musicOn, true);
  });

  it('drops finished notes so a long campaign cannot fill the audio graph', () => {
    const ended: { fire: (() => void) | null } = { fire: null };
    const source = {
      addEventListener: (_type: string, listener: () => void) => {
        ended.fire = listener;
      },
    };
    const calls: string[] = [];
    const note = { disconnect: () => calls.push('note') };
    const gone = {
      disconnect: () => {
        calls.push('gone');
        throw new Error('already disconnected');
      },
    };
    releaseAudioNodes(source, [note, gone]);
    ended.fire?.();
    assert.deepEqual(calls, ['note', 'gone']);
  });

  it('plays the laser only while the beam is up and the run is not paused', () => {
    assert.equal(laserIntent(true, false), 'play');
    assert.equal(laserIntent(true, true), 'suspend');
    assert.equal(laserIntent(false, false), 'off');
    assert.equal(laserIntent(false, true), 'off');
  });

  it('raises the mix 13 dB into a limiter and a ceiling under -1 dBFS', () => {
    assert.ok(Math.abs(20 * Math.log10(MASTER_GAIN) - 13) < 0.01);
    assert.ok(LIMITER.ratio >= 12 && LIMITER.attack <= 0.005);
    assert.ok(20 * Math.log10(CEILING) < -1);
    const curve = ceilingCurve(2001);
    let max = 0;
    for (let i = 1; i < curve.length; i += 1) {
      assert.ok(curve[i] >= curve[i - 1], 'never folds back');
      max = Math.max(max, Math.abs(curve[i]));
    }
    assert.ok(max <= CEILING + 1e-6);
    // Quiet signals pass untouched: the shaper sees half the signal and gives it back whole.
    const at = (x: number) => curve[Math.round(((x / 2 + 1) / 2) * (curve.length - 1))];
    assert.ok(Math.abs(at(0.3) - 0.3) < 0.002);
    assert.ok(Math.abs(at(-0.5) + 0.5) < 0.002);
  });
});

