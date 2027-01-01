import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { collide } from './combat';
import { tickHeavyGuns } from './enemies';
import { createGame, idleIntent, makeEnemy, step } from './logic';
import { FRESH_WAVE_CLEAR, setWaveClearMemory, WAVE_CLEAR_FIRST } from './waveClear';
import { shipUnlocked } from './ships';
import { EMPTY_ENTITLEMENTS } from './premium';
import { BREAKOUT_WIRES, DRIFT_OPEN, STORY_SECTORS, ALLY_RETURNS, BETRAYAL_LINES, BREAKOUT_CLEAR, BREAKOUT_DIRECTIONS, CELL_COMMAND, DARK_OPEN, INTRO_TEXT, PROLOGUE_LINES, ROSE_OPEN, SHATTER_LINES, SOCKET_LINE, VERA_JOIN, VERA_LEAVES } from './story';
import {
  CAMPAIGN_SECTORS,
  CAMPAIGN_UNLOCK_SCORE,
  advanceComms,
  beginBreakout,
  beginCampaign,
  beginFinale,
  beginShatter,
  LEVEL_BREAK,
  SHATTER_QUIET_EXTRA,
  SHATTER_QUIET_WARN,
  SHATTER_TRANSIT_GOAL,
  SECTOR_MINIBOSS_WAVE,
  SECTOR_WAVE_COUNT,
  campaignCountLabel,
  campaignWaveGoal,
  campaignField,
  campaignProgress,
  campaignUnlocked,
  devCampaignFromLocation,
  devSectorFromLocation,
  menuBestLabel,
  onCampaignBossDown,
  parseCampaign,
  resumeCampaign,
  resumeCheckpoint,
  tickCampaign,
} from './campaign';

