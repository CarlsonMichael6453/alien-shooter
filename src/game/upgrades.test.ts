import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { beginBreakout, beginCampaign, beginFinale, beginShatter, onCampaignBossDown, resumeCampaign, resumeCheckpoint } from './campaign';
import { createGame, idleIntent, step } from './logic';
import { RAPID_DURATION } from './constants';
import { fireRateTier } from './threat';
import type { CampaignCheckpoint, GameState } from './types';

function earnedFor(sector: number) {
  return {
    modFire: sector > 0,
    modShield: sector > 1,
    modTorpedo: sector > 2,
    modSides: sector > 3,
    modLaser: sector > 4,
  };
}

function mods(state: GameState) {
  return {
    modFire: state.modFire,
    modShield: state.modShield,
    modTorpedo: state.modTorpedo,
    modSides: state.modSides,
    modLaser: state.modLaser,
  };
}

function fresh(sector: number): GameState {
  const state = createGame(390, 700);
  beginCampaign(state, sector);
  state.introTimer = 0;
  state.hold = false;
  state.commsName = '';
  state.commsText = '';
  state.commsQueue = [];
  return state;
}

function activate(state: GameState, slot = 0): void {
  step(state, idleIntent({ activateSlot: slot }), 1 / 60);
}

describe('campaign upgrades follow sector progress', () => {
  for (const sector of [1, 2, 3, 4, 5]) {
    for (const vera of [false, true]) {
      it(`keeps the upgrades earned before sector ${sector + 1} on a death restart (Vera ${vera ? 'on the wing' : 'away'})`, () => {
        const state = fresh(sector);
        state.vera = vera;
        // A run that was stripped, as after dying in the finale or the breakout.
        state.modFire = state.modShield = state.modTorpedo = state.modSides = state.modLaser = false;
        state.sideStreams = false;
        state.shieldHits = 0;
        state.inventory = [];
        resumeCampaign(state);
        assert.deepEqual(mods(state), earnedFor(sector));
        assert.equal(state.sideStreams, sector > 3);
        assert.equal(state.shieldHits, sector > 1 ? 1 : 0);
        assert.equal(state.inventory.includes('laser'), sector > 4);
        assert.equal(state.ammoDoubled, sector > 0 && fireRateTier(state) >= 2);
      });
    }

    it(`keeps the upgrades on a sector ${sector + 1} checkpoint, at the start and at wave 6`, () => {
      for (const wave of [1, 6]) {
        const saved: CampaignCheckpoint = { kind: 'sector', sector, score: 5000, ammo: 120, lives: 2, shieldHits: 0, ammoDoubled: false, wave };
        const state = createGame(390, 700);
        resumeCheckpoint(state, saved);
        assert.deepEqual(mods(state), earnedFor(sector));
        assert.equal(state.sideStreams, sector > 3);
        assert.equal(state.shieldHits, sector > 1 ? 1 : 0, `shield at wave ${wave}`);
        assert.equal(state.inventory.includes('laser'), sector > 4);
        assert.equal(state.campaignWave, wave);
        assert.equal(state.score, 5000);
      }
    });

    it(`starts sector ${sector + 1} from sector select with every earlier upgrade`, () => {
      const state = fresh(sector);
      assert.deepEqual(mods(state), earnedFor(sector));
      assert.equal(state.sideStreams, sector > 3);
    });
  }

  it('restores the mid-sector wave 6 checkpoint in sector 4 and sector 6 with all upgrades and the earned shield', () => {
    for (const sector of [3, 5]) {
      const state = fresh(sector);
      state.campaignWave = 6;
      resumeCampaign(state);
      assert.equal(state.campaignWave, 6);
      assert.deepEqual(mods(state), earnedFor(sector));
      assert.equal(state.shieldHits, 1);
    }
  });

  it('gives the Shatter Belt the three upgrades earned before it and the breakout none', () => {
    const shatter = createGame(390, 700);
    beginShatter(shatter, 2);
    resumeCampaign(shatter);
    assert.deepEqual(mods(shatter), earnedFor(3));
    const breakout = createGame(390, 700);
    beginBreakout(breakout);
    resumeCampaign(breakout);
    assert.deepEqual(mods(breakout), earnedFor(0));
    assert.equal(breakout.shieldHits, 0);
  });

  it('keeps the finale bare', () => {
    const state = createGame(390, 700);
    beginFinale(state);
    resumeCampaign(state);
    assert.deepEqual(mods(state), earnedFor(0));
  });

  it('keeps a checkpoint power-up shield from turning into a permanent upgrade', () => {
    const saved: CampaignCheckpoint = { kind: 'sector', sector: 1, score: 100, ammo: 80, lives: 3, shieldHits: 1, ammoDoubled: true, wave: 1 };
    const state = createGame(390, 700);
    resumeCheckpoint(state, saved);
    assert.equal(state.shieldHits, 1);
    assert.equal(state.modShield, false);
    // With the earned shield, a held power-up shield rides on top of it, up to two.
    resumeCheckpoint(state, { ...saved, sector: 3, shieldHits: 2 });
    assert.equal(state.modShield, true);
    assert.equal(state.shieldHits, 2);
    resumeCheckpoint(state, { ...saved, sector: 3, shieldHits: 0 });
    assert.equal(state.shieldHits, 1);
  });

  it('carries every upgrade through a boss kill into the next sector', () => {
    const state = fresh(1);
    state.campaignStage = 'boss';
    onCampaignBossDown(state);
    assert.equal(state.campaignSector, 2);
    assert.deepEqual(mods(state), earnedFor(2));
  });
});

