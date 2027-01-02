import { clampLaserAngle, laserAngleFromStick } from './laserAim';
import {
  AMMO_FIRST_DELAY,
  AMMO_INTERVAL_FAST,
  AMMO_INTERVAL_SLOW,
  AMMO_RELATIVE_50,
  AMMO_RELATIVE_100,
  AMMO_RELATIVE_200,
  BATTLESHIP_HP,
  BOMB_BLAST_TIME,
  BOMB_DAMAGE,
  BOMB_FUSE,
  BOMB_SPEED,
  BULLET_DAMAGE,
  BULLET_RADIUS,
  BULLET_SPEED,
  CARRIER_HP,
  FIRE_INTERVAL,
  SIDE_OFFSET,
  SIDE_STREAM_SCORE,
  WEAPONS_UPGRADE_SCORE,
  INVULN_TIME,
  KEYBOARD_SPEED,
  STICK_SPEED,
  LASER_DPS,
  LASER_DURATION,
  MAX_BULLETS,
  MAX_INVENTORY,
  MISSILE_COUNT,
  MISSILE_DAMAGE,
  MISSILE_INTERVAL,
  MISSILE_SPEED,
  MISSILE_TURN,
  RAPID_CONE,
  RAPID_DURATION,
  RAPID_RATE,
  SECTOR_BANNER,
  SHIP_HIT_RADIUS,
  SHIP_MARGIN,
  START_AMMO,
  START_LIVES,
  WARP_DURATION,
  WINGMAN_DURATION,
  WINGMAN_INTERVAL,
} from './constants';
import { createRng } from './rng';
import { isDateKey } from './daily';
import { freshRun, inventoryCap, isBossWave, offerOpen, prepareEndless, spawnEndlessBoss, startEndlessRun, syncWorld, tickEndless } from './endless';
import { ammoBoxScale, themedDrop } from './runRules';
import { dropRateBonus, extraMissiles, fireRateBonus, magnetReach, pierceCount, powerDurationBonus, widePairs } from './runUpgrades';
import { perkFireBonus, perkShipId, perkTractorReach } from './perks';
import { nextBossScore } from './sectors';
import { CAMPAIGN_SECTORS, campaignField, clearCampaignRun, resumeCampaign, resumeCheckpoint, tickCampaign } from './campaign';
import { noteAmmoDouble, scaledFireWait, scaledHp, scaledSpeed } from './threat';
import { clamp, easeOut, halfScreenRadius, hits, lerp, pointSegmentDistance } from './fieldMath';
import { beamNose } from './beam';
import { collide } from './combat';
import { moveEnemyBullets, rollPower, tickBoss, tickBossFx, tickHeavyGuns, tickWingmen } from './enemies';
import { chooseMissileTarget, tickMissiles } from './missiles';
export type { MissileAim } from './missiles';
export { chooseMissileTarget };
import { warpPace } from './pace';
import { burst, explode, pushParticle } from './particles';
import { driftStars, seedStars } from './stars';
import { DEFAULT_SHIP } from './ships';
import { whirlpoolPull } from './bossAttacks';
import { freshCues, isPowerKind, type Blast, type Bomb, type Boss, type CampaignCheckpoint, type Enemy, type EnemyBullet, type GameState, type Intent, type Missile, type Pickup, type PickupKind, type PowerKind, type Rng } from './types';

export interface Difficulty {
  spawnInterval: number;
  speed: number;
  maxEnemies: number;
  wobble: number;
  cruiserChance: number;
  saucerChance: number;
}

export function idleIntent(partial: Partial<Intent> = {}): Intent {
  return {
    moveActive: false,
    targetX: 0,
    targetY: 0,
    firing: false,
    keyX: 0,
    keyY: 0,
    start: false,
    restart: false,
    activateSlot: null,
    fireDragX: 0,
    fireDragY: 0,
    stickX: 0,
    stickY: 0,
  hoverActive: false,
  hoverX: 0,
  hoverY: 0,
  laserAimActive: false,
  laserAimX: 0,
  laserAimY: 0,
  ...partial,
};
}

export function difficulty(time: number): Difficulty {
  const t = clamp(time / 80, 0, 1);
  const s = t * t * (3 - 2 * t);
  return {
    spawnInterval: lerp(1.28, 0.5, s),
    speed: lerp(92, 210, s),
    maxEnemies: Math.round(lerp(4, 7, s)),
    wobble: lerp(12, 36, s),
    cruiserChance: lerp(0.06, 0.18, s),
    saucerChance: lerp(0.24, 0.34, s),
  };
}

export { halfScreenRadius } from './fieldMath';

/** Box sizes. The 50 box weighs 1.5 times its old share. The 100 and 200 shares stay 0.3 and 0.1. */
export function rollAmmoAmount(rng: Rng): 50 | 100 | 200 {
  const total = AMMO_RELATIVE_50 + AMMO_RELATIVE_100 + AMMO_RELATIVE_200;
  const roll = rng.next() * total;
  if (roll < AMMO_RELATIVE_50) return 50;
  if (roll < AMMO_RELATIVE_50 + AMMO_RELATIVE_100) return 100;
  return 200;
}