describe('campaign mode', () => {
  it('is open from the first launch, with no score gate', () => {
    assert.equal(campaignUnlocked(0), true);
    assert.equal(campaignUnlocked(4999), true);
    assert.equal(campaignUnlocked(CAMPAIGN_UNLOCK_SCORE), true);
    assert.equal(campaignUnlocked(0, true), true);
    assert.equal(devCampaignFromLocation('?unlockCampaign=1'), true);
    assert.equal(devCampaignFromLocation('?unlockAll=1'), true);
    assert.equal(devCampaignFromLocation(''), false);
    assert.equal(campaignProgress(0), 0);
    assert.equal(campaignProgress(2500), 0.5);
    assert.equal(campaignProgress(9000), 1);
    assert.equal(menuBestLabel(3240), 'Best 3,240');
    assert.equal(campaignCountLabel(3240), '3,240 / 5,000');
    assert.equal(campaignCountLabel(9000), '5,000 / 5,000');
  });

  it('does not unlock the premium ships', () => {
    assert.equal(shipUnlocked({ id: 'superpink', name: 'SuperPink', score: 0, wave: 1, premium: true, productId: 'ship_superpink', wing: '', hull: '', core: '', accent: '' }, 20000, 20, EMPTY_ENTITLEMENTS, false), false);
  });

  it('names the six story sectors and reads a sector jump', () => {
    assert.equal(CAMPAIGN_SECTORS.length, 6);
    assert.equal(CAMPAIGN_SECTORS.map((sector) => sector.name).join(', '), 'Cinder Reach, Rosefall, Tidehollow, Hollow Drift, Rime Expanse, Umbral Deep');
    assert.equal(
      INTRO_TEXT,
      "You were sent on an exploratory mission to map the Veil Routes, hidden jump paths to worlds not yet reached. They're the only known way to cross the dark unseen.\n\nDuring your travels, your path was interrupted by an obscure race called the Azhurel, who captured you shortly afterward with intent to extract the mapped data from your ship's memory core.\n\nYou wake in a cell inside their ship.",
    );
    assert.equal(PROLOGUE_LINES[0]?.text, 'Phew! I thought I lost ya.');
    assert.equal(PROLOGUE_LINES.slice(1).map((line) => line.text).join(' '), CELL_COMMAND);
    assert.equal(PROLOGUE_LINES[1]?.mood, 'smiling');
    assert.equal(PROLOGUE_LINES[3]?.mood, 'smiling');
    assert.equal(BREAKOUT_CLEAR.text, "There you are. I'm right here with you.");
    assert.equal(BREAKOUT_CLEAR.mood, 'smiling');
    assert.equal(SOCKET_LINE.text, 'Five sockets filled. Aureliths! Five Aureliths.');
    assert.equal(SOCKET_LINE.mood, 'neutral');
    assert.equal(devSectorFromLocation('?sector=3'), 2);
    assert.equal(devSectorFromLocation('?sector=finale'), 'finale');
    assert.equal(devSectorFromLocation('?sector=asteroids'), 'asteroids');
    assert.equal(devSectorFromLocation('?sector=breakout'), 'breakout');
    assert.equal(devSectorFromLocation('?sector=ending'), 'ending');
    assert.equal(devSectorFromLocation('?sector=credits'), 'credits');
    assert.equal(devSectorFromLocation(''), null);
  });

  it('keeps Vera off the prison ship until the pilot is outside', () => {
    const state = createGame(390, 700);
    beginBreakout(state);
    assert.equal(state.vera, false);
    assert.equal(state.commsText, BREAKOUT_WIRES.text);
    advanceComms(state);
    assert.equal(state.commsText, '');
    assert.equal(state.introText.startsWith('Cell block'), true);
    state.hold = false;
    state.introTimer = 0;
    state.waveSpawned = 30;
    state.enemies = [];
    tickCampaign(state, 0.2);
    assert.equal(state.introText, 'Corridors');
    assert.equal(state.commsText, BREAKOUT_DIRECTIONS[0].text);
    advanceComms(state);
    state.hold = false;
    state.introTimer = 0;
    state.waveSpawned = 30;
    state.enemies = [];
    tickCampaign(state, 0.2);
    assert.equal(state.introText, 'Hangar bay');
    assert.equal(state.commsText, BREAKOUT_DIRECTIONS[1].text);
  });

  it('sends solid red half-width beams up, alternating sides', () => {
    const state = createGame(390, 700);
    beginBreakout(state);
    state.mode = 'playing';
    state.hold = false;
    state.commsText = '';
    state.introTimer = 0;
    assert.equal(state.tripwires.length, 1);
    assert.equal(state.tripwires[0].side, 0);
    const y = state.tripwires[0].y;
    tickCampaign(state, 0.2);
    assert.ok(state.tripwires[0].y < y);
    state.tripwires[0].y = state.shipY;
    state.tripwires[0].rise = 400;
    state.shipX = state.width * 0.2;
    const lives = state.lives;
    step(state, idleIntent(), 0.05);
    assert.ok(state.lives < lives || state.invuln > 0);
    const safe = createGame(390, 700);
    beginBreakout(safe);
    safe.mode = 'playing';
    safe.hold = false;
    safe.commsText = '';
    safe.introTimer = 0;
    safe.tripwires[0].y = safe.shipY;
    safe.tripwires[0].rise = 400;
    safe.shipX = safe.width * 0.8;
    const safeLives = safe.lives;
    step(safe, idleIntent(), 0.05);
    assert.equal(safe.lives, safeLives);
    assert.equal(safe.invuln, 0);
    safe.tripwires[0].rise = 1;
    tickCampaign(safe, 0.1);
    assert.equal(safe.tripwires.length, 0);
    tickCampaign(safe, 0.5);
    assert.equal(safe.tripwires.length, 1);
    assert.equal(safe.tripwires[0].side, 1);
    const fresh = createGame(390, 700);
    beginBreakout(fresh);
    fresh.mode = 'playing';
    fresh.introTimer = 0;
    fresh.campaignWave = 2;
    fresh.robotTimer = 0;
    fresh.hold = false;
    fresh.commsText = '';
    tickCampaign(fresh, 0.05);
    assert.equal(fresh.enemies.some((enemy) => enemy.shape === 'robot'), true);
  });

  it('sends a hangar door down with a large health pool', () => {
    const state = createGame(390, 700);
    beginBreakout(state);
    state.mode = 'playing';
    state.introTimer = 0;
    state.hold = false;
    state.commsText = '';
    state.commsQueue = [];
    state.campaignStage = 'boss';
    state.breakoutBoss = true;
    tickCampaign(state, 0.2);
    assert.equal(state.commsName, 'Warden Ozren');
    assert.equal(state.commsPortrait, 'warden');
    advanceComms(state);
    tickCampaign(state, 0.2);
    assert.ok(state.boss);
    assert.equal(state.boss?.maxHp, 160);
    const y = state.boss?.y ?? 0;
    step(state, idleIntent(), 0.5);
    assert.ok((state.boss?.y ?? 0) > y);
  });

  it('mixes a new enemy into the first sector', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 0);
    advanceComms(state);
    state.hold = false;
    state.commsText = '';
    state.introTimer = 0;
    for (let i = 0; i < 12; i += 1) tickCampaign(state, 0.7);
    assert.equal(state.enemies.some((enemy) => enemy.shape === 'weaver'), true);
  });

  it('introduces Rosefall and Umbral Deep before their enemies', () => {
    const rose = createGame(390, 700);
    beginCampaign(rose, 1);
    assert.equal(rose.commsText, ROSE_OPEN.text);
    assert.equal(rose.commsMood, 'smiling');
    advanceComms(rose);
    rose.hold = false;
    rose.introTimer = 0;
    for (let i = 0; i < 8; i += 1) tickCampaign(rose, 0.7);
    assert.equal(rose.enemies.some((enemy) => enemy.shape === 'saucer' || enemy.shape === 'dart' || enemy.shape === 'cruiser'), true);
    const dark = createGame(390, 700);
    beginCampaign(dark, 5);
    assert.equal(dark.commsText, DARK_OPEN.text);
    assert.equal(dark.commsMood, 'worried');
    advanceComms(dark);
    dark.hold = false;
    dark.introTimer = 0;
    for (let i = 0; i < 8; i += 1) tickCampaign(dark, 0.7);
    assert.equal(dark.enemies.some((enemy) => enemy.shape === 'robot'), true);
  });

  it('fires pink shots from Rosefall and red shots from Umbral Deep', () => {
    const roseColors = new Set(['#FF4FA3', '#C43BFF', '#FFF7FC']);
    const redColors = new Set(['#E10600', '#FF3030', '#FF6B6B']);
    const rose = createGame(390, 700);
    beginCampaign(rose, 1);
    advanceComms(rose);
    rose.hold = false;
    rose.introTimer = 0;
    rose.spawnCooldown = 0;
    for (let i = 0; i < 8; i += 1) tickCampaign(rose, 0.7);
    assert.ok(rose.enemies.length > 0);
    assert.ok(rose.enemies.every((enemy) => enemy.gun < 900));
    for (const enemy of rose.enemies) {
      enemy.y = 120;
      enemy.gun = 0;
    }
    tickHeavyGuns(rose, 0.05);
    assert.ok(rose.enemyBullets.length > 0);
    assert.ok(rose.enemyBullets.every((bullet) => bullet.color != null && roseColors.has(bullet.color)));
    const dark = createGame(390, 700);
    beginCampaign(dark, 5);
    advanceComms(dark);
    dark.hold = false;
    dark.introTimer = 0;
    dark.spawnCooldown = 0;
    for (let i = 0; i < 8; i += 1) tickCampaign(dark, 0.7);
    assert.ok(dark.enemies.length > 0);
    assert.ok(dark.enemies.every((enemy) => enemy.gun < 900));
    for (const enemy of dark.enemies) {
      enemy.y = 120;
      enemy.gun = 0;
    }
    tickHeavyGuns(dark, 0.05);
    assert.ok(dark.enemyBullets.length > 0);
    assert.ok(dark.enemyBullets.every((bullet) => bullet.color != null && redColors.has(bullet.color)));
  });

  it('waits for a clear field, then shows Vera between waves without stopping the next one', () => {
    setWaveClearMemory({ ...FRESH_WAVE_CLEAR }, null);
    const state = createGame(390, 700);
    beginCampaign(state, 0);
    // Sector 1 now opens with the Aurelith lesson queue; drain it for this test.
    state.commsQueue = [];
    advanceComms(state);
    state.hold = false;
    state.commsText = '';
    state.introTimer = 0;
    state.waveSpawned = 20;
    state.enemies = [makeEnemy({ x: 40, y: 80 })];
    tickCampaign(state, 0.2);
    assert.equal(state.vera, true, 'Vera flies the wing through Cinder Reach');
    assert.equal(state.bullets.length, 0);
    assert.equal(state.commsText, '');
    assert.equal(state.hold, false);
    state.enemies = [];
    tickCampaign(state, 0.2);
    assert.equal(state.commsText, WAVE_CLEAR_FIRST.text);
    assert.equal(state.commsMood, 'smiling');
    assert.equal(state.commsName, 'Vera');
    // A bark: the line plays over the next wave instead of stopping the fight.
    assert.equal(state.commsHold, false);
    assert.equal(state.hold, false);
    assert.equal(state.campaignWave, 2);
    advanceComms(state);
    assert.equal(state.commsText, '');
    assert.equal(state.hold, false);
  });

  it('does not say the boss taunt again after the miniboss falls', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 1);
    state.hold = false;
    state.commsText = '';
    state.commsQueue = [];
    state.introTimer = 0;
    state.campaignStage = 'miniboss';
    state.campaignBriefed = false;
    state.boss = null;
    tickCampaign(state, 0.2);
    assert.equal(state.commsName, 'Briar');
    assert.equal(state.commsPortrait, 'briar');
    const taunt = state.commsText;
    advanceComms(state);
    state.hold = false;
    tickCampaign(state, 0.2);
    assert.ok(state.boss);
    assert.equal(state.commsText, '');
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.campaignStage, 'waves');
    assert.equal(state.campaignWave, SECTOR_MINIBOSS_WAVE + 1);
    assert.equal(state.checkpoint?.wave, SECTOR_MINIBOSS_WAVE + 1);
    assert.equal(state.commsName, 'Briar');
    assert.equal(state.commsText, STORY_SECTORS[1].miniDefeat);
    advanceComms(state);
    tickCampaign(state, 0.2);
    assert.notEqual(state.commsText, taunt);
    assert.equal(state.boss, null);
  });

  it('shows the boss taunt before the boss exists, and keeps it from firing', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 0);
    advanceComms(state);
    state.hold = false;
    state.commsText = '';
    state.commsQueue = [];
    state.introTimer = 0;
    state.campaignStage = 'boss';
    state.campaignBriefed = false;
    state.boss = null;
    state.enemies = [];
    tickCampaign(state, 0.2);
    assert.equal(state.boss, null);
    assert.equal(state.commsName, 'Brann Ashforge');
    assert.equal(state.commsText, STORY_SECTORS[0].taunt);
    assert.equal(state.commsPortrait, 'brann');
    assert.equal(state.hold, true);
    state.enemyBullets.push({ id: 9, x: 10, y: 10, vx: 0, vy: 40, r: 4 });
    tickCampaign(state, 0.2);
    assert.equal(state.enemyBullets.length, 0);
    assert.equal(state.boss, null);
    advanceComms(state);
    tickCampaign(state, 0.2);
    assert.ok(state.boss);
    assert.equal(state.commsText, '');
  });

  it('routes Tidehollow into the Shatter Belt, then on to Hollow Drift', () => {
    const state = createGame(390, 700);
    state.mode = 'playing';
    state.runKind = 'campaign';
    state.campaignSector = 2;
    state.campaignStage = 'boss';
    state.vera = true;
    state.commsText = '';
    state.commsQueue = [];
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.campaignStage, 'shatter');
    assert.equal(state.campaignSector, 2);
    // Socket line first, then the Tidehollow banner and break, then the belt's opening line.
    assert.equal(state.commsQueue.some((line) => line.text === SHATTER_LINES.open.text), false);
    assert.equal(state.levelDone, 'Tidehollow complete');
    advanceComms(state);
    tickCampaign(state, LEVEL_BREAK + 0.01);
    assert.equal(state.commsText, SHATTER_LINES.open.text);
    state.campaignStage = 'shatter';
    state.shatterPhase = 'giant';
    state.commsText = '';
    state.commsQueue = [];
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.beltCleared, true);
    assert.equal(state.campaignSector, 3);
    assert.equal(state.commsText, SHATTER_LINES.done.text);
    assert.equal(state.campaignStage, 'waves');
    assert.equal(state.levelDone, 'The Shatter Belt complete');
    advanceComms(state);
    tickCampaign(state, LEVEL_BREAK + 0.01);
    assert.equal(state.commsText, DRIFT_OPEN.text);
  });

  it('breaks the comet boss into three sizes and clears the belt when they are gone', () => {
    const state = createGame(390, 700);
    beginShatter(state, 2);
    state.hold = false;
    state.commsText = '';
    state.commsQueue = [];
    state.shatterPhase = 'giant';
    state.boss = {
      hp: 1,
      maxHp: 1,
      x: 195,
      y: 80,
      dir: 1,
      age: 0,
      pattern: 5,
      patternTime: 0,
      cooldown: 0,
      beam: 0,
      beamDir: 1,
      burned: false,
    };
    state.bullets = [{ id: 3, x: 40, y: 80, vx: 0, vy: -20, r: 4 }];
    collide(state, 0.016);
    assert.equal(state.boss, null);
    const large = state.enemies.filter((enemy) => enemy.phase === 3);
    assert.equal(large.length, 3);
    state.bullets = [{ id: 4, x: large[0].x, y: large[0].y, vx: 0, vy: 0, r: 8 }];
    large[0].hp = 1;
    collide(state, 0.016);
    assert.ok(state.enemies.some((enemy) => enemy.phase === 2));
    const mid = state.enemies.find((enemy) => enemy.phase === 2);
    assert.ok(mid);
    mid.hp = 1;
    state.bullets = [{ id: 5, x: mid.x, y: mid.y, vx: 0, vy: 0, r: 8 }];
    collide(state, 0.016);
    assert.ok(state.enemies.some((enemy) => enemy.phase === 1));
    assert.equal(state.campaignStage, 'shatter');
  });

  it('splits a large Shatter Belt asteroid into two chunks', () => {
    const state = createGame(390, 700);
    beginShatter(state, 2);
    state.hold = false;
    state.commsText = '';
    state.commsQueue = [];
    state.campaignStage = 'shatter';
    state.nextId = 10;
    const rock = makeEnemy({ id: 9, x: 120, y: 200, shape: 'rock', r: 28, hp: 1, maxHp: 1, kind: 'asteroid' });
    state.enemies = [rock];
    state.bullets = [{ id: 50, x: 120, y: 200, vx: 0, vy: 0, r: 6 }];
    collide(state, 0.016);
    const chunks = state.enemies.filter((enemy) => enemy.shape === 'rock');
    assert.equal(chunks.length, 2);
    assert.ok(chunks.every((chunk) => chunk.r < 20));
  });

  it('holds three extra seconds after Vera says it is quiet, including a checkpoint resume', () => {
    assert.equal(SHATTER_LINES.before.text, 'Quiet out here. I like this stretch.');
    assert.equal(SHATTER_QUIET_WARN, 0.7);
    assert.equal(SHATTER_QUIET_EXTRA, 3);
    const reachQuiet = (state: ReturnType<typeof createGame>) => {
      advanceComms(state);
      state.hold = false;
      state.commsText = '';
      state.commsQueue = [];
      state.introTimer = 0;
      state.shatterPhase = 'transit';
      state.waveSpawned = SHATTER_TRANSIT_GOAL;
      state.enemies = [];
      state.waveNoted = false;
      tickCampaign(state, 0.016);
      assert.equal(state.commsText, SHATTER_LINES.before.text);
      advanceComms(state);
      state.hold = false;
    };
    const fresh = createGame(390, 700);
    beginShatter(fresh, 2);
    reachQuiet(fresh);
    tickCampaign(fresh, 2.9);
    assert.equal(fresh.shatterPhase, 'transit');
    assert.equal(fresh.enemies.length, 0);
    assert.equal(fresh.boss, null);
    tickCampaign(fresh, 0.2);
    assert.equal(fresh.shatterPhase, 'warn');
    assert.equal(fresh.commsText, SHATTER_LINES.warn.text);
    advanceComms(fresh);
    tickCampaign(fresh, SHATTER_QUIET_WARN);
    assert.equal(fresh.shatterPhase, 'shower');
    const resumed = createGame(390, 700);
    resumeCheckpoint(resumed, { kind: 'shatter', sector: 2, score: 40, ammo: 20, lives: 3, shieldHits: 0, ammoDoubled: false });
    reachQuiet(resumed);
    tickCampaign(resumed, SHATTER_QUIET_EXTRA - 0.05);
    assert.equal(resumed.shatterPhase, 'transit');
    assert.equal(resumed.enemies.length, 0);
  });

  it('doubles each sector to ten waves and parks the mini-boss at the halfway checkpoint', () => {
    assert.equal(SECTOR_WAVE_COUNT, 10);
    assert.equal(SECTOR_MINIBOSS_WAVE, 5);
    assert.equal(SHATTER_TRANSIT_GOAL, 24);
    assert.deepEqual([1, 2, 3, 4, 5].map(campaignWaveGoal), [7, 8, 9, 10, 11]);
    assert.deepEqual([6, 7, 8, 9, 10].map(campaignWaveGoal), [8, 11, 7, 10, 9]);
    const state = createGame(390, 700);
    beginCampaign(state, 0);
    state.hold = false;
    state.commsText = '';
    state.commsQueue = [];
    state.introTimer = 0;
    state.campaignWave = SECTOR_MINIBOSS_WAVE;
    state.waveSpawned = campaignWaveGoal(SECTOR_MINIBOSS_WAVE);
    state.enemies = [];
    tickCampaign(state, 0.2);
    assert.equal(state.campaignStage, 'miniboss');
    state.boss = { hp: 1, maxHp: 10, x: 0, y: 0, dir: 1, age: 0, pattern: 0, patternTime: 0, cooldown: 1, beam: 0, beamDir: 1, burned: false };
    state.score = 900;
    state.ammo = 40;
    state.lives = 2;
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.campaignWave, 6);
    assert.equal(state.checkpoint?.wave, 6);
    assert.equal(state.checkpoint?.score, 900);
    const resumed = createGame(390, 700);
    resumeCheckpoint(resumed, state.checkpoint!);
    assert.equal(resumed.campaignWave, 6);
    assert.equal(resumed.campaignSector, 0);
    assert.equal(resumed.score, 900);
    assert.equal(resumed.ammo, 40);
  });

  it('warns, then fills the belt with angled rocks', () => {
    const state = createGame(390, 700);
    beginShatter(state, 2);
    advanceComms(state);
    state.hold = false;
    state.commsText = '';
    state.commsQueue = [];
    state.introTimer = 0;
    state.shatterPhase = 'warn';
    state.shatterWarn = 0.05;
    state.enemies = [];
    tickCampaign(state, 0.1);
    assert.equal(state.shatterPhase, 'shower');
    tickCampaign(state, 0.05);
    assert.ok(state.enemies.some((enemy) => enemy.shape === 'rock' && (enemy.vx !== 0 || enemy.vy > 100)));
    assert.equal(state.commsText, '');
  });

  it('pushes the ship sideways in Tidehollow', () => {
    const state = createGame(390, 700);
    beginCampaign(state, 2);
    state.hold = false;
    state.shipX = 200;
    state.time = Math.PI / 1.6;
    campaignField(state, 0.5);
    assert.ok(state.shipX > 200);
  });

  it('walks breakout into the sectors, then the betrayal and the finale', () => {
    const state = createGame(390, 700);
    beginBreakout(state);
    assert.equal(state.campaignStage, 'breakout');
    assert.equal(state.vera, false);
    state.breakoutBoss = true;
    state.campaignStage = 'boss';
    state.commsText = '';
    state.commsQueue = [];
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.commsText, BREAKOUT_CLEAR.text);
    assert.equal(state.commsName, 'Vera');
    assert.equal(state.commsMood, 'smiling');
    assert.equal(state.vera, true);
    assert.equal(state.veraLeaving, false);
    advanceComms(state);
    assert.equal(state.commsText, VERA_JOIN.text);
    advanceComms(state);
    state.hold = false;
    tickCampaign(state, 0.2);
    assert.equal(state.campaignStage, 'waves');
    assert.equal(state.campaignSector, 0);
    assert.equal(state.levelDone, 'Breakout complete');
    assert.equal(state.vera, true, 'Vera stays on the wing into Cinder Reach');
    state.commsText = '';
    state.commsQueue = [];
    state.hold = false;
    state.campaignStage = 'boss';
    state.commsText = '';
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.modFire, true);
    assert.equal(state.campaignSector, 1);
    assert.equal(state.veraLeaving, true, 'Vera heads back to base with the first Aurelith');
    state.veraLeaving = false;
    state.vera = false;
    state.campaignSector = 4;
    state.campaignStage = 'boss';
    state.commsText = '';
    state.commsQueue = [];
    onCampaignBossDown(state);
    assert.equal(state.modLaser, true);
    assert.equal(state.commsText, SOCKET_LINE.text);
    assert.equal(state.campaignSector, 5);
    state.campaignStage = 'boss';
    state.commsText = '';
    state.commsQueue = [];
    assert.equal(onCampaignBossDown(state), false);
    assert.equal(state.campaignStage, 'finale');
    assert.equal(state.modFire, false);
    assert.equal(state.levelDone, 'Umbral Deep complete');
    state.hold = false;
    tickCampaign(state, LEVEL_BREAK + 0.01);
    assert.equal(state.commsQueue.some((line) => line.text.includes('prison ship')), true);
    // The finale is seven stages; the last one ends the story after Vera's line.
    state.commsText = '';
    state.commsQueue = [];
    state.finaleStage = 7;
    assert.equal(onCampaignBossDown(state), true);
    assert.equal(state.campaignCleared, true);
    state.commsText = '';
    state.commsQueue = [];
    state.veraLeaving = false;
    state.hold = false;
    tickCampaign(state, 1.3);
    assert.equal(state.mode, 'over');
    beginFinale(state);
    assert.equal(state.campaignStage, 'finale');
    assert.match(state.commsText, /Prism Engine/);
    assert.deepEqual(parseCampaign('{"sector":4,"cleared":true}'), { sector: 4, cleared: true, breakout: true, finale: true, veraRevealed: true, belt: true });
    assert.equal(parseCampaign('nope').sector, 0);
  });

  it('tells the corrected story: Vera is Azhurel, and only the six factions return', () => {
    assert.equal(ALLY_RETURNS.length, 6);
    assert.equal(ALLY_RETURNS.some((ally) => ally.faction === 'Azhurel'), false);
    assert.ok(BETRAYAL_LINES.some((line) => line.text.includes('I am Azhurel, little scout. I always was.')));
    assert.ok(BETRAYAL_LINES.some((line) => line.text.includes('defending their Aureliths')));
    assert.equal(BETRAYAL_LINES.some((line) => /left with the plans|trying to stop me/.test(line.text)), false);
    assert.ok(ALLY_RETURNS[5].line.includes('We told you, pilot. We were only ever defending our light.'));
  });

  it('cycles Vera\'s Aurelith powers in colour and hands back exactly six gifts', () => {
    const state = createGame(390, 700);
    beginFinale(state);
    const tick = () => {
      state.commsText = '';
      state.commsQueue = [];
      state.hold = false;
      tickCampaign(state, 0.1);
    };
    for (let i = 0; i < 10 && !state.boss; i += 1) tick();
    assert.ok(state.boss);
    const boss = state.boss;
    // Stage 2 (Brann): the Ember power, after its banner and 0.9s telegraph.
    beginFinale(state, 2);
    for (let i = 0; i < 80 && !state.enemyBullets.some((bullet) => bullet.color === '#E25822'); i += 1) tick();
    assert.equal(state.finalePhase, 2);
    assert.equal(state.finalePower, 0);
    assert.ok(state.enemyBullets.some((bullet) => bullet.color === '#E25822'));
    beginFinale(state, 7);
    for (let i = 0; i < 10 && !state.boss; i += 1) tick();
    assert.equal(state.finaleGifts, 6);
    assert.equal(state.modFire, true);
    assert.equal(state.modShield, true);
    assert.equal(state.modTorpedo, true);
    assert.equal(state.modSides, true);
    assert.equal(state.modLaser, true);
    assert.equal(state.modNova, true);
  });

  describe("Vera's wing through Cinder Reach", () => {
    function quietly(state: ReturnType<typeof createGame>): void {
      state.commsText = '';
      state.commsQueue = [];
      state.hold = false;
      state.introTimer = 0;
    }

    it('says her goodbye word for word, then flies off-screen before Rosefall begins', () => {
      assert.equal(
        VERA_LEAVES.text,
        "One Aurelith down! Good work, scout. I'm headed back to base to prep the Aurelith sockets. You stay here and keep up the good work!",
      );
      const state = createGame(390, 700);
      beginCampaign(state, 0);
      quietly(state);
      assert.equal(state.vera, true);
      state.campaignStage = 'boss';
      assert.equal(onCampaignBossDown(state), false);
      assert.equal(state.commsName, 'Vera');
      assert.equal(state.commsText, VERA_LEAVES.text);
      assert.equal(state.veraLeaving, true);
      assert.equal(state.vera, true, 'still on screen while she talks');
      assert.equal(state.campaignSector, 1);
      assert.equal(state.commsQueue.some((line) => line.text === ROSE_OPEN.text), false, 'Rosefall briefing waits until she is gone');
      assert.equal(state.checkpoint?.sector, 1);
      advanceComms(state);
      state.hold = false;
      const wasWave = state.campaignWave;
      let guard = 0;
      while (state.vera && guard < 400) {
        tickCampaign(state, 0.05);
        guard += 1;
      }
      assert.equal(state.vera, false);
      assert.equal(state.veraLeaving, false);
      assert.ok(state.veraY < -30, 'she left through the top');
      assert.equal(state.campaignWave, wasWave);
      // Then the banner and two quiet seconds, and only then the Rosefall briefing.
      assert.equal(state.commsText, '');
      assert.equal(state.levelDone, 'Cinder Reach complete');
      tickCampaign(state, LEVEL_BREAK - 0.1);
      assert.equal(state.commsText, '');
      assert.equal(state.enemies.length, 0);
      tickCampaign(state, 0.2);
      assert.equal(state.commsText, ROSE_OPEN.text, 'then the Rosefall briefing plays');
    });

    it('flies beside the pilot and fires modest shots at enemies, and cannot be hit', () => {
      const state = createGame(390, 700);
      beginCampaign(state, 0);
      quietly(state);
      state.enemies = [makeEnemy({ x: 200, y: 200, hp: 99, maxHp: 99 })];
      const lives = state.lives;
      let shots = 0;
      for (let i = 0; i < 100; i += 1) {
        const before = state.bullets.length;
        state.enemies[0].y = 200;
        state.enemyBullets = [];
        tickCampaign(state, 0.05);
        const emitted = state.bullets.slice(before);
        if (emitted.length) {
          assert.equal(emitted.length, 2);
          assert.ok(emitted.every(shot => shot.veraAssist && shot.tint === '#53E5CF'));
          assert.equal(state.veraCooldown, 1.4);
        }
        shots += Math.max(0, state.bullets.length - before);
        state.bullets = [];
      }
      assert.ok(shots >= 5 && shots <= 9, `Vera fired ${shots} shots in 5s`);
      assert.ok(Math.abs(state.veraX - state.shipX) < 130);
      assert.equal(state.lives, lives);
    });

    it('is there when Cinder Reach resumes from a checkpoint, and gone after the first Aurelith', () => {
      const state = createGame(390, 700);
      beginCampaign(state, 0);
      resumeCheckpoint(state, { kind: 'sector', sector: 0, score: 900, ammo: 120, lives: 2, shieldHits: 0, ammoDoubled: false, wave: 4 });
      assert.equal(state.vera, true);
      assert.equal(state.veraLeaving, false);
      assert.equal(state.campaignWave, 4);
      resumeCheckpoint(state, { kind: 'sector', sector: 1, score: 5000, ammo: 120, lives: 3, shieldHits: 0, ammoDoubled: false, wave: 1 });
      assert.equal(state.vera, false);
      resumeCheckpoint(state, { kind: 'breakout', sector: 0, score: 0, ammo: 200, lives: 3, shieldHits: 0, ammoDoubled: false, wave: 1 });
      assert.equal(state.vera, false, 'not yet joined during the escape');
    });

    it('stays with the pilot after a death restart in Cinder Reach, and not in Rosefall', () => {
      const state = createGame(390, 700);
      beginCampaign(state, 0);
      state.veraX = 10;
      resumeCampaign(state);
      assert.equal(state.vera, true);
      state.campaignSector = 1;
      resumeCampaign(state);
      assert.equal(state.vera, false);
      state.campaignSector = 0;
      state.campaignStage = 'boss';
      state.vera = true;
      state.veraLeaving = true;
      state.campaignSector = 1;
      resumeCampaign(state);
      assert.equal(state.veraLeaving, false);
    });

    it('does not put Vera in endless', () => {
      const state = createGame(390, 700);
      assert.equal(state.runKind, 'endless');
      assert.equal(state.vera, false);
    });
  });
});