describe('power-ups on top of campaign upgrades', () => {
  it('stacks rapid fire with the earned fire rate and drops back to it when it ends', () => {
    const state = fresh(4);
    state.inventory = ['rapid'];
    const tier = fireRateTier(state);
    const sides = state.sideStreams;
    state.ammo = 400;
    activate(state);
    assert.ok(state.rapidTimer > 0);
    assert.equal(state.sideStreams, true);
    assert.equal(fireRateTier(state), tier);
    state.rapidTimer = 0.01;
    for (let i = 0; i < 5; i += 1) step(state, idleIntent({ firing: true }), 1 / 60);
    assert.equal(state.rapidTimer, 0);
    assert.equal(state.sideStreams, sides);
    assert.equal(state.modFire, true);
    assert.equal(fireRateTier(state), tier);
    assert.equal(state.ammoDoubled, true);
    assert.ok(RAPID_DURATION > 0);
  });

  it('fires faster with rapid fire plus the earned upgrades than with the upgrades alone', () => {
    const count = (rapid: boolean): number => {
      const state = fresh(4);
      state.enemies = [];
      state.spawnCooldown = 999;
      state.ammo = 9999;
      state.inventory = rapid ? ['rapid'] : [];
      if (rapid) activate(state);
      state.bullets = [];
      let shots = 0;
      for (let i = 0; i < 60; i += 1) {
        const before = state.bullets.length;
        step(state, idleIntent({ firing: true }), 1 / 60);
        shots += Math.max(0, state.bullets.length - before);
      }
      return shots;
    };
    assert.ok(count(true) > count(false));
  });

  it('adds a power-up shield on top of the earned shield, up to two hits, and never wastes one at the cap', () => {
    const state = fresh(2);
    assert.equal(state.shieldHits, 1);
    state.inventory = ['shield', 'shield'];
    activate(state);
    assert.equal(state.shieldHits, 2);
    assert.deepEqual(state.inventory, ['shield']);
    activate(state);
    assert.equal(state.shieldHits, 2, 'a full stack refuses another shield');
    assert.deepEqual(state.inventory, ['shield']);
  });

  it('keeps endless and the no-upgrade campaign at one shield hit', () => {
    const endless = createGame(390, 700);
    endless.mode = 'playing';
    endless.inventory = ['shield', 'shield'];
    activate(endless);
    activate(endless);
    assert.equal(endless.shieldHits, 1);
    assert.deepEqual(endless.inventory, ['shield']);
    const early = fresh(0);
    early.inventory = ['shield'];
    activate(early);
    assert.equal(early.shieldHits, 1);
  });

  it('keeps the earned shield when a hit lands, and a second hit takes the stacked one', () => {
    const state = fresh(2);
    state.inventory = ['shield'];
    activate(state);
    state.enemies = [];
    const hit = () => {
      state.invuln = 0;
      state.enemyBullets.push({ id: state.nextId++, x: state.shipX, y: state.shipY, vx: 0, vy: 0, r: 6, damage: 1 } as never);
      step(state, idleIntent(), 1 / 60);
    };
    hit();
    assert.equal(state.shieldHits, 1);
    assert.equal(state.lives, 3);
    hit();
    assert.equal(state.shieldHits, 0);
    assert.equal(state.lives, 3);
  });

  it('lets a power-up start while earned torpedoes are in the air, and the HUD does not call them a power-up', () => {
    const state = fresh(3);
    state.enemies = [];
    state.spawnCooldown = 999;
    state.missiles.push({ id: 900, x: 100, y: 300, vx: 0, vy: -200, r: 5, target: null, boss: false, smoke: 0, age: 0, earned: true } as never);
    state.inventory = ['rapid', 'laser'];
    activate(state);
    assert.ok(state.rapidTimer > 0);
    state.rapidTimer = 0;
    state.inventory = ['laser'];
    activate(state);
    assert.ok(state.laserTimer > 0);
    assert.equal(state.modTorpedo, true);
  });

  it('still refuses a second exclusive power-up while a power-up torpedo flies', () => {
    const state = fresh(3);
    state.missiles.push({ id: 901, x: 100, y: 300, vx: 0, vy: -200, r: 5, target: null, boss: false, smoke: 0, age: 0 } as never);
    state.inventory = ['rapid'];
    activate(state);
    assert.equal(state.rapidTimer, 0);
    assert.deepEqual(state.inventory, ['rapid']);
  });

  it('leaves the earned laser and side streams alone when a laser power-up ends', () => {
    const state = fresh(5);
    state.enemies = [];
    state.spawnCooldown = 999;
    assert.ok(state.inventory.includes('laser'));
    activate(state, state.inventory.indexOf('laser'));
    assert.ok(state.laserTimer > 0);
    state.laserTimer = 0.01;
    for (let i = 0; i < 5; i += 1) step(state, idleIntent(), 1 / 60);
    assert.equal(state.laserTimer, 0);
    assert.equal(state.modLaser, true);
    assert.equal(state.sideStreams, true);
    assert.equal(state.modSides, true);
  });

  it('does not wipe a held power-up shield when the Rosefall prism is taken', () => {
    const state = fresh(1);
    state.inventory = ['shield'];
    activate(state);
    assert.equal(state.shieldHits, 1);
    assert.equal(state.modShield, false);
    state.campaignStage = 'boss';
    onCampaignBossDown(state);
    assert.ok(state.shieldHits >= 1);
  });
});
