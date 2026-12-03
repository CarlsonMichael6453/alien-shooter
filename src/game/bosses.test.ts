import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOSS_TELL, MINI_PATTERN_SPAN, SPIRE_BEAM_TIME, WHIRL_MAX, settleBossShots } from './bossAttacks';
import { HURT_AT, SECTOR_BOSSES, SECTOR_MINIBOSSES, bossArtKey, bossFrame, campaignBossId } from './bossArt';
import { STORY_SECTORS } from './story';
import { beginBreakout, beginCampaign, beginFinale, tickCampaign } from './campaign';
import { moveEnemyBullets, tickBoss } from './enemies';
import { createGame, idleIntent, step } from './logic';
import { createRng } from './rng';
import type { GameState, ShotStyle } from './types';

function quiet(state: GameState): void {
  state.commsText = '';
  state.commsQueue = [];
  state.hold = false;
  state.introTimer = 0;
}

function bossFight(sector: number): GameState {
  const state = createGame(390, 700, createRng(7 + sector));
  beginCampaign(state, sector);
  state.mode = 'playing';
  quiet(state);
  state.introTimer = 0;
  state.campaignStage = 'boss';
  state.campaignBriefed = true;
  state.enemies = [];
  for (let i = 0; i < 10 && !state.boss; i += 1) {
    quiet(state);
    tickCampaign(state, 0.1);
  }
  assert.ok(state.boss, `sector ${sector} boss spawned`);
  return state;
}

function miniFight(sector: number): GameState {
  const state = createGame(390, 700, createRng(21 + sector));
  beginCampaign(state, sector);
  state.mode = 'playing';
  quiet(state);
  state.campaignStage = 'miniboss';
  state.campaignWave = 5;
  state.campaignBriefed = true;
  state.enemies = [];
  for (let i = 0; i < 10 && !state.boss; i += 1) {
    quiet(state);
    tickCampaign(state, 0.1);
  }
  assert.ok(state.boss, `sector ${sector} mini-boss spawned`);
  return state;
}

/** Runs the boss alone for a while and records every shot it fires. */
function shotsOver(state: GameState, seconds: number, dt = 0.05): { styles: Set<ShotStyle | undefined>; colors: Set<string | undefined>; homing: boolean; vortex: boolean; beam: boolean } {
  const styles = new Set<ShotStyle | undefined>();
  const colors = new Set<string | undefined>();
  let homing = false;
  let vortex = false;
  let beam = false;
  for (let t = 0; t < seconds; t += dt) {
    quiet(state);
    tickBoss(state, dt);
    if (state.vortex > 0) vortex = true;
    if (state.boss && state.boss.pattern === 1 && state.boss.beam > 0.25) beam = true;
    for (const bullet of state.enemyBullets) {
      styles.add(bullet.style);
      colors.add(bullet.color);
      if (bullet.homing) homing = true;
    }
    state.enemyBullets = [];
  }
  return { styles, colors, homing, vortex, beam };
}