export function createGame(
  width: number,
  height: number,
  rng: Rng = createRng((Math.random() * 0xffffffff) >>> 0),
): GameState {
  const state: GameState = {
    mode: 'ready',
    run: freshRun(),
    runKind: 'endless',
    campaignSector: 0,
    campaignCleared: false,
    introText: '',
    introTimer: 0,
    campaignStage: 'waves',
    shatterPhase: 'off',
    shatterWarn: 0,
    shatterQuiet: 0,
    beltCleared: false,
    breakoutBoss: false,
    breakoutCleared: false,
    tripwires: [],
    tripwireTimer: 0,
    tripwireSide: 0,
    robotTimer: 2.2,
    campaignWave: 1,
    vera: false,
    veraLeaving: false,
    veraX: width / 2 + 70,
    veraY: height - 150,
    veraVx: 0,
    veraVy: 0,
    veraCooldown: 0,
    modFire: false,
    modShield: false,
    modTorpedo: false,
    modSides: false,
    modLaser: false,
    torpedoCooldown: 0,
    finaleDark: false,
    finaleDarkNoted: false,
    finaleGifts: 0,
    finaleStage: 0,
    finaleTaken: 0,
    finaleTransferGem: -1,
    finaleTransfer: 0,
    modNova: false,
    novaTimer: 0,
    novaFlash: 0,
    finalePhase: 0,
    finalePower: -1,
    finalePowerTime: 0,
    finalePowerCooldown: 0,
    rigSplit: false,
    vortex: 0,
    vortexX: 0,
    vortexY: 0,
    pullX: 0,
    pullY: 0,
    campaignBriefed: false,
    waveNoted: false,
    commsName: '',
    commsText: '',
    commsMood: '',
    commsQueue: [],
    commsHold: false,
    commsForm: -1,
    commsPortrait: '',
    levelBreak: 0,
    levelDone: '',
    levelNext: '',
    checkpoint: null,
    bossLosses: 0,
    width,
    height,
    time: 0,
    score: 0,
    best: 0,
    lives: START_LIVES,
    shipX: width / 2,
    shipY: height - 118,
    firing: false,
    invuln: 0,
    hitFlash: 0,
    shake: 0,
    muzzle: 0,
    fireCooldown: 0,
    weaponsUpgrade: false,
    ammoDoubled: false,
    sideStreams: false,
    sideCooldown: 0,
    sideLeft: true,
    devStartScore: 0,
    upgradeFlash: 0,
    spawnCooldown: 0.55,
    shotsFired: 0,
    cues: freshCues(),
    dryClock: 0,
    waveClearCued: false,
    overTimer: 0,
    ammo: START_AMMO,
    inventory: [],
    rapidTimer: 0,
    laserTimer: 0,
    laserAngle: -Math.PI / 2,
    shieldHits: 0,
    wingmanTimer: 0,
    wingmanCooldown: 0,
    warpTimer: 0,
    missileLeft: 0,
    missileCooldown: 0,
    sector: 0,
    bossScore: nextBossScore(0),
    sectorBanner: 0,
    wave: 1,
    waveSpawned: 0,
    waveBreak: 0,
    shipId: DEFAULT_SHIP,
    trailId: null,
    spark: 0,
    hold: false,
    hitStop: 0,
    flash: 0,
    bossFx: null,
    nextId: 1,
    bullets: [],
    missiles: [],
    enemyBullets: [],
    enemies: [],
    pickups: [],
    boss: null,
    bomb: null,
    blast: null,
    particles: [],
    stars: [],
    ammoCooldown: AMMO_FIRST_DELAY,
    powerCooldown: 8,
    rng,
  };
  seedStars(state);
  clampShip(state);
  return state;
}

export function makeEnemy(partial: Partial<Enemy> & Pick<Enemy, 'x' | 'y'>): Enemy {
  const hp = partial.hp ?? 1;
  return {
    id: partial.id ?? 1,
    kind: partial.kind ?? 'alien',
    shape: partial.shape ?? 'saucer',
    x: partial.x,
    y: partial.y,
    baseX: partial.baseX ?? partial.x,
    vx: partial.vx ?? 0,
    vy: partial.vy ?? 120,
    r: partial.r ?? 22,
    rot: partial.rot ?? 0,
    rotSpeed: partial.rotSpeed ?? 0,
    phase: partial.phase ?? 0,
    wobbleAmp: partial.wobbleAmp ?? 0,
    wobbleFreq: partial.wobbleFreq ?? 1,
    tint: partial.tint ?? 0.2,
    score: partial.score ?? 100,
    hp,
    maxHp: partial.maxHp ?? hp,
    gun: partial.gun ?? 999,
  };
}

