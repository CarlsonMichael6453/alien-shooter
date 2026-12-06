import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { openingGun, shapesFor } from './campaign';
import { ENEMY_ART_SIZE, ENEMY_DRAW_SIZE, enemyArtId, enemyArtKey, enemyArtSector, type EnemyArtId } from './enemyArt';
import { createGame, makeEnemy } from './logic';
import { tickHeavyGuns } from './enemies';
import type { EnemyShape } from './types';

const SPRITE_SOURCE = readFileSync('src/render/enemySprites.ts', 'utf8');
const IDS = Object.keys(ENEMY_ART_SIZE) as EnemyArtId[];

describe('painted grunts', () => {
  it('paints each sector with the ships the wave mix actually sends', () => {
    const painted = new Set<EnemyArtId>();
    for (let sector = 0; sector < 6; sector += 1) {
      for (let wave = 1; wave <= 10; wave += 1) {
        for (let n = 0; n < 12; n += 1) {
          const id = enemyArtId(sector, shapesFor(sector, n, wave));
          if (id) painted.add(id);
        }
      }
    }
    assert.deepEqual([...painted].sort(), [...IDS].sort(), 'all twelve grunts show up in play');
    // Rosefall keeps its bow ships.
    for (const shape of ['saucer', 'dart', 'cruiser'] as EnemyShape[]) assert.equal(enemyArtId(1, shape), null);
  });

  it('keeps the first Cinder Reach wave to the old scouts', () => {
    for (let n = 0; n < 12; n += 1) assert.notEqual(shapesFor(0, n, 1), 'cruiser');
    assert.ok([0, 1, 2, 3, 4, 5, 6, 7].some((n) => shapesFor(0, n, 2) === 'cruiser'));
  });

  it('only paints in campaign waves, mini-boss and boss stages', () => {
    const state = createGame(390, 700);
    state.runKind = 'endless';
    state.campaignSector = 4;
    assert.equal(enemyArtSector(state), 4, 'endless flies the painted worlds too');
    state.runKind = 'campaign';
    state.campaignSector = 3;
    for (const stage of ['breakout', 'shatter', 'finale'] as const) {
      state.campaignStage = stage;
      assert.equal(enemyArtSector(state), null, stage);
    }
    for (const stage of ['waves', 'miniboss', 'boss'] as const) {
      state.campaignStage = stage;
      assert.equal(enemyArtSector(state), 3, stage);
    }
  });

  it('ships a sprite file for every grunt at its declared size', () => {
    for (const id of IDS) {
      assert.ok(SPRITE_SOURCE.includes(`'${enemyArtKey(id)}': require('../../assets/enemies/${id}.webp')`), `${id} is loaded`);
      assert.ok(ENEMY_DRAW_SIZE[id] > 30, `${id} draw size`);
      const file = readFileSync(`assets/enemies/${id}.webp`);
      assert.equal(file.toString('ascii', 0, 4), 'RIFF');
      assert.equal(file.toString('ascii', 12, 16), 'VP8X', `${id} carries alpha`);
      const w = file.readUIntLE(24, 3) + 1;
      const h = file.readUIntLE(27, 3) + 1;
      assert.deepEqual([w, h], [...ENEMY_ART_SIZE[id]], id);
    }
  });

  it('makes Tidehollow urchin pods and Hollow Drift vein chunks spit', () => {
    for (const sector of [2, 3]) {
      assert.ok(openingGun(sector, 'rock') < 5);
      const state = createGame(390, 700);
      state.mode = 'playing';
      state.runKind = 'campaign';
      state.campaignSector = sector;
      state.campaignStage = 'waves';
      state.shipX = 195;
      state.shipY = 600;
      state.enemies = [makeEnemy({ x: 100, y: 200, shape: 'rock', gun: 0.01 })];
      tickHeavyGuns(state, 0.05);
      assert.equal(state.enemyBullets.length, 1, `sector ${sector + 1} rock spat`);
      assert.ok(state.enemyBullets[0].color, 'themed shot colour');
    }
  });

  it('keeps rocks silent in other sectors and the belt', () => {
    for (const [runKind, sector, stage] of [['campaign', 4, 'waves'], ['campaign', 2, 'shatter'], ['endless', 4, 'waves']] as const) {
      const state = createGame(390, 700);
      state.mode = 'playing';
      state.runKind = runKind;
      state.campaignSector = sector;
      state.campaignStage = stage;
      state.enemies = [makeEnemy({ x: 100, y: 200, shape: 'rock', gun: 0.01 })];
      tickHeavyGuns(state, 0.05);
      assert.equal(state.enemyBullets.length, 0, `${runKind} ${sector} ${stage}`);
    }
  });

  it('gives Tidehollow, Hollow Drift and Rime their own shot colours, and Shard Charge a six-way burst', () => {
    const seen = new Map<number, Set<string | undefined>>();
    for (const sector of [2, 3, 4]) {
      const colors = new Set<string | undefined>();
      for (let i = 0; i < 60; i += 1) {
        const state = createGame(390, 700);
        state.mode = 'playing';
        state.runKind = 'campaign';
        state.campaignSector = sector;
        state.campaignStage = 'waves';
        state.enemies = [makeEnemy({ x: 195, y: 200, shape: sector === 3 ? 'mine' : 'dart', gun: 0.01 })];
        tickHeavyGuns(state, 0.05);
        if (sector === 3) assert.equal(state.enemyBullets.length, 6, 'shard charge bursts six ways');
        for (const bullet of state.enemyBullets) colors.add(bullet.color);
      }
      assert.ok(colors.size > 0 && !colors.has(undefined), `sector ${sector} tinted`);
      seen.set(sector, colors);
    }
    const all = [...seen.values()].flatMap((set) => [...set]);
    assert.equal(new Set(all).size, all.length, 'no colour shared between sectors');
  });
});
