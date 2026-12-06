import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';
import { LEVEL_BREAK, TURRET_HP, advanceComms, beginBreakout, beginCampaign, onCampaignBossDown, openingGun, resumeCheckpoint, shapesFor, tickCampaign } from './campaign';
import { bossLabelSize, bossName } from './bossNames';
import { TURRET_BURST, tickHeavyGuns } from './enemies';
import { createGame, idleIntent, makeEnemy, step } from './logic';
import {
  DARK_OPEN,
  DEEPMAW_PULL,
  DRIFT_OPEN,
  HANGAR_TAUNT,
  HANGAR_VOICE,
  RIME_OPEN,
  ROSE_OPEN,
  SHATTER_LINES,
  STORY_SECTORS,
  TIDE_OPEN,
  prismSocketLine,
} from './story';
import type { EnemyShape, GameState } from './types';
import { isSkipKey, skipAction } from '../ui/skipRules';

function quiet(state: GameState): void {
  state.commsText = '';
  state.commsQueue = [];
  state.hold = false;
  state.introTimer = 0;
}

describe('boss and mini-boss voices', () => {
  it('gives every boss and mini-boss its own pilot, portrait and lines, with no line shared', () => {
    const lines: string[] = [HANGAR_TAUNT];
    const names = new Set<string>([HANGAR_VOICE.name]);
    for (const place of STORY_SECTORS) {
      assert.notEqual(place.bossVoice.name, place.boss, 'pilot name differs from the unit');
      assert.notEqual(place.miniVoice.name, place.mini);
      assert.notEqual(place.bossVoice.name, place.miniVoice.name);
      assert.notEqual(place.miniLine, place.taunt, `${place.mini} must not repeat ${place.boss}`);
      assert.notEqual(place.miniDefeat, place.taunt);
      assert.notEqual(place.miniLine, place.miniDefeat);
      lines.push(place.taunt, place.miniLine, place.miniDefeat);
      names.add(place.bossVoice.name);
      names.add(place.miniVoice.name);
    }
    assert.equal(new Set(lines).size, lines.length, 'no line repeats anywhere');
    assert.equal(names.size, 13);
    for (const voice of [HANGAR_VOICE, ...STORY_SECTORS.flatMap((place) => [place.bossVoice, place.miniVoice])]) {
      assert.ok(existsSync(`assets/portraits/${voice.portrait}.webp`), `${voice.portrait} portrait`);
    }
  });

  it('plays the mini-boss lines in its pilot voice on arrival and defeat, then the boss taunt in the boss voice', () => {
    for (let sector = 0; sector < STORY_SECTORS.length; sector += 1) {
      const place = STORY_SECTORS[sector];
      const state = createGame(390, 700);
      beginCampaign(state, sector);
      quiet(state);
      state.campaignStage = 'miniboss';
      state.campaignBriefed = false;
      tickCampaign(state, 0.1);
      assert.equal(state.commsName, place.miniVoice.name);
      assert.equal(state.commsText, place.miniLine);
      assert.equal(state.commsPortrait, place.miniVoice.portrait);
      advanceComms(state);
      tickCampaign(state, 0.1);
      assert.ok(state.boss);
      onCampaignBossDown(state);
      assert.equal(state.commsText, place.miniDefeat);
      quiet(state);
      state.campaignStage = 'boss';
      state.campaignBriefed = false;
      state.enemies = [];
      tickCampaign(state, 0.1);
      assert.equal(state.commsName, place.bossVoice.name);
      assert.equal(state.commsText, place.taunt);
      advanceComms(state);
      if (sector === 2) {
        assert.equal(state.commsText, DEEPMAW_PULL.text, 'Vera explains the whirlpool before Deepmaw');
        advanceComms(state);
      }
      tickCampaign(state, 0.1);
      assert.ok(state.boss);
    }
  });

  it('names the boss bar after the unit, never just BOSS', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 0);
    state.boss = { hp: 1, maxHp: 1, x: 0, y: 0, dir: 1, age: 0, pattern: 0, patternTime: 0, cooldown: 0, beam: 0, beamDir: 1, burned: false };
    state.campaignStage = 'miniboss';
    assert.equal(bossName(state), 'Ember Smith');
    state.campaignStage = 'boss';
    assert.equal(bossName(state), 'Forgewarden');
    state.breakoutBoss = true;
    assert.equal(bossName(state), 'Hangar Door');
    state.breakoutBoss = false;
    state.campaignStage = 'finale';
    assert.equal(bossName(state), 'Prism Engine');
    state.runKind = 'endless';
    state.campaignSector = 2;
    state.campaignStage = 'boss';
    assert.equal(bossName(state), STORY_SECTORS[2].boss);
    state.boss = null;
    assert.equal(bossName(state), '');
    for (const place of STORY_SECTORS) {
      for (const name of [place.boss, place.mini]) {
        const size = bossLabelSize(name);
        // The label strip is ~142px wide on a 320px phone.
        assert.ok(name.length * (size.fontSize * 0.72 + size.letterSpacing) <= 142, `${name} fits`);
      }
    }
  });
});