export function resizeGame(state: GameState, width: number, height: number): void {
  if (width <= 0 || height <= 0) return;
  if (state.width === width && state.height === height) return;
  const sx = state.width > 0 ? width / state.width : 1;
  const sy = state.height > 0 ? height / state.height : 1;
  state.shipX *= sx;
  state.shipY *= sy;
  for (const enemy of state.enemies) {
    enemy.x *= sx;
    enemy.y *= sy;
    enemy.baseX *= sx;
  }
  for (const bullet of state.bullets) {
    bullet.x *= sx;
    bullet.y *= sy;
  }
  for (const missile of state.missiles) {
    missile.x *= sx;
    missile.y *= sy;
  }
  for (const pickup of state.pickups) {
    pickup.x *= sx;
    pickup.y *= sy;
  }
  for (const particle of state.particles) {
    particle.x *= sx;
    particle.y *= sy;
  }
  if (state.boss) {
    state.boss.x *= sx;
    state.boss.y *= sy;
  }
  for (const bullet of state.enemyBullets) {
    bullet.x *= sx;
    bullet.y *= sy;
  }
  if (state.bomb) {
    state.bomb.x *= sx;
    state.bomb.y *= sy;
  }
  if (state.blast) {
    state.blast.x *= sx;
    state.blast.y *= sy;
    state.blast.maxRadius = halfScreenRadius(width, height);
  }
  state.width = width;
  state.height = height;
  clampShip(state);
}

export function step(state: GameState, intent: Intent, dt: number): void {
  const frame = clamp(dt, 0, 0.05);
  // Only real power-ups may sit in a slot; a stray 'ammo' once crashed the slot badges.
  if (!state.inventory.every(isPowerKind)) state.inventory = (state.inventory as unknown[]).filter(isPowerKind);
  if (state.hitStop > 0) {
    // Freeze-frame on a boss kill: nothing moves for a beat.
    state.hitStop = Math.max(0, state.hitStop - frame);
    return;
  }
  if (state.hold) {
    if (state.mode !== 'playing') return;
    state.time += frame;
    decayJuice(state, frame);
    moveShip(state, intent, frame);
    updateAim(state, intent);
    fire(state, intent, frame);
    moveBullets(state, frame);
    collide(state, frame);
    driftStars(state, frame);
    // Explosions keep playing while a line is up.
    moveParticles(state, frame);
    tickBossFx(state, frame);
    return;
  }

  if (state.mode === 'over') {
    driftStars(state, frame);
    decayJuice(state, frame);
    moveParticles(state, frame);
    state.overTimer += frame;
    if (!intent.restart || (!intent.restartButton && state.overTimer < 0.45)) return;
    // Only a successful retry can change a Daily's date. An ignored tap must
    // leave the post-game recap on the day that earned the result.
    if (state.run.daily && isDateKey(intent.restartDateKey)) state.run.dateKey = intent.restartDateKey;
    if (state.run.practice) startBossPractice(state, state.wave);
    else restart(state);
  }

  if (state.mode === 'ready') {
    driftStars(state, frame);
    state.time += frame;
    if (!intent.start) return;
    state.mode = 'playing';
    state.time = 0;
    state.sectorBanner = SECTOR_BANNER;
    state.spawnCooldown = 0.55;
    state.ammoCooldown = AMMO_FIRST_DELAY;
    state.powerCooldown = 8;
    if (state.runKind === 'endless') startEndlessRun(state);
    applyDevStartScore(state);
  }

  state.time += frame;
  if (state.mode === 'playing' && state.runKind !== 'campaign') {
    if (state.score >= WEAPONS_UPGRADE_SCORE && !state.weaponsUpgrade) {
      state.weaponsUpgrade = true;
      state.upgradeFlash = 1.5;
    }
    if (state.score >= SIDE_STREAM_SCORE && !state.sideStreams) {
      state.weaponsUpgrade = true;
      state.sideStreams = true;
      state.sideCooldown = 0;
      state.sideLeft = true;
      state.upgradeFlash = 1.5;
      noteAmmoDouble(state);
    }
  }
  if (offerOpen(state)) {
    // The upgrade cards are up. Nothing moves until one is picked.
    state.firing = false;
    decayJuice(state, frame);
    driftStars(state, frame);
    moveParticles(state, frame);
    return;
  }
  if (state.upgradeFlash > 0) {
    state.upgradeFlash = Math.max(0, state.upgradeFlash - frame);
    decayJuice(state, frame);
    driftStars(state, frame);
    return;
  }
  decayJuice(state, frame);
  moveShip(state, intent, frame);
  campaignField(state, frame);
  updateAim(state, intent);
  tickPowers(state, frame);
  activatePower(state, intent);
  tickBomb(state, frame);
  tickBlast(state, frame);
  fire(state, intent, frame);
  spawnEnemies(state, frame);
  spawnPickups(state, frame);
  moveBullets(state, frame);
  moveEnemies(state, frame);
  moveEnemyBullets(state, frame);
  tickHeavyGuns(state, frame);
  tickWingmen(state, frame);
  tickMissiles(state, frame);
  tickBoss(state, frame);
  tickBossFx(state, frame);
  movePickups(state, frame);
  moveParticles(state, frame);
  collide(state, frame);
  driftStars(state, frame);
}

