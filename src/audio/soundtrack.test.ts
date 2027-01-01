import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { cueLevel, recordingFor, type Cue } from './soundtrack';
import { musicWorld } from './worldThemes';
import { StreamedScore, TRANSITION_OUT_MS } from './streamedScore';

const tracks: Record<Cue, string> = {
  title: 'cosmic-frontier', breakout: 'neon-breach', cinder: 'alien-forge', rose: 'neon-bloom',
  tide: 'abyssal-current', shatter: 'asteroid-drift', drift: 'hollow-drift', rime: 'frozen-velocity',
  umbra: 'sector-breach', boss: 'abyssal-core', finale: 'final-confrontation', credits: 'quiet-horizons',
  prologue: 'mysterious-transmission', bossAlternate: 'nebula-overlord',
};

test('each scene has its intended AAC file and no diary or duplicate music is bundled', () => {
  const root = join(__dirname, '../../assets/soundtrack');
  const code = readFileSync(join(__dirname, 'soundtrackAssets.ts'), 'utf8');
  const archived = 'search-and-seize.m4a';
  assert.deepEqual(readdirSync(root).filter(f => f.endsWith('.m4a')).sort(), [...Object.values(tracks).map(n => n+'.m4a'), archived].sort());
  assert.ok(!code.includes(archived), 'the archived cue is deliberately not imported into the active bundle');
  const manifest = JSON.parse(readFileSync(join(__dirname, '../../docs/soundtrack-manifest.json'), 'utf8'));
  assert.equal(manifest.retiredTracks.length, 1);
  assert.equal(manifest.retiredTracks[0].title, 'Search and Seize');
  assert.equal(createHash('sha256').update(readFileSync(join(root, archived))).digest('hex'), manifest.retiredTracks[0].aacSha256);
  for (const [cue, name] of Object.entries(tracks)) {
    assert.ok(code.includes(cue + ": require('../../assets/soundtrack/" + name + ".m4a')"), cue);
    const data = readFileSync(join(root, name+'.m4a'));
    assert.equal(data.toString('ascii', 4, 8), 'ftyp');
    assert.ok(data.includes('mp4a') && data.indexOf('moov') < data.indexOf('mdat'));
  }
});


test('audio assets match the recorded edit and decode measurements', () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, '../../docs/soundtrack-manifest.json'), 'utf8')) as {
    tracks: { title: string, scene: string, sourceSha256: string, originalSeconds: number,
      editedSeconds: number, loop: boolean, start: number, end: number, overlap: number,
      seamDelta: number|null, aacSha256: string, aacBytes: number, decoded: string }[];
  };
  assert.equal(manifest.tracks.length, 14);
  assert.equal(new Set(manifest.tracks.map(t => t.title)).size, 14);
  assert.equal(manifest.tracks.filter(t => t.loop).length, 13);
  for (const t of manifest.tracks) {
    const filename = t.title.toLowerCase().replaceAll(' ', '-')+'.m4a';
    const data = readFileSync(join(__dirname, '../../assets/soundtrack', filename));
    assert.equal(data.length, t.aacBytes);
    assert.equal(createHash('sha256').update(data).digest('hex'), t.aacSha256);
    assert.match(t.sourceSha256, /^[0-9a-f]{64}$/);
    assert.ok(Math.abs(t.editedSeconds - (t.end-t.start-t.overlap)) < .001);
    if (t.loop) {
      assert.equal(t.overlap,.216);
      assert.ok(t.editedSeconds>t.originalSeconds*.9, 'keep the generated arrangement');
    } else {
      assert.equal(t.scene,'credits');
      assert.equal(t.originalSeconds,t.editedSeconds);
    }
    const m=t.decoded.match(/corr=(\d+\.\d+).*decoded (\d+\.\d+)s (-?\d+\.\d+)LUFS (-?\d+\.\d+)peak/);
    assert.ok(m, 'decode measurements');
    assert.ok(Number(m[1])>.998);
    assert.ok(Math.abs(Number(m[2])-t.editedSeconds)<.025);
    assert.ok(Number(m[3])>-16.2 && Number(m[3])<-15.8);
    assert.ok(Number(m[4])<-.8);
  }
});

