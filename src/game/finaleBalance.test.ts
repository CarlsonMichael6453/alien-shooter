import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGame, idleIntent, step } from './logic';
import { scaledHp } from './threat';
import {
  FINALE_LIST_AMMO,
  FINALE_MERCY_STEP,
  FINALE_POWERS,
  FINALE_STAGES,
  FINALE_STAGE_FLOOR,
  FINALE_STAGE_HP,
  FINALE_STAGE_TEMPO,
  FINALE_TELEGRAPH,
  beginFinale,
  campaignBossHp,
  finaleStageHp,
  finaleTempo,
  onCampaignBossDown,
  resumeCheckpoint,
  tickCampaign,
} from './campaign';

type Game = ReturnType<typeof createGame>;

/** One campaign tick with the talk skipped. */
function tick(state: Game, dt = 0.1): void {
  state.commsText = '';
  state.commsQueue = [];
  state.hold = false;
  tickCampaign(state, dt);
}

/** End the run the way play does: one fatal shot on a ship with no shield. */
function loseRun(state: Game): void {
  state.mode = 'playing';
  state.hold = false;
  state.lives = 1;
  state.shieldHits = 0;
  state.invuln = 0;
  state.enemyBullets.push({ id: 9000 + state.enemyBullets.length, x: state.shipX, y: state.shipY, vx: 0, vy: 0, r: 6, color: '#fff' });
  step(state, idleIntent(), 0.016);
  assert.equal(state.mode, 'over', 'the run is lost');
}

function untilBoss(state: Game): NonNullable<Game['boss']> {
  for (let i = 0; i < 80 && !state.boss; i += 1) tick(state);
  assert.ok(state.boss, 'the Engine arrives');
  return state.boss;
}

describe('the dark last stage', () => {
  it('lets the pilot fire their own guns, with the laser left in the item slots', () => {
    const state = createGame(390, 844);
    beginFinale(state, FINALE_STAGES);
    untilBoss(state);
    // A few seconds of the fight with the trigger held and no item used.
    for (let i = 0; i < 240; i += 1) {
      state.commsText = '';
      state.commsQueue = [];
      state.hold = false;
      state.lives = 9;
      step(state, idleIntent({ firing: true }), 1 / 60);
    }
    assert.equal(state.mode, 'playing');
    assert.equal(state.finaleDark, true, 'the lights are out');
    assert.equal(state.laserTimer, 0, 'the laser is not lit for the pilot');
    assert.ok(state.bullets.some((bullet) => !bullet.tint), 'the ship fires its own shots');
    assert.ok(state.inventory.includes('laser'), 'the laser waits in the item slots');
  });
});