/** The Retry button and Continue must rebuild the same encounter, with no shots,
 * bombs, active pickups or tripwires left from the previous attempt. */
export function restartFromCheckpoint(state: GameState, saved: CampaignCheckpoint): void {
  state.runKind = 'campaign';
  state.run = freshRun();
  restart(state, saved);
}

function restart(state: GameState, saved?: CampaignCheckpoint): void {
  const campaign = state.runKind === 'campaign';
  const sector = state.campaignSector;
  state.mode = 'playing';
  state.time = 0;
  state.ceasefire = false;
  state.score = 0;
  state.lives = START_LIVES;
  state.ammo = START_AMMO;
  state.inventory = [];
  state.rapidTimer = 0;
  state.laserTimer = 0;
  state.laserAngle = -Math.PI / 2;
  state.shieldHits = 0;
  state.wingmanTimer = 0;
  state.wingmanCooldown = 0;
  state.warpTimer = 0;
  state.missileLeft = 0;
  state.missileCooldown = 0;
  state.missiles = [];
  state.runKind = campaign ? 'campaign' : 'endless';
  state.campaignSector = campaign ? sector : 0;
  state.campaignCleared = false;
  state.sector = campaign ? sector : 0;
  state.introText = campaign ? CAMPAIGN_SECTORS[sector]?.intro ?? '' : '';
  state.introTimer = campaign ? 2.6 : 0;
  state.bossScore = nextBossScore(state.sector);
  state.sectorBanner = SECTOR_BANNER;
  state.wave = 1;
  state.waveSpawned = 0;
  state.waveBreak = 0;
  state.boss = null;
  state.enemyBullets = [];
  state.shipX = state.width / 2;
  state.shipY = state.height - 118;
  state.firing = false;
  state.invuln = 0;
  state.hitFlash = 0;
  state.shake = 0;
  state.muzzle = 0;
  state.fireCooldown = 0;
  state.weaponsUpgrade = false;
  state.ammoDoubled = false;
  state.sideStreams = false;
  state.sideCooldown = 0;
  state.sideLeft = true;
  state.upgradeFlash = 0;
  applyDevStartScore(state);
  state.spawnCooldown = 0.55;
  state.ammoCooldown = AMMO_FIRST_DELAY;
  state.powerCooldown = 8;
  state.shotsFired = 0;
  state.dryClock = 0;
  state.waveClearCued = false;
  state.overTimer = 0;
  state.hitStop = 0;
  state.bossFx = null;
  state.spark = 0;
  state.hold = false;
  state.bullets = [];
  state.enemies = [];
  state.tripwires = [];
  state.tripwireTimer = 0.4;
  state.tripwireSide = 0;
  state.robotTimer = 2.2;
  state.pickups = [];
  state.bomb = null;
  state.blast = null;
  state.particles = [];
  if (saved) {
    clearCampaignRun(state);
    resumeCheckpoint(state, saved);
  } else if (campaign) resumeCampaign(state);
  else {
    clearCampaignRun(state);
    state.checkpoint = null;
    startEndlessRun(state);
  }
  clampShip(state);
}

function decayJuice(state: GameState, dt: number): void {
  state.invuln = Math.max(0, state.invuln - dt);
  state.hitFlash = Math.max(0, state.hitFlash - dt);
  state.flash = Math.max(0, state.flash - dt * 2.6);
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.muzzle = Math.max(0, state.muzzle - dt);
}

/** Rime Expanse's heavy steering: the share of the gap to the finger the ship closes in one 60th of a second. */
export const RIME_DRAG = 0.62;

/**
 * The share of the gap to the finger closed in `dt` seconds. The drag used to be applied once
 * per frame, so a 120 Hz phone caught the finger about twice as fast as a 60 Hz one. Counted
 * in time, every screen steers like the 60 Hz one the world was tuned on.
 */
export function dragShare(pace: number, dt: number): number {
  if (pace >= 1) return 1;
  return 1 - Math.pow(1 - pace, Math.max(0, dt) * 60);
}

function moveShip(state: GameState, intent: Intent, dt: number): void {
  const pace = state.runKind === 'campaign' && state.campaignSector === 4 && state.campaignStage !== 'breakout' && state.campaignStage !== 'finale' && state.campaignStage !== 'shatter' ? RIME_DRAG : 1;
  const pull = whirlpoolPull(state, dt);
  if (intent.moveActive) {
    const share = dragShare(pace, dt);
    state.shipX += (intent.targetX + state.pullX - state.shipX) * share;
    state.shipY += (intent.targetY + state.pullY - state.shipY) * share;
  } else {
    state.shipX += (intent.keyX * KEYBOARD_SPEED + intent.stickX * STICK_SPEED) * dt * pace + pull.x;
    state.shipY += (intent.keyY * KEYBOARD_SPEED + intent.stickY * STICK_SPEED) * dt * pace + pull.y;
  }
  clampShip(state);
}