test('the asteroid transit, the miners and changing boss phases stay distinct', () => {
  for (const runKind of ['endless', 'campaign'] as const) {
    const state = { runKind, mode: 'playing' as const, campaignStage: 'waves', campaignSector: 3, breakoutBoss: false };
    for (const [campaignSector, cue] of ['cinder','rose','tide','drift','rime','umbra'].entries()) {
      const world = musicWorld({ ...state, campaignSector });
      assert.equal(recordingFor(false, world), cue);
      assert.equal(recordingFor(true, world), campaignSector % 2 === 1 ? 'bossAlternate' : 'boss');
    }
    assert.equal(recordingFor(false, musicWorld({ ...state, campaignStage: 'shatter' })), 'shatter');
    assert.equal(recordingFor(false, musicWorld({ ...state, campaignStage: 'breakout' })), 'breakout');
    assert.equal(recordingFor(true, musicWorld({ ...state, breakoutBoss: true })), 'boss');
  }
  assert.equal(cueLevel('prologue'), 0.55);
  assert.equal(cueLevel('bossAlternate'), 1);
  for (const boss of [true,false]) for (const cue of ['title','finale','credits','prologue'] as const)
    assert.equal(recordingFor(boss, cue), cue);
});

test('one stream handles repeated ticks, pause, gesture retry, transitions and a decode failure', async () => {
  let plays = 0, changes = 0;
  let rejectOld!: (error: Error) => void;
  class Media {
    paused = true;
    loop = true;
    volume = 1;
    ended = false;
    set src(_: string) { changes++; }
    pause() { this.paused = true; }
    play() {
      plays++;
      this.paused = false;
      if (plays === 1) return Promise.reject({ name: 'NotAllowedError' });
      if (plays === 3) return new Promise<void>((_, reject) => { rejectOld = reject; });
      if (plays === 5) return Promise.reject({ name: 'NotSupportedError' });
      return Promise.resolve();
    }
  }
  const media = new Media();
  const score = new StreamedScore(cue => tracks[cue]);
  const before = Object.getOwnPropertyDescriptors(globalThis);
  const globals = { Audio: function() { return media; }, location: {protocol:'file:'}, document:{hidden:false} };
  try {
    Object.assign(globalThis, globals);
    const unlock = () => score.unlock({} as AudioContext, {} as GainNode);
    score.tick('title');
    assert.equal(score.needsGesture(), true);
    unlock();
    await Promise.resolve();
    assert.equal(score.needsGesture(), true);
    score.tick('title');
    assert.equal(plays, 1);
    unlock();
    for (let i=0;i<120;i++) score.tick('title');
    assert.equal(plays, 2);
    assert.equal(score.needsGesture(), false);
    score.pause();
    assert.ok(media.paused);
    score.tick('title');
    assert.equal(changes, 1);
    score.tick('finale');
    rejectOld(new Error('previous track was replaced'));
    await new Promise(resolve => setTimeout(resolve, TRANSITION_OUT_MS + 30));
    assert.equal(score.tick('finale'), true);
    assert.equal(plays, 4);
    score.tick('boss');
    await new Promise(resolve => setTimeout(resolve, TRANSITION_OUT_MS + 30));
    assert.equal(score.tick('boss'), false);
    score.tick('credits');
    assert.equal(media.loop, false);
    globals.document.hidden = true;
    score.tick('credits');
    assert.ok(media.paused);
  } finally {
    score.rest();
    for (const key of Object.keys(globals)) {
      if (before[key]) Object.defineProperty(globalThis, key, before[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});


test('a paused pending play cannot consume a later valid gesture or duplicate playback', async () => {
  let plays = 0, rejectEarly!: (error: Error) => void;
  const media = {
    paused: true, volume: 1, loop: true, ended: false, src: '',
    pause() { this.paused = true; },
    play() {
      ++plays;
      if (plays === 1) return new Promise<void>((_, reject) => { rejectEarly = reject; });
      this.paused = false;
      return Promise.resolve();
    },
  };
  const before = Object.getOwnPropertyDescriptors(globalThis);
  const globals = { Audio: function() { return media; }, location: {protocol:'file:'}, document:{hidden:false} };
  const score = new StreamedScore(cue => tracks[cue]);
  try {
    Object.assign(globalThis, globals);
    const unlock = () => score.unlock({} as AudioContext, {} as GainNode);
    score.tick('title');
    unlock();
    assert.equal(plays, 1);
    // Browser still reports the media paused, so lift/click may grant the first valid play.
    unlock();
    assert.equal(plays, 2);
    rejectEarly(Object.assign(new Error('old blocked attempt'), { name: 'NotAllowedError' }));
    await Promise.resolve();
    unlock();
    score.tick('title');
    assert.equal(plays, 2, 'later click/tick must not restart the same stream');
    assert.equal(score.needsGesture(), false);
  } finally {
    score.rest();
    for (const key of Object.keys(globals)) {
      if (before[key]) Object.defineProperty(globalThis, key, before[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