describe('painted campaign bosses', () => {
  it('puts each painted boss in its story slot', () => {
    assert.deepEqual(SECTOR_BOSSES, ['forgewarden', 'bloom', 'deepmaw', 'rig', 'rime', 'bastion']);
    SECTOR_BOSSES.forEach((id, sector) => {
      assert.equal(campaignBossId(bossFight(sector)), id);
    });
    const mini = bossFight(2);
    mini.campaignStage = 'miniboss';
    assert.equal(campaignBossId(mini), 'lure');
    const endless = createGame(390, 700);
    endless.boss = mini.boss;
    assert.equal(campaignBossId(endless), null);
    assert.equal(bossArtKey('deepmaw', 'hurt'), 'deepmaw-hurt');
  });

  it('winds up in the attack pose before the first volley', () => {
    const state = bossFight(0);
    assert.equal(bossFrame(state), 'attack');
    quiet(state);
    tickBoss(state, BOSS_TELL * 0.8);
    assert.equal(state.enemyBullets.length, 0);
    for (let i = 0; i < 20; i += 1) tickBoss(state, 0.05);
    assert.ok(state.enemyBullets.length > 0);
  });

  it('gives every sector boss its own signature attacks', () => {
    const forge = shotsOver(bossFight(0), 13);
    for (const style of ['fireball', 'wave', 'slag'] as const) assert.ok(forge.styles.has(style), `Forgewarden ${style}`);

    const bloom = shotsOver(bossFight(1), 13);
    for (const style of ['arrow', 'petal', 'thorn'] as const) assert.ok(bloom.styles.has(style), `Bloom ${style}`);
    for (const color of ['#FF4FA3', '#C43BFF', '#FFF7FC']) assert.ok(bloom.colors.has(color), `Bloom ${color}`);

    const deep = shotsOver(bossFight(2), 13);
    for (const style of ['torpedo', 'spark', 'ink'] as const) assert.ok(deep.styles.has(style), `Deepmaw ${style}`);
    assert.ok(deep.homing, 'Deepmaw torpedoes home');
    assert.ok(deep.vortex, 'Deepmaw opens the whirlpool');

    const rig = shotsOver(bossFight(3), 13);
    for (const style of ['shard', 'spark', 'claw', 'mine'] as const) assert.ok(rig.styles.has(style), `Hollow Rig ${style}`);

    const rime = shotsOver(bossFight(4), 13);
    for (const style of ['ring', 'icicle', 'shuriken'] as const) assert.ok(rime.styles.has(style), `Rime Choir ${style}`);

    const bastion = shotsOver(bossFight(5), 13);
    for (const style of ['bolt', 'shard', 'missile'] as const) assert.ok(bastion.styles.has(style), `Night Bastion ${style}`);
    assert.ok(bastion.beam, 'Night Bastion sweeps its eye beam');
    assert.ok([...bastion.colors].every((color) => color != null && /^#(E10600|B0102A|FF3030)$/.test(color)));
  });

  it('always leaves the column under the ship open when icicles fall', () => {
    const state = bossFight(4);
    const boss = state.boss!;
    boss.pattern = 1;
    boss.patternTime = 0;
    boss.tell = 0;
    boss.cooldown = 0;
    state.shipX = state.width * 0.42;
    tickBoss(state, 0.01);
    const icicles = state.enemyBullets.filter((bullet) => bullet.style === 'icicle');
    assert.equal(icicles.length, 4);
    assert.ok(icicles.every((bullet) => Math.abs(bullet.x - state.shipX) > 20));
  });

  it('swaps to the damaged frame past each phase line', () => {
    const forge = bossFight(0);
    forge.boss!.tell = 0;
    forge.boss!.pose = 0;
    assert.equal(bossFrame(forge), 'idle');
    forge.boss!.hp = forge.boss!.maxHp * (HURT_AT.forgewarden - 0.01);
    assert.equal(bossFrame(forge), 'hurt');
    const rime = bossFight(4);
    rime.boss!.tell = 0;
    rime.boss!.pose = 0;
    rime.boss!.hp = rime.boss!.maxHp * 0.45;
    assert.equal(bossFrame(rime), 'idle');
    rime.boss!.hp = rime.boss!.maxHp * 0.3;
    assert.equal(bossFrame(rime), 'hurt');
  });

  it('splits the Hollow Rig at half health and fires from both halves', () => {
    const state = bossFight(3);
    state.boss!.hp = state.boss!.maxHp * 0.45;
    quiet(state);
    tickCampaign(state, 0.05);
    assert.equal(state.rigSplit, true);
    assert.equal(state.enemies.filter((enemy) => enemy.shape === 'cruiser').length, 2);
    assert.equal(bossFrame(state), 'hurt');
    const boss = state.boss!;
    boss.pattern = 0;
    boss.patternTime = 0;
    boss.tell = 0;
    boss.cooldown = 0;
    state.enemyBullets = [];
    tickBoss(state, 0.01);
    assert.equal(state.enemyBullets.filter((bullet) => bullet.style === 'shard').length, 6);
  });

  it('keeps Vera\'s finale logic and maps its phases to the Prism Engine frames', () => {
    const state = createGame(390, 700);
    beginFinale(state);
    for (let i = 0; i < 10 && !state.boss; i += 1) {
      quiet(state);
      tickCampaign(state, 0.1);
    }
    assert.equal(campaignBossId(state), 'prism');
    const boss = state.boss!;
    quiet(state);
    tickCampaign(state, 0.1);
    assert.equal(state.finalePhase, 1);
    assert.equal(bossFrame(state), 'idle');
    assert.ok(boss);
    beginFinale(state, 2);
    for (let i = 0; i < 60 && !(state.boss && state.finalePowerTime >= 0.95); i += 1) {
      quiet(state);
      tickCampaign(state, 0.1);
    }
    assert.equal(state.finalePhase, 2);
    assert.equal(bossFrame(state), 'attack');
    beginFinale(state, 7);
    for (let i = 0; i < 20 && !state.boss; i += 1) {
      quiet(state);
      tickCampaign(state, 0.1);
    }
    assert.equal(state.finalePhase, 3);
    assert.equal(bossFrame(state), 'hurt');
  });

  it('lets the hangar door fight back while it slides down', () => {
    const state = createGame(390, 700, createRng(3));
    beginBreakout(state);
    state.mode = 'playing';
    state.introTimer = 0;
    quiet(state);
    state.campaignStage = 'boss';
    state.breakoutBoss = true;
    state.campaignBriefed = true;
    tickCampaign(state, 0.2);
    assert.equal(campaignBossId(state), 'hangar');
    const y = state.boss!.y;
    const seen = new Set<ShotStyle | undefined>();
    let robots = 0;
    for (let t = 0; t < 14; t += 0.05) {
      quiet(state);
      tickBoss(state, 0.05);
      for (const bullet of state.enemyBullets) seen.add(bullet.style);
      state.enemyBullets = [];
      robots = Math.max(robots, state.enemies.filter((enemy) => enemy.shape === 'robot').length);
    }
    assert.ok(state.boss!.y > y + 200);
    assert.ok(seen.has('spark'));
    assert.ok(seen.has('piston'));
    assert.equal(robots, 2);
    assert.equal(state.boss!.maxHp, 160);
  });

  it('parks mines where they land, then bursts them', () => {
    const state = createGame(390, 700);
    state.mode = 'playing';
    state.enemyBullets.push({ id: 900, x: 100, y: 100, vx: 0, vy: 100, r: 8, color: '#7A3FD0', style: 'ink', stopY: 160, life: 1, burst: 6 });
    for (let i = 0; i < 10; i += 1) moveEnemyBullets(state, 0.1);
    assert.equal(state.enemyBullets.length, 1);
    assert.equal(state.enemyBullets[0].y, 160);
    assert.equal(state.enemyBullets[0].vy, 0);
    for (let i = 0; i < 6; i += 1) moveEnemyBullets(state, 0.1);
    assert.equal(state.enemyBullets.some((bullet) => bullet.id === 900), false);
    assert.equal(state.enemyBullets.length, 6);
    settleBossShots(state, 0.1);
    assert.equal(state.enemyBullets.length, 6);
  });

  it('pulls the ship toward the whirlpool, capped, and lets it go after', () => {
    const state = bossFight(2);
    const startX = state.shipX;
    state.vortexX = startX + 200;
    state.vortexY = state.shipY;
    for (let i = 0; i < 60; i += 1) {
      state.vortex = 0.15;
      quiet(state);
      step(state, idleIntent(), 0.05);
    }
    assert.ok(state.shipX > startX + 40);
    assert.ok(Math.hypot(state.pullX, state.pullY) <= WHIRL_MAX + 0.001);
    state.vortex = 0;
    for (let i = 0; i < 40; i += 1) step(state, idleIntent(), 0.05);
    assert.equal(Math.hypot(state.pullX, state.pullY), 0);
  });

  it('fires faster as the player\'s fire rate climbs (the #70 threat scaling)', () => {
    const count = (tier2: boolean) => {
      const state = bossFight(1);
      if (tier2) {
        state.modFire = true;
        state.modSides = true;
      }
      const boss = state.boss!;
      boss.pattern = 0;
      boss.tell = 0;
      let shots = 0;
      for (let t = 0; t < 3.4; t += 0.05) {
        boss.patternTime = 0;
        quiet(state);
        tickBoss(state, 0.05);
        shots += state.enemyBullets.length;
        state.enemyBullets = [];
      }
      return shots;
    };
    assert.ok(count(true) > count(false));
  });

  describe('painted mini-bosses', () => {
    it('puts each themed mini-boss in its sector, with its new name', () => {
      assert.deepEqual(SECTOR_MINIBOSSES, ['ember', 'thornbow', 'lure', 'borehound', 'chime', 'spire']);
      assert.deepEqual(
        STORY_SECTORS.map((sector) => sector.mini),
        ['Ember Smith', 'Thornbow', 'Lure Herald', 'Borehound', 'Chime Cantor', 'Watch Spire'],
      );
      SECTOR_MINIBOSSES.forEach((id, sector) => {
        const state = miniFight(sector);
        assert.equal(campaignBossId(state), id);
        assert.equal(state.introText, STORY_SECTORS[sector].mini);
        assert.equal(bossFrame(state), 'attack');
        state.boss!.tell = 0;
        state.boss!.pose = 0;
        assert.equal(bossFrame(state), 'idle');
        state.boss!.hp = state.boss!.maxHp * (HURT_AT[id] - 0.01);
        assert.equal(bossFrame(state), 'hurt');
      });
    });

    it('keeps the sector boss as the boss, not the mini-boss', () => {
      const state = miniFight(0);
      state.boss = null;
      state.campaignStage = 'boss';
      state.campaignBriefed = true;
      for (let i = 0; i < 10 && !state.boss; i += 1) {
        quiet(state);
        tickCampaign(state, 0.1);
      }
      assert.equal(campaignBossId(state), 'forgewarden');
    });

    it('gives each mini-boss its themed attacks', () => {
      const ember = shotsOver(miniFight(0), 8);
      for (const style of ['fireball', 'wave'] as const) assert.ok(ember.styles.has(style), `Ember Smith ${style}`);

      const thorn = shotsOver(miniFight(1), 8);
      for (const style of ['arrow', 'thorn'] as const) assert.ok(thorn.styles.has(style), `Thornbow ${style}`);
      for (const color of ['#FF4FA3', '#C43BFF']) assert.ok(thorn.colors.has(color), `Thornbow ${color}`);

      const lure = shotsOver(miniFight(2), 8);
      for (const style of ['spark', 'ink'] as const) assert.ok(lure.styles.has(style), `Lure Herald ${style}`);

      const hound = shotsOver(miniFight(3), 8);
      for (const style of ['spark', 'shard'] as const) assert.ok(hound.styles.has(style), `Borehound ${style}`);

      const chime = shotsOver(miniFight(4), 8);
      for (const style of ['ring', 'icicle'] as const) assert.ok(chime.styles.has(style), `Chime Cantor ${style}`);

      const spire = shotsOver(miniFight(5), 8);
      assert.ok(spire.styles.has('bolt'), 'Watch Spire bolts');
      assert.ok(spire.beam, 'Watch Spire lights its eye beam');
      assert.ok([...spire.colors].every((color) => color != null && color === '#E10600'), 'Umbral fires only red');
    });

    it('cycles two patterns and winds up before each', () => {
      const state = miniFight(0);
      const boss = state.boss!;
      boss.tell = 0;
      boss.patternTime = MINI_PATTERN_SPAN - 0.02;
      const seen = new Set<number>([boss.pattern]);
      for (let t = 0; t < 7; t += 0.05) {
        quiet(state);
        tickBoss(state, 0.05);
        seen.add(boss.pattern);
        state.enemyBullets = [];
      }
      assert.deepEqual([...seen].sort(), [0, 1]);
    });

    it('shuts the Watch Spire beam off after a short sweep', () => {
      const state = miniFight(5);
      const boss = state.boss!;
      boss.pattern = 1;
      boss.patternTime = 0;
      boss.beam = 0;
      boss.tell = 0;
      let lit = 0;
      for (let t = 0; t < MINI_PATTERN_SPAN - 0.1; t += 0.05) {
        quiet(state);
        tickBoss(state, 0.05);
        if (boss.beam > 0.25) lit += 0.05;
      }
      assert.ok(lit > 0.8 && lit < SPIRE_BEAM_TIME, `beam lit ${lit}s`);
      assert.equal(boss.beam, 0);
    });

    it('always leaves the column under the ship open when the Chime Cantor drops icicles', () => {
      const state = miniFight(4);
      const boss = state.boss!;
      boss.pattern = 1;
      boss.patternTime = 0;
      boss.tell = 0;
      boss.cooldown = 0;
      state.shipX = state.width * 0.58;
      tickBoss(state, 0.01);
      const icicles = state.enemyBullets.filter((bullet) => bullet.style === 'icicle');
      assert.equal(icicles.length, 4);
      assert.ok(icicles.every((bullet) => Math.abs(bullet.x - state.shipX) > 20));
    });

    it('keeps the mini-boss pool the same size as before', () => {
      SECTOR_MINIBOSSES.forEach((_, sector) => {
        const state = miniFight(sector);
        assert.equal(state.boss!.maxHp, Math.round(state.boss!.maxHp));
        assert.ok(state.boss!.maxHp >= 42 + sector * 6);
      });
    });
  });
});
