import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { laserIntent, parseAudioSettings, releaseAudioNodes } from './arcade';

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
});