function updateAim(state: GameState, intent: Intent): void {
  if (state.laserTimer <= 0) return;
  if (intent.laserAimActive) {
    const angle = laserAngleFromStick(intent.laserAimX, intent.laserAimY);
    if (angle != null) state.laserAngle = angle;
    return;
  }
  if (intent.hoverActive) {
    state.laserAngle = clampLaserAngle(Math.atan2(intent.hoverY - state.shipY, intent.hoverX - state.shipX));
  }
}

function tickPowers(state: GameState, dt: number): void {
  state.rapidTimer = Math.max(0, state.rapidTimer - dt);
  state.laserTimer = Math.max(0, state.laserTimer - dt);
  state.wingmanTimer = Math.max(0, state.wingmanTimer - dt);
  state.warpTimer = Math.max(0, state.warpTimer - dt);
  state.sectorBanner = Math.max(0, state.sectorBanner - dt);
  if (state.shieldHits < 0) state.shieldHits = 0;
}

/** Powers that still take the single active slot. Shield and warp are not in this list. */
function exclusivePowerActive(state: GameState): boolean {
  return (
    state.rapidTimer > 0 ||
    state.laserTimer > 0 ||
    state.wingmanTimer > 0 ||
    state.missileLeft > 0 ||
    state.missiles.some((missile) => !missile.earned) ||
    state.bomb != null ||
    state.blast != null
  );
}

function activatePower(state: GameState, intent: Intent): void {
  if (intent.activateSlot == null) return;
  const kind = state.inventory[intent.activateSlot];
  if (!kind) return;
  // A power-up shield adds one hit on top of the earned Rosefall shield (two at most), and never replaces it.
  const shieldCap = state.runKind === 'campaign' && state.modShield ? 2 : 1;
  if (kind === 'shield' && state.shieldHits >= shieldCap) return;
  const stacks = kind === 'shield' || kind === 'warp';
  if (!stacks && exclusivePowerActive(state)) return;
  state.inventory.splice(intent.activateSlot, 1);
  const endless = state.runKind === 'endless';
  const longer = endless ? powerDurationBonus(state.run.upgrades) : 1;
  if (kind === 'rapid') {
    state.rapidTimer = RAPID_DURATION * longer;
    return;
  }
  if (kind === 'laser') {
    state.laserTimer = LASER_DURATION * longer;
    state.laserAngle = -Math.PI / 2;
    return;
  }
  if (kind === 'shield') {
    state.shieldHits = Math.min(shieldCap, state.shieldHits + 1);
    return;
  }
  if (kind === 'wingman') {
    state.wingmanTimer = WINGMAN_DURATION * longer;
    state.wingmanCooldown = 0;
    return;
  }
  if (kind === 'warp') {
    state.warpTimer = WARP_DURATION * longer;
    return;
  }
  if (kind === 'missiles') {
    state.missileLeft = MISSILE_COUNT + (endless ? extraMissiles(state.run.upgrades) : 0);
    state.missileCooldown = 0;
    return;
  }
  state.bomb = {
    x: state.shipX,
    y: state.shipY - 28,
    vy: -BOMB_SPEED,
    age: 0,
    pulse: 1,
    ticks: 0,
  };
  state.cues.bombLaunch += 1;
}

/** The fuse ticks three times, evenly, before the bomb goes off. */
export const BOMB_TICKS = 3;

function tickBomb(state: GameState, dt: number): void {
  const bomb = state.bomb;
  if (!bomb) return;
  bomb.age += dt;
  bomb.y += bomb.vy * dt;
  bomb.pulse = Math.max(0, bomb.pulse - dt * 2.6);
  // Ticks at a quarter, half and three quarters of the fuse. Each one pulses the bomb.
  const due = Math.min(BOMB_TICKS, Math.floor((bomb.age / BOMB_FUSE) * (BOMB_TICKS + 1)));
  if (bomb.age < BOMB_FUSE && due > bomb.ticks) {
    bomb.ticks = due;
    bomb.pulse = 1;
    state.cues.bombTick += 1;
  }
  if (bomb.age >= BOMB_FUSE) {
    detonate(state, bomb);
  }
}

function detonate(state: GameState, bomb: Bomb): void {
  state.bomb = null;
  state.cues.bombBurst += 1;
  state.blast = {
    x: bomb.x,
    y: bomb.y,
    age: 0,
    maxRadius: halfScreenRadius(state.width, state.height),
    hit: [],
  };
  state.shake = 1;
  state.hitFlash = 0.28;
  burst(state, bomb.x, bomb.y, '#FFF4D2', 10);
  burst(state, bomb.x, bomb.y, '#FF7A1A', 12);
  for (let i = 0; i < 10; i += 1) {
    const angle = state.rng.next() * Math.PI * 2;
    const speed = 40 + state.rng.next() * 160;
    pushParticle(state, {
      x: bomb.x,
      y: bomb.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life: 0.45 + state.rng.next() * 0.45,
      maxLife: 0.9,
      r: 1.4 + state.rng.next() * 2.2,
      color: state.rng.next() > 0.45 ? '#FFE08A' : '#FF5A1A',
    });
  }
}