describe('level complete break', () => {
  it('orders boss down, end-of-level lines, banner plus two quiet seconds, the next opener, then waves', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 1);
    quiet(state);
    state.campaignStage = 'boss';
    onCampaignBossDown(state);
    assert.equal(state.commsText, prismSocketLine('Shield').text, 'the socket line plays first');
    assert.equal(state.levelDone, 'Rosefall complete');
    assert.equal(state.checkpoint?.sector, 2, 'the checkpoint already points at the next sector');
    advanceComms(state);
    let time = 0;
    while (time < LEVEL_BREAK - 0.05) {
      step(state, idleIntent(), 0.05);
      time += 0.05;
      assert.equal(state.commsText, '', 'no comms during the break');
      assert.equal(state.enemies.length, 0, 'no waves during the break');
      assert.ok(state.levelBreak > 0);
    }
    for (let i = 0; i < 4 && !state.commsText; i += 1) step(state, idleIntent(), 0.05);
    assert.equal(state.commsText, TIDE_OPEN.text, 'Tidehollow opener after the break');
    assert.equal(state.levelDone, '');
    assert.equal(state.enemies.length, 0, 'waves wait for her lines');
    advanceComms(state);
    for (let i = 0; i < 80 && state.enemies.length === 0; i += 1) step(state, idleIntent(), 0.05);
    assert.ok(state.enemies.length > 0, 'then the waves start');
  });

  it('resumes the new sector from its checkpoint straight into the opener, with no stale break', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 3);
    quiet(state);
    state.campaignStage = 'boss';
    onCampaignBossDown(state);
    const saved = state.checkpoint!;
    const resumed = createGame(390, 700);
    resumeCheckpoint(resumed, saved);
    assert.equal(resumed.levelNext, '');
    assert.equal(resumed.commsText, RIME_OPEN.text);
  });

  it('opens each sector with its area line', () => {
    const openers = [null, ROSE_OPEN, TIDE_OPEN, DRIFT_OPEN, RIME_OPEN, DARK_OPEN];
    for (let sector = 1; sector < 6; sector += 1) {
      const state = createGame(390, 700);
      beginCampaign(state, sector);
      assert.equal(state.commsText, openers[sector]!.text);
    }
  });

  it('runs the breakout tripwire line on entry and the meteor warning as the belt shakes', () => {
    const state = createGame(390, 700);
    beginBreakout(state);
    assert.match(state.commsText, /tripwires/);
    assert.match(SHATTER_LINES.warn.text, /Meteor shower/);
  });
});

