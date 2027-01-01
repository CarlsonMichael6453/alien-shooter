import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CAMPAIGN_SECTORS, FINALE_STAGES, FRESH_CAMPAIGN, SECTOR_BOSS_CHECKPOINT, SECTOR_MINIBOSS_WAVE,
  advanceComms, beginBreakout, beginCampaign, campaignBossHp, finaleStageHp,
  loadCampaign, mergeProgress, progressFromState, resumeCheckpoint, saveCampaign,
} from './campaign';
import { checkpointLabel, loadCheckpoint, saveCheckpoint } from './checkpoint';
import { collide } from './combat';
import { START_LIVES } from './constants';
import { damageBoss } from './enemies';
import { createGame, idleIntent, makeEnemy, restartFromCheckpoint, step } from './logic';
import { createRng } from './rng';
import { scaledHp } from './threat';
import { memoryStore } from '../ui/kv';

const fresh = () => createGame(320, 568, createRng(19));

describe('a campaign from Breakout through the ending', () => {
  it('retries in place without carrying over weapons, tripwires, effects or position from a loss', () => {
    const game = fresh();
    beginBreakout(game);
    const saved = game.checkpoint!;
    game.lives = 1;
    game.shipX = 50;
    game.enemies = [makeEnemy({ x: game.shipX, y: game.shipY })];
    collide(game, 1 / 60);
    assert.equal(game.mode, 'over');
    game.inventory = ['bomb'];
    game.laserTimer = 4;
    game.rapidTimer = 3;
    game.bullets.push({ id: 9, x: 20, y: 50, r: 3, vx: 0, vy: 0 });
    restartFromCheckpoint(game, saved);
    assert.equal(game.mode, 'playing');
    assert.equal(game.shipX, game.width / 2);
    assert.equal(game.tripwires.length, 1);
    assert.equal(game.invuln, 0);
    assert.equal(game.laserTimer + game.rapidTimer + game.bullets.length + game.inventory.length, 0);
    assert.equal(game.checkpoint?.kind, 'breakout');
  });

  for (const reload of [false, true]) {
    it(reload ? 'dies and continues from disk at each distinct checkpoint' : 'reaches every checkpoint in order without sector jumps', async () => {
      const store = memoryStore();
      let game = fresh();
      let progress = { ...FRESH_CAMPAIGN };
      const marks: string[] = [];
      const bosses = new Set<string>();
      const visited = new Set<number>();
      beginBreakout(game);
      // Exercise the actual transition clock, dialogue, boss kills, persistence and credits
      // handoff. The pilot clears ordinary enemies immediately. This is not a balance test.
      for (let frame = 0; frame < 60000; frame++) {
        const current = mergeProgress(progress, progressFromState(game));
        if (JSON.stringify(current) !== JSON.stringify(progress)) {
          await saveCampaign(store, current);
          progress = await loadCampaign(store);
          assert.deepEqual(progress, current);
        }
        if (game.mode === 'over') break;
        if (game.campaignStage === 'waves') visited.add(game.campaignSector);
        const mark = game.checkpoint;
        assert.ok(mark);
        if (game.campaignStage === 'shatter') assert.equal(mark.kind, 'shatter', 'Continue must return to the belt');
        const label = [mark.kind, mark.sector, mark.wave].join('/');
        if (label !== marks.at(-1)) {
          marks.push(label);
          await saveCheckpoint(store, mark);
          assert.deepEqual(await loadCheckpoint(store), mark);
          if (reload) {
            // Real collision and loss accounting, then reconstruct a new game using the persisted mark.
            game.lives = 1;
            game.shieldHits = game.invuln = 0;
            game.enemies = [makeEnemy({ x: game.shipX, y: game.shipY })];
            game.pickups = [];
            game.bullets = [];
            collide(game, 1 / 60);
            assert.equal(game.mode, 'over', label);
            assert.ok(game.checkpoint);
            await saveCheckpoint(store, game.checkpoint);
            const saved = await loadCheckpoint(store);
            assert.ok(saved);
            assert.equal(checkpointLabel(saved), checkpointLabel(mark));
            game = fresh();
            resumeCheckpoint(game, saved);
            assert.equal(game.mode, 'playing');
            assert.equal(game.lives, START_LIVES);
            assert.equal(game.score, mark.score);
            assert.equal(game.ammo, mark.ammo);
            assert.equal(game.campaignSector, mark.sector);
            assert.equal(game.checkpoint?.wave, mark.wave);
            const boss = mark.kind === 'finale' || (mark.kind === 'sector' && mark.wave === SECTOR_BOSS_CHECKPOINT);
            assert.equal(game.bossLosses, boss ? 1 : 0, label);
          }
        }
        if (game.commsText) advanceComms(game);
        if (game.boss && !game.hold) {
          const { campaignStage: stage, campaignSector: sector, breakoutBoss: hangar, finaleStage } = game;
          if (stage === 'boss' && !hangar) assert.equal(game.boss.maxHp, scaledHp(campaignBossHp(sector, false, reload ? 1 : 0), game), label);
          if (stage === 'finale') assert.equal(game.boss.maxHp, scaledHp(finaleStageHp(finaleStage, reload ? 1 : 0), game), label);
          bosses.add([hangar ? 'hangar' : stage, sector, finaleStage].join('/'));
          damageBoss(game, game.boss.maxHp);
        }
        game.invuln = 1;
        game.enemies = [];
        step(game, idleIntent(), 0.05);
      }
      assert.equal(game.mode, 'over', marks.join(' '));
      assert.equal(game.campaignCleared, true);
      const last = CAMPAIGN_SECTORS.length - 1;
      assert.deepEqual(progress, { sector: last, cleared: true, breakout: true, finale: true, belt: true, veraRevealed: true });
      assert.equal(visited.size, CAMPAIGN_SECTORS.length);
      assert.equal(bosses.size, 2 + 2 * CAMPAIGN_SECTORS.length + FINALE_STAGES);
      const expected = ['breakout/0/1'];
      for (let i = 0; i <= last; i++) {
        for (const wave of [1, SECTOR_MINIBOSS_WAVE + 1, SECTOR_BOSS_CHECKPOINT]) expected.push(['sector', i, wave].join('/'));
        if (i === 2) expected.push('shatter/2/1');
      }
      for (let i = 1; i <= FINALE_STAGES; i++) expected.push(['finale', last, i].join('/'));
      assert.deepEqual(marks, expected);
      for (const open of [beginBreakout, (state: typeof game) => beginCampaign(state, 0)]) {
        const replay = fresh();
        open(replay);
        assert.deepEqual(mergeProgress(await loadCampaign(store), progressFromState(replay)), progress);
      }
    });
  }
});