function tickBlast(state: GameState, dt: number): void {
  const blast = state.blast;
  if (!blast) return;
  blast.age += dt;
  if (blast.age > 1.65) state.blast = null;
}

/** Seconds between empty-trigger clicks while fire is held on no ammo (about four a second). */
export const DRY_FIRE_GAP = 0.25;

/** Fire held on an empty magazine clicks at once, then every DRY_FIRE_GAP. */
function dryFire(state: GameState, held: boolean, dt: number): void {
  if (!held || state.mode !== 'playing') {
    state.dryClock = 0;
    return;
  }
  state.dryClock -= dt;
  if (state.dryClock > 0) return;
  state.cues.dryFire += 1;
  state.dryClock = DRY_FIRE_GAP;
}

function fire(state: GameState, intent: Intent, dt: number): void {
  const rapid = state.rapidTimer > 0;
  const laserOn = state.laserTimer > 0;
  const wasFiring = state.firing;
  state.firing = intent.firing && !laserOn && (rapid || state.ammo > 0);
  // A new press shoots on that frame. A one-frame tap must not be swallowed
  // by cooldown left over from the previous burst.
  if (state.firing && !wasFiring) state.fireCooldown = Math.min(0, state.fireCooldown);
  if (laserOn) {
    state.spark += dt;
    if (state.spark >= 0.04) {
      state.spark = 0;
      const nose = beamNose(state);
      const along = 30 + state.rng.next() * 180;
      pushParticle(state, {
        x: nose.x + Math.cos(state.laserAngle) * along,
        y: nose.y + Math.sin(state.laserAngle) * along,
        vx: (state.rng.next() - 0.5) * 40,
        vy: (state.rng.next() - 0.5) * 40,
        life: 0.18,
        maxLife: 0.18,
        r: 2 + state.rng.next() * 2.4,
        color: state.rng.next() > 0.5 ? '#FFB020' : '#FF4A2A',
      });
    }
    return;
  }

  state.fireCooldown -= dt;
  if (state.sideStreams) state.sideCooldown -= dt;
  if (!intent.firing || (!rapid && state.ammo <= 0)) {
    if (state.fireCooldown < 0) state.fireCooldown = 0;
    if (state.sideCooldown < 0) state.sideCooldown = 0;
    dryFire(state, intent.firing, dt);
    return;
  }
  state.dryClock = 0;

  const doubled = state.weaponsUpgrade || (state.runKind === 'campaign' && state.modFire);
  const freeAmmo = state.runKind === 'endless' && state.run.rules.ammo === 'free';
  const boost = fireBoost(state);
  const interval = (doubled ? FIRE_INTERVAL / 2 : FIRE_INTERVAL) / (rapid ? RAPID_RATE : 1) / boost;
  const cap = maxBullets(state);
  const endless = state.runKind === 'endless';
  const pairs = endless ? widePairs(state.run.upgrades) : 0;
  const pierce = endless ? pierceCount(state.run.upgrades) : 0;
  let guard = 0;
  while (state.fireCooldown <= 0 && state.bullets.length < cap && (rapid || state.ammo > 0) && guard < 6) {
    const spread = rapid ? (state.rng.next() - 0.5) * RAPID_CONE : 0;
    const angle = -Math.PI / 2 + spread;
    spawnBullet(state, state.shipX + Math.cos(angle) * 8, state.shipY - 24 + Math.sin(angle) * 8, angle, pierce);
    if (pairs > 0 && !rapid) {
      // Wide Shot: an angled pair on every other shot. It costs no ammo.
      state.run.wideTick = !state.run.wideTick;
      if (state.run.wideTick) {
        for (let p = 1; p <= pairs; p += 1) {
          for (const side of [-1, 1]) {
            const tilt = -Math.PI / 2 + side * WIDE_ANGLE * p;
            spawnBullet(state, state.shipX + side * 6, state.shipY - 20, tilt, 0, true);
          }
        }
      }
    }
    if (!rapid && !freeAmmo) state.ammo -= 1;
    state.fireCooldown += interval;
    guard += 1;
  }

  if (!state.sideStreams) return;
  const sideInterval = FIRE_INTERVAL / (rapid ? RAPID_RATE : 1) / boost;
  guard = 0;
  while (state.sideCooldown < 0 && state.bullets.length < cap && (rapid || state.ammo > 0) && guard < 6) {
    const side = state.sideLeft ? -1 : 1;
    state.sideLeft = !state.sideLeft;
    spawnBullet(state, state.shipX + side * SIDE_OFFSET, state.shipY - 24, -Math.PI / 2);
    if (!rapid && !freeAmmo) state.ammo -= 1;
    state.sideCooldown += sideInterval;
    guard += 1;
  }
}

/** Wide Shot pair angle, per level, off straight up. */
export const WIDE_ANGLE = 0.13;

