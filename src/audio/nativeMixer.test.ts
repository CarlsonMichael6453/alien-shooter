import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_AUDIO } from './arcade';
import { busVolume, fadeAt, musicIdle, musicTrack, musicVolume, NATIVE_POWERS, powerSound, sfxVolume, shotAllowed, shotSound, typeBlipVolume, voicesFor, VoiceRing } from './nativeMixer';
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
  assert.ok(bytes < 3.5 * 1024 * 1024, `${bytes} bytes`);
});

test('every world and every ship theme has a normal and a boss loop', () => {
  for (const world of Object.keys(WORLD_THEMES) as WorldId[]) {
    for (const boss of [false, true]) {
      const name = musicTrack('classic', boss, world);
      assert.ok(names.has(name), name);
      assert.ok(entries.find((e) => e.name === name)?.loop, `${name} loops`);
    }
  }
  for (const ship of SHIPS) {
    for (const boss of [false, true]) assert.ok(names.has(musicTrack(ship, boss, null)), musicTrack(ship, boss, null));
  }
  assert.equal(musicTrack('ember', false, null), 'music-ship-default');
  assert.equal(musicTrack('megadark', true, null), 'music-ship-megadark-boss');
  assert.equal(musicTrack('megadark', true, 'tide'), 'music-tide-boss');
  assert.equal(musicTrack('classic', false, 'credits'), 'music-credits');
  assert.ok(names.has('music-credits'));
  assert.ok(entries.find((e) => e.name === 'music-credits')?.loop);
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
  for (const name of ['hit', 'explosion', 'pickup', 'boss-intro', 'boss-attack', 'boss-down', 'boss-win', 'laser-charge', 'laser-loop', 'laser-tail', 'type-0', 'type-1', 'type-2']) {
    assert.ok(names.has(name), name);
  }
});

test('volume follows the settings and the mute switches', () => {
  assert.equal(busVolume(true, 0.5, 2), 0.25);
  assert.equal(busVolume(false, 1, 2), 0);
  assert.equal(busVolume(true, 1, 0.5), 1);
  assert.equal(musicVolume({ ...DEFAULT_AUDIO, musicOn: false }, 3), 0);
  assert.equal(sfxVolume({ ...DEFAULT_AUDIO, sfx: 0 }, 1.6), 0);
  assert.ok(typeBlipVolume({ ...DEFAULT_AUDIO, sfx: 0.5 }, 1) < sfxVolume({ ...DEFAULT_AUDIO, sfx: 0.5 }, 1));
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