describe('every enemy ship fires', () => {
  const shapes: EnemyShape[] = ['saucer', 'dart', 'cruiser', 'battleship', 'carrier', 'weaver', 'mine', 'lance', 'robot', 'turret'];

  it('spawns every campaign grunt with a live gun, rocks aside (urchin pods and vein chunks spit)', () => {
    for (let sector = 0; sector < 6; sector += 1) {
      for (let wave = 1; wave <= 10; wave += 1) {
        for (let n = 0; n < 12; n += 1) {
          const shape = shapesFor(sector, n, wave);
          const gun = openingGun(sector, shape);
          if (shape === 'rock' && sector !== 2 && sector !== 3) assert.equal(gun, 999);
          else assert.ok(gun < 5, `sector ${sector + 1} ${shape} gun ${gun}`);
        }
      }
    }
  });

  it('makes every ship shape fire in the campaign and in endless', () => {
    for (const runKind of ['campaign', 'endless'] as const) {
      for (const sector of [0, 2, 3, 4]) {
        for (const shape of shapes) {
          const state = createGame(390, 700);
          state.mode = 'playing';
          state.runKind = runKind;
          state.campaignSector = sector;
          state.campaignStage = 'waves';
          state.enemies = [makeEnemy({ x: 195, y: 200, shape, gun: 0.01 })];
          tickHeavyGuns(state, 0.05);
          // Carriers attack by launching a scout dart, which then fires on its own.
          const scout = state.enemies.find((enemy) => enemy.shape === 'dart' && shape === 'carrier');
          assert.ok(state.enemyBullets.length > 0 || (scout && scout.gun < 900), `${runKind} sector ${sector + 1}: ${shape} fired`);
        }
      }
    }
  });

  it('gives endless darts a gun from the moment they spawn', () => {
    const state = createGame(390, 700);
    state.mode = 'playing';
    state.lives = 999;
    const seen = new Map<number, number>();
    for (let i = 0; i < 1200; i += 1) {
      state.invuln = 5;
      step(state, idleIntent(), 0.05);
      for (const enemy of state.enemies) if (!seen.has(enemy.id) && enemy.kind === 'alien') seen.set(enemy.id, enemy.gun);
    }
    assert.ok(seen.size > 5);
    for (const gun of seen.values()) assert.ok(gun < 900);
  });
});

describe('hangar door turrets', () => {
  it('mounts two wall turrets that fire three-shot bursts, can be shot down, and are crushed by the door', () => {
    const state = createGame(390, 700);
    beginBreakout(state);
    quiet(state);
    state.campaignStage = 'boss';
    state.breakoutBoss = true;
    state.campaignBriefed = true;
    tickCampaign(state, 0.1);
    const turrets = state.enemies.filter((enemy) => enemy.shape === 'turret');
    assert.equal(turrets.length, 2);
    assert.deepEqual(turrets.map((turret) => turret.x < 195), [true, false]);
    assert.equal(turrets[0].hp, TURRET_HP);
    // One burst: three aimed shots in quick succession, then a rest.
    turrets[0].gun = 0.01;
    turrets[1].gun = 99;
    let shots = 0;
    for (let i = 0; i < 20; i += 1) {
      const before = state.enemyBullets.length;
      tickHeavyGuns(state, 0.05);
      shots += state.enemyBullets.length - before;
    }
    assert.equal(shots, TURRET_BURST);
    assert.ok(turrets[0].gun > 2, 'rests between bursts');
    // The door crushes a turret when it slides past.
    state.boss!.y = turrets[0].y;
    step(state, idleIntent(), 0.016);
    assert.equal(state.enemies.some((enemy) => enemy.id === turrets[0].id), false);
  });
});

describe('tap to skip', () => {
  it('finishes a typing line first, then advances', () => {
    assert.equal(skipAction(true, false), 'finish');
    assert.equal(skipAction(true, true), 'advance');
    assert.equal(skipAction(false, false), 'advance');
  });

  it('skips on Space or Enter but never on a held key or while typing in a field', () => {
    assert.equal(isSkipKey({ code: 'Space' }), true);
    assert.equal(isSkipKey({ code: 'Enter' }), true);
    assert.equal(isSkipKey({ code: 'Space', repeat: true }), false);
    assert.equal(isSkipKey({ code: 'KeyJ' }), false);
    assert.equal(isSkipKey({ code: 'Enter', target: { tagName: 'textarea' } }), false);
  });
});