/** Endless upgrades and the Ember perk speed the guns up. Campaign stays as tuned. */
export function fireBoost(state: GameState): number {
  if (state.runKind !== 'endless') return 1;
  return fireRateBonus(state.run.upgrades) * perkFireBonus(perkShipId(state)) * state.run.rules.fire;
}

/** Wide Shot adds bullets, so it gets more room under the on-screen cap. */
export function maxBullets(state: GameState): number {
  return MAX_BULLETS + (state.runKind === 'endless' ? widePairs(state.run.upgrades) * 30 : 0);
}

function spawnBullet(state: GameState, x: number, y: number, angle: number, pierce = 0, extra = false): void {
  state.bullets.push({
    id: state.nextId++,
    x,
    y,
    vx: Math.cos(angle) * BULLET_SPEED,
    vy: Math.sin(angle) * BULLET_SPEED,
    r: extra ? BULLET_RADIUS - 1 : BULLET_RADIUS,
    ...(pierce > 0 ? { pierce } : {}),
  });
  if (!extra) state.shotsFired += 1;
  state.muzzle = 0.07;
}

function applyDevStartScore(state: GameState): void {
  if (state.runKind === 'endless' && state.devStartScore > 0) state.score = state.devStartScore;
}

/** Rematch with a fresh loadout, the pilot’s current ship and the actual wave’s boss. */
export function startBossPractice(state: GameState, wave: number): boolean {
  if (!isBossWave(wave)) return false;
  prepareEndless(state, { daily: false });
  restart(state);
  state.run.practice = true;
  state.score = 0;
  state.wave = wave;
  syncWorld(state);
  spawnEndlessBoss(state);
  return true;
}

export function quitToMenu(state: GameState): void {
  prepareEndless(state, { daily: false });
  restart(state);
  state.mode = 'ready';
  state.sectorBanner = 0;
  state.time = 0;
}

function spawnEnemies(state: GameState, dt: number): void {
  if (state.runKind === 'campaign') {
    tickCampaign(state, dt);
    return;
  }
  tickEndless(state, dt);
}

function spawnPickups(state: GameState, dt: number): void {
  const ramp = clamp(state.time / 80, 0, 1);
  // Endless drops roll from their own seeded stream, so the daily drop order is the same for everyone.
  const endless = state.runKind === 'endless';
  const rng = endless ? state.run.dropRng : state.rng;
  const rules = endless ? state.run.rules : null;
  state.ammoCooldown -= dt;
  if (state.ammoCooldown <= 0) {
    state.ammoCooldown = lerp(AMMO_INTERVAL_SLOW, AMMO_INTERVAL_FAST, ramp);
    // A free-ammo day sends no boxes: there is nothing for them to refill.
    if (rules?.ammo !== 'free') spawnPickup(state, 'ammo', rollAmmoAmount(rng), rng);
  }
  state.powerCooldown -= dt;
  if (state.powerCooldown <= 0) {
    state.powerCooldown = lerp(15, 11, ramp) / (endless ? dropRateBonus(state.run.upgrades) * state.run.rules.dropRate : 1);
    const roll = rng.next();
    const kind = themedDrop(rules, rollPower(roll));
    spawnPickup(state, kind, 0, rng);
  }
}

function spawnPickup(state: GameState, kind: PickupKind, amount: number, rng: Rng = state.rng): void {
  const r = 22;
  const pad = r + 16;
  const x = pad + rng.next() * Math.max(8, state.width - pad * 2);
  const boxScale = kind === 'ammo' && state.runKind === 'endless' ? ammoBoxScale(state.run.rules) : 1;
  const dropped = (kind === 'ammo' && state.ammoDoubled ? amount * 2 : amount) * boxScale;
  state.pickups.push({
    id: state.nextId++,
    kind,
    amount: dropped,
    x,
    y: -r - 4,
    vy: 72,
    r,
    spin: rng.next() * Math.PI * 2,
  });
}

/**
 * Keeps one tutorial drop drifting toward the ship. An ammo box enters from above
 * the screen. A power-up is placed on screen, above the ship. A drop that falls
 * past the ship is replaced. Normal spawn timers are left alone.
 */
export function ensureTutorialDrop(state: GameState, kind: 'ammo' | 'power', previousId: number | null): number {
  const wanted: PickupKind = kind === 'ammo' ? 'ammo' : 'rapid';
  const previous = previousId == null ? undefined : state.pickups.find((pickup) => pickup.id === previousId);
  if (previous && previous.kind === wanted && previous.y < state.shipY - 28) return previous.id;
  spawnPickup(state, wanted, kind === 'ammo' ? 100 : 0);
  const drop = state.pickups[state.pickups.length - 1];
  const pad = drop.r + 16;
  drop.x = clamp(state.shipX, pad, Math.max(pad, state.width - pad));
  if (kind === 'power') {
    const ceiling = drop.r + 24;
    let y = state.shipY - 170;
    if (state.shipY - y < 110) y = state.shipY - 110;
    if (y < ceiling) y = ceiling;
    if (y > state.height - drop.r - 24) y = Math.max(ceiling, state.height * 0.35);
    drop.y = y;
  }
  return drop.id;
}