describe('the finale builds', () => {
  it('gives every stage more health than the one before, and the last the most by far', () => {
    assert.equal(FINALE_STAGE_HP.length, FINALE_STAGES);
    assert.equal(FINALE_STAGE_FLOOR.length, FINALE_STAGES);
    for (let stage = 2; stage <= FINALE_STAGES; stage += 1) {
      assert.ok(finaleStageHp(stage) > finaleStageHp(stage - 1), `stage ${stage} outlasts stage ${stage - 1}`);
    }
    for (let stage = 1; stage <= FINALE_STAGES; stage += 1) {
      assert.ok(finaleStageHp(stage) >= FINALE_STAGE_FLOOR[stage - 1], `stage ${stage} is no weaker than it first shipped`);
    }
    // The bare ship of stage 1 stays the softest fight; the last stage dwarfs the last world's boss.
    assert.ok(finaleStageHp(1) < campaignBossHp(0, false));
    assert.ok(finaleStageHp(FINALE_STAGES) >= campaignBossHp(5, false) * 2);
  });

  it('eases a stage after each loss in a row, down to the health it first shipped with', () => {
    for (let stage = 1; stage <= FINALE_STAGES; stage += 1) {
      const full = FINALE_STAGE_HP[stage - 1];
      const floor = FINALE_STAGE_FLOOR[stage - 1];
      assert.equal(finaleStageHp(stage, 0), full);
      assert.equal(finaleStageHp(stage, 1), Math.max(floor, Math.round(full * (1 - FINALE_MERCY_STEP))));
      let last: number = full;
      for (let losses = 1; losses <= 8; losses += 1) {
        const now = finaleStageHp(stage, losses);
        assert.ok(now <= last, `stage ${stage} never grows back after loss ${losses}`);
        assert.ok(now >= floor, `stage ${stage} never drops under its first pool`);
        last = now;
      }
      assert.equal(finaleStageHp(stage, 3), floor, `three losses bring stage ${stage} to its first pool`);
    }
    // Out-of-range stages and counts are read as the nearest real one.
    assert.equal(finaleStageHp(0), FINALE_STAGE_HP[0]);
    assert.equal(finaleStageHp(99), FINALE_STAGE_HP[FINALE_STAGES - 1]);
    assert.equal(finaleStageHp(4, -2), FINALE_STAGE_HP[3]);
  });

  it('spawns a stage at full health, eased on a retry, and full again at the next stage', () => {
    const state = createGame(390, 700);
    beginFinale(state, 4);
    assert.equal(state.bossLosses, 0);
    const first = untilBoss(state).maxHp;
    assert.equal(first, scaledHp(finaleStageHp(4, 0), state));

    // Quit and Continue: not a loss, so the stage is as strong as it was.
    assert.equal(state.checkpoint?.kind, 'finale');
    resumeCheckpoint(state, state.checkpoint!);
    assert.equal(state.bossLosses, 0);
    assert.equal(untilBoss(state).maxHp, first);

    // Lose, and retry from the stage's checkpoint.
    loseRun(state);
    assert.equal(state.checkpoint?.losses, 1);
    resumeCheckpoint(state, state.checkpoint!);
    assert.equal(state.finaleStage, 4);
    assert.equal(state.bossLosses, 1);
    const second = untilBoss(state).maxHp;
    assert.equal(second, scaledHp(finaleStageHp(4, 1), state));
    assert.ok(second < first);

    loseRun(state);
    resumeCheckpoint(state, state.checkpoint!);
    assert.equal(state.bossLosses, 2);
    const third = untilBoss(state).maxHp;
    assert.equal(third, scaledHp(finaleStageHp(4, 2), state));
    assert.ok(third < second);

    // Win it: the next stage starts from full health.
    state.boss = null;
    assert.equal(onCampaignBossDown(state), false);
    for (let i = 0; i < 80 && state.finaleStage === 4; i += 1) tick(state);
    assert.equal(state.finaleStage, 5);
    assert.equal(state.bossLosses, 0);
    assert.equal(state.checkpoint?.wave, 5);
    assert.equal(state.checkpoint?.losses, undefined, 'the new stage\u2019s checkpoint starts its own count');
    assert.equal(untilBoss(state).maxHp, scaledHp(finaleStageHp(5, 0), state));
  });

  it('opens a finale started from the world list with enough rounds for the long stages', () => {
    const fresh = createGame(390, 700);
    assert.ok(fresh.ammo < FINALE_LIST_AMMO, 'a first run starts with less');
    beginFinale(fresh);
    assert.equal(fresh.ammo, FINALE_LIST_AMMO);
    assert.equal(fresh.checkpoint?.ammo, FINALE_LIST_AMMO, 'a retry gets the same stock');
    // A pilot who brings more keeps it, and a saved checkpoint keeps its own count.
    const rich = createGame(390, 700);
    rich.ammo = 5000;
    beginFinale(rich);
    assert.equal(rich.ammo, 5000);
    const saved = createGame(390, 700);
    resumeCheckpoint(saved, { kind: 'finale', sector: 5, score: 10, ammo: 86, lives: 3, shieldHits: 0, wave: 3 });
    assert.equal(saved.ammo, 86);
  });

  it('does not carry losses at a world boss into the finale', () => {
    const state = createGame(390, 700);
    state.bossLosses = 3;
    beginFinale(state);
    assert.equal(state.bossLosses, 0);
    assert.equal(untilBoss(state).maxHp, scaledHp(finaleStageHp(1, 0), state));
  });

  it('fires the stolen powers a quarter faster in the last stage only', () => {
    assert.equal(FINALE_STAGE_TEMPO.length, FINALE_STAGES);
    for (let stage = 1; stage < FINALE_STAGES; stage += 1) assert.equal(finaleTempo(stage), 1, `stage ${stage} keeps the first pace`);
    assert.equal(finaleTempo(FINALE_STAGES), 1.25);

    /** Ember fans fired in three seconds of a stage once the Engine has opened fire, five shots to a fan. */
    const emberFans = (stage: number): number => {
      const state = createGame(390, 700);
      beginFinale(state, stage);
      untilBoss(state);
      // Hold the Engine on Ember, past its wind-up: the last stage would otherwise cycle to the next power.
      const hold = () => {
        state.finalePower = 0;
        state.finalePowerTime = FINALE_TELEGRAPH + 0.5;
      };
      const embers = () => state.enemyBullets.filter((shot) => shot.color === FINALE_POWERS[0].color).length;
      // Wait out the Engine's entrance: count from its first fan.
      for (let i = 0; i < 400 && embers() === 0; i += 1) {
        hold();
        tick(state, 0.01);
      }
      assert.ok(embers() > 0, `stage ${stage} opens fire`);
      let shots = 0;
      for (let i = 0; i < 300; i += 1) {
        state.enemyBullets = [];
        hold();
        tick(state, 0.01);
        shots += embers();
      }
      return shots / 5;
    };
    const early = emberFans(2);
    const last = emberFans(FINALE_STAGES);
    assert.ok(early >= 4 && early <= 7, `stage 2 sends ${early} fans in three seconds`);
    assert.ok(last > early, `the last stage sends more (${last} against ${early})`);
    assert.ok(Math.abs(last / early - 1.25) < 0.25, `about a quarter more (${last} against ${early})`);
  });

  it('throws shards at the ship along with the rocks in the Drift stage', () => {
    const state = createGame(390, 700);
    beginFinale(state, 5);
    untilBoss(state);
    let rocks = 0;
    let shards = 0;
    for (let i = 0; i < 120; i += 1) {
      const before = state.enemies.length;
      state.enemyBullets = [];
      tick(state, 0.05);
      rocks += Math.max(0, state.enemies.length - before);
      shards += state.enemyBullets.filter((shot) => shot.color === FINALE_POWERS[3].color).length;
    }
    assert.ok(rocks >= 4, `${rocks} rocks`);
    assert.ok(shards >= 3, `${shards} shards`);
    assert.equal(shards % 3, 0, 'shards come in bursts of three');
  });
});
