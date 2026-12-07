import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_AUDIO } from './arcade';
import { busVolume, fadeAt, musicIdle, musicTrack, musicVolume, NATIVE_HEADROOM, NATIVE_POWERS, powerSound, sfxVolume, shotAllowed, shotSound, typeBlipVolume, voicesFor, VoiceRing } from './nativeMixer';
import { BOSS_BLAST_TAKES, bossBlastFile, EFFECT_TAKES, EFFECTS, effectFile } from './effects';
import { WORLD_THEMES, type WorldId } from './worldThemes';

const ROOT = join(__dirname, '..', '..');
const manifestText = readFileSync(join(__dirname, 'nativeAssets.ts'), 'utf8');
const entries = [...manifestText.matchAll(/'([\w-]+)': \{ asset: require\('\.\.\/\.\.\/assets\/audio\/([\w-]+\.m4a)'\), seconds: ([\d.]+)(, loop: true)?/g)].map((m) => ({
  name: m[1],
  file: m[2],
  seconds: Number(m[3]),
  loop: !!m[4],
}));
const names = new Set(entries.map((e) => e.name));
const SHIPS = ['classic', 'ember', 'violet', 'gold', 'superpink', 'festive', 'megadark'];

test('every rendered file exists and every file in assets/audio is in the manifest', () => {
  assert.ok(entries.length > 50);
  for (const e of entries) assert.ok(existsSync(join(ROOT, 'assets/audio', e.file)), e.file);
  const files = readdirSync(join(ROOT, 'assets/audio')).filter((f) => f.endsWith('.m4a'));
  assert.deepEqual(files.sort(), entries.map((e) => e.file).sort());
});

test('native audio stays small enough for the app bundle', () => {
  const bytes = entries.reduce((n, e) => n + statSync(join(ROOT, 'assets/audio', e.file)).size, 0);
  // Dec 2026: full songs (43 to 72 s a world) took the music from 2.5 to about 6 MB.
  assert.ok(bytes < 8 * 1024 * 1024, `${bytes} bytes`);
});

test('every world has a song and boss music, and the menus and credits have theirs', () => {
  for (const world of Object.keys(WORLD_THEMES) as WorldId[]) {
    for (const boss of [false, true]) {
      const name = musicTrack(boss, world);
      assert.ok(names.has(name), name);
      assert.ok(entries.find((e) => e.name === name)?.loop, `${name} loops`);
    }
  }
  assert.equal(musicTrack(true, 'tide'), 'music-tide-boss');
  assert.equal(musicTrack(false, null), 'music-cinder');
  assert.equal(musicTrack(false, 'credits'), 'music-credits');
  assert.equal(musicTrack(true, 'title'), 'music-title');
  for (const name of ['music-credits', 'music-title']) {
    assert.ok(names.has(name), name);
    assert.ok(entries.find((e) => e.name === name)?.loop, `${name} loops`);
  }
});

test('music loops are long enough not to wear thin', () => {
  for (const e of entries.filter((x) => x.name.startsWith('music-'))) {
    assert.ok(e.seconds >= (e.name.endsWith('-boss') ? 20 : 40), `${e.name}: ${e.seconds} s`);
  }
});

test('loops are whole AAC frames, so the decoder adds no gap at the loop point', () => {
  for (const e of entries.filter((x) => x.loop)) {
    const samples = Math.round(e.seconds * 44100);
    const off = samples % 1024;
    assert.ok(off <= 3 || off >= 1021, `${e.name}: ${samples} samples`);
  }
});

test('every ship has its shot and every power-up sound', () => {
  for (const ship of SHIPS) {
    assert.ok(names.has(shotSound(ship)), shotSound(ship));
    for (const kind of NATIVE_POWERS) assert.ok(names.has(powerSound(kind, ship)), powerSound(kind, ship));
  }
  assert.equal(powerSound('mystery', 'festive'), 'power-rapid-festive');
  for (const name of ['pickup', 'boss-intro', 'boss-attack', 'boss-down', 'boss-win', 'laser-charge', 'laser-loop', 'laser-tail', 'type-0', 'type-1', 'type-2']) {
    assert.ok(names.has(name), name);
  }
});

test('every named effect has each of its takes, and so do the boss blasts', () => {
  for (const name of EFFECTS) {
    for (let take = 0; take < EFFECT_TAKES[name]; take += 1) assert.ok(names.has(effectFile(name, take)), effectFile(name, take));
  }
  for (let take = 0; take < BOSS_BLAST_TAKES; take += 1) assert.ok(names.has(bossBlastFile(take)), bossBlastFile(take));
  assert.equal(effectFile('enemyPop', 2), 'enemy-pop-2');
  assert.equal(effectFile('bombTick', 9), 'bomb-tick-2');
  assert.equal(effectFile('shipHit'), 'ship-hit');
  assert.equal(bossBlastFile(3), 'boss-blast-1');
});

test('volume follows the settings and the mute switches', () => {
  assert.equal(busVolume(true, 0.5, 2), 0.25);
  assert.equal(busVolume(false, 1, 2), 0);
  assert.equal(busVolume(true, 1, 0.5), 1);
  assert.equal(musicVolume({ ...DEFAULT_AUDIO, musicOn: false }, 3), 0);
  assert.equal(sfxVolume({ ...DEFAULT_AUDIO, sfx: 0 }, 1.6), 0);
  assert.ok(typeBlipVolume({ ...DEFAULT_AUDIO, sfx: 0.5 }, 1) < sfxVolume({ ...DEFAULT_AUDIO, sfx: 0.5 }, 1));
  // Phones keep 3.5 dB of headroom: no limiter there to catch stacked sounds.
  assert.ok(Math.abs(sfxVolume(DEFAULT_AUDIO, 1) - DEFAULT_AUDIO.sfx * NATIVE_HEADROOM) < 1e-9);
  assert.ok(Math.abs(20 * Math.log10(NATIVE_HEADROOM) + 3.5) < 1e-9);
});

test('rapid fire keeps the synth spacing between shots', () => {
  assert.ok(shotAllowed(-1, 0, 'classic'));
  assert.equal(shotAllowed(1, 1.01, 'classic'), false);
  assert.ok(shotAllowed(1, 1.5, 'classic'));
});

test('voices are reused round robin and a sound can be rate limited', () => {
  const ring = new VoiceRing(3);
  assert.deepEqual([ring.take(0, 0), ring.take(0, 0), ring.take(0, 0), ring.take(0, 0)], [0, 1, 2, 0]);
  const hit = new VoiceRing(4);
  assert.equal(hit.take(1, 0.03), 0);
  assert.equal(hit.take(1.01, 0.03), -1);
  assert.equal(hit.take(1.05, 0.03), 1);
  assert.equal(voicesFor('shot-megadark'), 1);
  assert.equal(voicesFor('shot-default'), 4);
});

test('music stops when the game stops ticking it, and fades are linear', () => {
  assert.equal(musicIdle(10, 10.2), false);
  assert.equal(musicIdle(10, 10.5), true);
  assert.equal(fadeAt(0, 1, 0.25, 0.125), 0.5);
  assert.equal(fadeAt(1, 0, 0.25, 1), 0);
  assert.equal(fadeAt(0, 1, 0, 0), 1);
});