function moveBullets(state: GameState, dt: number): void {
  for (const bullet of state.bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
  }
  state.bullets = state.bullets.filter(
    (bullet) => bullet.y > -40 && bullet.y < state.height + 40 && bullet.x > -40 && bullet.x < state.width + 40,
  );
}

function moveEnemies(state: GameState, dt: number): void {
  const pace = warpPace(state);
  for (const enemy of state.enemies) {
    if (enemy.shape === 'robot') {
      // A robot goes where its speed sends it. Breakout's corridor robots cross the screen (vx only)
      // and the hangar door's drones hold their row (no speed). Umbral Deep's walkers are sent in
      // above the top edge like any grunt, so they march down (vy). They used to sit up there unseen.
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt * pace;
      continue;
    }
    if (enemy.shape === 'turret') {
      // Bolted to the wall. The sliding hangar door crushes it when it reaches it.
      const door = state.breakoutBoss && state.boss ? state.boss.y + 78 : -1;
      if (door >= enemy.y - enemy.r) enemy.hp = 0;
      continue;
    }
    if (enemy.shape === 'lance') {
      enemy.phase -= dt;
      if (enemy.phase <= 0) {
        const dashing = enemy.vy > 180;
        enemy.vy = dashing ? 42 : 300;
        enemy.phase = dashing ? 1.4 : 0.32;
      }
      enemy.y += enemy.vy * dt * pace;
      continue;
    }
    enemy.y += enemy.vy * dt * pace;
    enemy.rot += enemy.rotSpeed * dt;
    if (enemy.shape === 'cruiser' || enemy.shape === 'rock' || enemy.shape === 'battleship' || enemy.shape === 'carrier') {
      enemy.x += enemy.vx * dt;
      if (enemy.x < enemy.r) {
        enemy.x = enemy.r;
        enemy.vx = Math.abs(enemy.vx);
      } else if (enemy.x > state.width - enemy.r) {
        enemy.x = state.width - enemy.r;
        enemy.vx = -Math.abs(enemy.vx);
      }
    } else {
      const weave = enemy.aimUntil == null ? 1 : clamp((state.time - enemy.aimUntil) / 0.8, 0, 1);
      const sway = Math.sin(state.time * enemy.wobbleFreq + enemy.phase) * enemy.wobbleAmp * weave;
      enemy.x = clamp(enemy.baseX + sway, enemy.r, Math.max(enemy.r, state.width - enemy.r));
    }
  }
  state.enemies = state.enemies.filter((enemy) => {
    if (enemy.shape === 'robot' && (enemy.x < -48 || enemy.x > state.width + 48)) return false;
    if (enemy.shape === 'turret' && enemy.hp <= 0) return false;
    return enemy.y < state.height + enemy.r + 36;
  });
}

/** Pull speed for the Ammo Magnet and the Violet Tractor Field, in px/s. */
export const PICKUP_PULL = 320;

function movePickups(state: GameState, dt: number): void {
  const endless = state.runKind === 'endless' && state.mode === 'playing';
  const tractor = endless ? perkTractorReach(perkShipId(state)) : 0;
  const ammoReach = endless ? Math.max(magnetReach(state.run.upgrades), tractor) : 0;
  const full = state.inventory.length >= inventoryCap(state);
  for (const pickup of state.pickups) {
    pickup.spin += dt;
    const reach = pickup.kind === 'ammo' ? ammoReach : full ? 0 : tractor;
    if (reach > 0) {
      const dx = state.shipX - pickup.x;
      const dy = state.shipY - pickup.y;
      const dist = Math.hypot(dx, dy);
      if (dist < reach && dist > 1) {
        const move = Math.min(dist, PICKUP_PULL * dt);
        pickup.x += (dx / dist) * move;
        pickup.y += (dy / dist) * move;
        continue;
      }
    }
    pickup.y += pickup.vy * dt;
  }
  state.pickups = state.pickups.filter((pickup) => pickup.y < state.height + pickup.r + 20);
}

function moveParticles(state: GameState, dt: number): void {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

export { beamNose };

function clampShip(state: GameState): void {
  const minX = Math.min(SHIP_MARGIN, state.width / 2);
  const maxX = Math.max(minX, state.width - SHIP_MARGIN);
  const minY = Math.min(SHIP_MARGIN, state.height / 2);
  const maxY = Math.max(minY, state.height - SHIP_MARGIN);
  state.shipX = clamp(state.shipX, minX, maxX);
  state.shipY = clamp(state.shipY, minY, maxY);
}


export function inventorySlots(
  _width: number,
  height: number,
  bottomInset: number,
  count: number,
): Array<{ x: number; y: number; w: number; h: number }> {
  const size = 56;
  const gap = 8;
  const y = height - bottomInset - 18 - size;
  return Array.from({ length: count }, (_, index) => ({
    x: 14 + index * (size + gap),
    y,
    w: size,
    h: size,
  }));
}
