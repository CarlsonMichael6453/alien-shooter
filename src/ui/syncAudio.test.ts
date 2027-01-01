import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { audio } from '../audio/engine';
import { LOW_AMMO } from '../audio/effects';
import { TITLE_ID } from '../audio/songs';
import { createGame, idleIntent, step } from '../game/logic';
import { createRng } from '../game/rng';
import { freshAudioPrev, syncAudio } from './syncAudio';

type Call = [string, ...unknown[]];
let calls: Call[] = [];
const saved = new Map<string, unknown>();
const target = audio as unknown as Record<string, unknown>;

beforeEach(() => {
  calls = [];
  for (const name of ['shoot', 'effect', 'explosion', 'pickup', 'power', 'bossIntro', 'bossAttack', 'bossDown', 'bossWin', 'tickMusic', 'pauseMusic', 'syncLaser']) {
    saved.set(name, target[name]);
    target[name] = (...args: unknown[]) => {
      calls.push([name, ...args]);
    };
  }
});

afterEach(() => {
  for (const [name, fn] of saved) target[name] = fn;
});

function playing() {
  const state = createGame(400, 800, createRng(3));
  state.mode = 'playing';
  state.spawnCooldown = 1e9;
  state.ammoCooldown = 1e9;
  state.powerCooldown = 1e9;
  state.enemies = [];
  state.pickups = [];
  return state;
}

const named = (name: string) => calls.filter((c) => c[0] === name || (c[0] === 'effect' && c[1] === name));

describe('syncAudio', () => {
  it('pauses during a frozen run or game over without silencing the independent credits player', () => {
    const state = playing();
    const prev = freshAudioPrev();
    syncAudio(state, prev, true);
    assert.equal(named('pauseMusic').length, 1);
    assert.equal(named('tickMusic').length, 0);
    syncAudio(state, prev, false);
    assert.equal(named('tickMusic').length, 1);
    state.mode = 'over';
    syncAudio(state, prev, false);
    assert.equal(named('pauseMusic').length, 2);
    syncAudio(state, prev, true, true);
    assert.equal(named('pauseMusic').length, 2);
  });

  it('plays a pickup only when one is caught, not when it drifts off the bottom', () => {
    const state = playing();
    const prev = freshAudioPrev();
    syncAudio(state, prev, false);
    state.pickups.push({ id: 1, kind: 'rapid', amount: 0, x: 30, y: state.height + 30, vy: 400, r: 14, spin: 0 });
    for (let i = 0; i < 10; i += 1) {
      step(state, idleIntent(), 0.05);
      syncAudio(state, prev, false);
    }
    assert.equal(state.pickups.length, 0);
    assert.equal(named('pickup').length, 0);
    state.pickups.push({ id: 2, kind: 'ammo', amount: 20, x: state.shipX, y: state.shipY, vy: 0, r: 14, spin: 0 });
    step(state, idleIntent(), 0.016);
    syncAudio(state, prev, false);
    assert.equal(named('ammoPickup').length, 1);
    assert.equal(named('pickup').length, 0, 'an ammo box has its own sound');
  });

  it('beeps once when ammo drops under the low mark', () => {
    const state = playing();
    const prev = freshAudioPrev();
    state.ammo = LOW_AMMO + 2;
    syncAudio(state, prev, false);
    for (let i = 0; i < 120; i += 1) {
      step(state, idleIntent({ firing: true }), 1 / 60);
      syncAudio(state, prev, false);
    }
    assert.ok(state.ammo < LOW_AMMO - 5);
    assert.equal(named('lowAmmo').length, 1);
  });

  it('plays the title theme on the menus and the world music in a run', () => {
    const state = createGame(400, 800, createRng(3));
    const prev = freshAudioPrev();
    syncAudio(state, prev, false);
    assert.deepEqual(calls.find((c) => c[0] === 'tickMusic')?.[3], TITLE_ID);
    calls = [];
    state.mode = 'playing';
    syncAudio(state, prev, false);
    assert.equal(calls.find((c) => c[0] === 'tickMusic')?.[3], 'cinder');
    calls = [];
    syncAudio(state, prev, false, true);
    assert.equal(calls.find((c) => c[0] === 'tickMusic'), undefined, 'credits player owns its own tick');
  });

  it('routes a continuous prologue without sim cues and pauses when the app leaves', () => {
    const state = playing(), prev = freshAudioPrev();
    for (let i = 0; i < 3; i++) {
      state.shotsFired += 1;
      syncAudio(state, prev, false, true, true);
    }
    assert.deepEqual(named('tickMusic').map(c => c[3]), ['prologue', 'prologue', 'prologue']);
    assert.equal(named('shoot').length, 0);
    syncAudio(state, prev, true, true, true);
    assert.equal(named('pauseMusic').length, 1);
    syncAudio(state, prev, false, true, false);
    assert.equal(named('tickMusic').length, 3, 'credits remains independent');
  });

  it('keeps boss cue through the defeat presentation and changes only after the banner', () => {
    const state = playing();
    const prev = freshAudioPrev();
    state.boss = {} as NonNullable<typeof state.boss>;
    syncAudio(state, prev, false);
    assert.equal(named('tickMusic').at(-1)?.[2], true);
    state.boss = null;
    state.bossFx = { t: 0, booms: 1 } as NonNullable<typeof state.bossFx>;
    syncAudio(state, prev, false);
    assert.equal(named('tickMusic').at(-1)?.[2], true);
    state.bossFx = null;
    state.levelDone = 'Cinder Reach complete';
    state.campaignSector = 1;
    syncAudio(state, prev, false);
    assert.equal(named('tickMusic').at(-1)?.[2], true);
    assert.equal(named('tickMusic').at(-1)?.[3], 'cinder');
    state.levelDone = '';
    syncAudio(state, prev, false);
    assert.equal(named('tickMusic').at(-1)?.[2], false);
    assert.equal(named('tickMusic').at(-1)?.[3], 'rose');
  });

  it('gives a ship hit its own sound and holds the game-over line until the crunch lands', () => {
    const state = playing();
    const prev = freshAudioPrev();
    syncAudio(state, prev, false);
    state.lives = 1;
    state.enemyBullets.push({ id: 9, x: state.shipX, y: state.shipY, vx: 0, vy: 0, r: 5 });
    step(state, idleIntent(), 0.016);
    syncAudio(state, prev, false);
    assert.equal(named('shipHit').length, 1);
    assert.equal(named('explosion').length, 0);
    const over = named('gameOver')[0];
    assert.ok(over);
    assert.ok(((over[2] as { delay?: number }).delay ?? 0) > 0.3);
  });
});
