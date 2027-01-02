import { BATTLESHIP_HP, BULLET_SPEED, CARRIER_HP, MAX_BULLETS, SECTOR_BANNER, WINGMAN_INTERVAL } from './constants';
import { burst, explode, pushParticle } from './particles';
import { warpPace } from './pace';
import { onCampaignBossDown } from './campaign';
import { scaledFireWait, scaledHp, scaledSpeed, threatScales } from './threat';
import { bossBulletSpeed, bossHealth, nextBossScore } from './sectors';
import type { Boss, Enemy, GameState, PowerKind } from './types';
import { WAVE_BREAK, bossSectorForWave } from './waves';
import { onEndlessBossDown } from './endless';
import { stateTwistScale } from './twists';
import { settleBossShots, tickHangarDoor, tickSignatureBoss } from './bossAttacks';
import { BOSS_ART_SIZE, BOSS_DRAW_SIZE, bossArtKey, campaignBossId, prismArtKey } from './bossArt';

export function rollPower(roll: number): PowerKind {
  if (roll < 0.18) return 'rapid';
  if (roll < 0.33) return 'bomb';
  if (roll < 0.48) return 'laser';
  if (roll < 0.62) return 'shield';
  if (roll < 0.74) return 'wingman';
  if (roll < 0.88) return 'missiles';
  return 'warp';
}

export function spawnHeavy(state: GameState, speed: number): void {
  const carrier = state.rng.next() < 0.5;
  const hp = scaledHp(carrier ? CARRIER_HP : BATTLESHIP_HP, state);
  const radius = carrier ? 40 : 46;
  const pad = radius + 12;
  const x = pad + state.rng.next() * Math.max(8, state.width - pad * 2);
  state.enemies.push({
    id: state.nextId++,
    kind: 'alien',
    shape: carrier ? 'carrier' : 'battleship',
    x,
    y: -radius - 10,
    baseX: x,
    vx: (state.rng.next() - 0.5) * 22,
    vy: scaledSpeed(speed * (carrier ? 0.42 : 0.34), state),
    r: radius,
    rot: 0,
    rotSpeed: 0,
    phase: state.rng.next() * Math.PI * 2,
    wobbleAmp: 0,
    wobbleFreq: 1,
    tint: state.rng.next(),
    score: hp * 10,
    hp,
    maxHp: hp,
    gun: 1.6,
  });
}

function launchScout(state: GameState, mother: Enemy): void {
  state.enemies.push({
    id: state.nextId++,
    kind: 'alien',
    shape: 'dart',
    x: mother.x + (state.rng.next() - 0.5) * 30,
    y: mother.y + mother.r * 0.4,
    baseX: mother.x,
    vx: 0,
    vy: scaledSpeed(Math.max(140, mother.vy * 2.1), state),
    r: 13,
    rot: 0,
    rotSpeed: 0.4,
    phase: state.rng.next() * Math.PI * 2,
    wobbleAmp: 18,
    wobbleFreq: 1.6,
    tint: mother.tint,
    score: 50,
    hp: scaledHp(5, state),
    maxHp: scaledHp(5, state),
    gun: 1.4,
  });
}

function fireEnemyBullet(state: GameState, x: number, y: number, vx: number, vy: number, color?: string): void {
  if (state.enemyBullets.length > 48) return;
  state.enemyBullets.push({ id: state.nextId++, x, y, vx, vy, r: 5, ...(color ? { color } : {}) });
}

/**
 * Campaign shot colours by sector. Rosefall is pink, purple and a little white. Tidehollow is teal and
 * cyan, Hollow Drift is teal crystal, Rime is white and pale blue, and Umbral is red.
 */
function shotTint(state: GameState): string | undefined {
  if (state.campaignStage === 'breakout' || state.campaignStage === 'shatter' || state.campaignStage === 'finale') return undefined;
  const roll = state.rng.next();
  if (state.campaignSector === 1) {
    if (roll < 0.42) return '#FF4FA3';
    if (roll < 0.78) return '#C43BFF';
    return '#FFF7FC';
  }
  if (state.campaignSector === 2) {
    if (roll < 0.5) return '#3FF0FF';
    if (roll < 0.85) return '#1EE0C8';
    return '#9FFBFF';
  }
  if (state.campaignSector === 3) {
    if (roll < 0.6) return '#3FE0C8';
    return '#7FFFE0';
  }
  if (state.campaignSector === 4) {
    if (roll < 0.5) return '#FFFFFF';
    if (roll < 0.85) return '#BFE9FF';
    return '#8CCBFF';
  }
  if (state.campaignSector === 5) {
    if (roll < 0.7) return '#E10600';
    if (roll < 0.9) return '#FF3030';
    return '#FF6B6B';
  }
  return undefined;
}

/**
 * Seconds between a Rosefall dart's shots, before threat scaling. It was 1.15, the same as
 * Umbral Deep, which made the second world the hardest stretch of the campaign: the pilot
 * meets it with one upgrade and no shield. Still quicker than the ordinary 2.4.
 */
export const ROSE_DART_GUN = 2;
/** Umbral Deep darts keep the quick gun: by then the pilot carries every upgrade. */
export const UMBRAL_DART_GUN = 1.15;

/** Seconds between a dart's shots, before threat scaling. */
export function dartGunWait(sector: number): number {
  if (sector === 1) return ROSE_DART_GUN;
  if (sector === 5) return UMBRAL_DART_GUN;
  // Tidehollow needlefins and Rime needles sit between the quick darts and the plain ones.
  if (sector === 2) return 1.6;
  if (sector === 4) return 2;
  return 2.4;
}

/** Tidehollow and Rime lances shoot as they dive, a little faster than the rest. */
function seaOrIceLance(state: GameState): boolean {
  return state.campaignSector === 2 || state.campaignSector === 4;
}

/** Tidehollow urchin pods and Hollow Drift vein chunks spit from their underside. */
export function rockSpits(state: Pick<GameState, 'runKind' | 'campaignStage' | 'campaignSector'>): boolean {
  return state.campaignStage === 'waves' && (state.campaignSector === 2 || state.campaignSector === 3);
}

/** Shots per turret burst, the gap inside a burst, and the rest between bursts. */
export const TURRET_BURST = 3;
const TURRET_GAP = 0.2;
const TURRET_REST = 3.6;
/** A turret glows this long before a burst. Drawn in draw.ts. */
export const TURRET_TELL = 0.6;

function fireTurret(state: GameState, enemy: Enemy): void {
  const left = enemy.burst ?? TURRET_BURST;
  const dx = state.shipX - enemy.x;
  const dy = state.shipY - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  fireEnemyBullet(state, enemy.x + (dx / dist) * enemy.r, enemy.y + (dy / dist) * enemy.r, (dx / dist) * 150, (dy / dist) * 150, '#FF3B30');
  enemy.rot = Math.atan2(dy, dx);
  if (left > 1) {
    enemy.burst = left - 1;
    enemy.gun = TURRET_GAP;
    return;
  }
  enemy.burst = TURRET_BURST;
  enemy.gun = scaledFireWait(TURRET_REST, state);
}

function fireSpread(state: GameState, x: number, y: number, count: number, width: number, speed: number): void {
  const start = -width / 2;
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const angle = Math.PI / 2 + start + t * width;
    fireEnemyBullet(state, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed);
  }
}

export function tickHeavyGuns(state: GameState, dt: number): void {
  if (state.commsText && state.commsHold) return;
  // A first-run pilot who has not moved and fired yet: every ship's gun waits where it is.
  // Bosses are not held (tickBoss): by the time one arrives the opening is long over.
  if (state.ceasefire) return;
  const pace = warpPace(state);
  for (const enemy of state.enemies) {
    if (enemy.shape === 'robot' && enemy.phase > 0) enemy.phase = Math.max(0, enemy.phase - dt);
    if (enemy.gun >= 900 || enemy.y < -enemy.r) continue;
    enemy.gun -= dt * pace;
    if (enemy.gun > 0) continue;
    const tint = shotTint(state);
    if (enemy.shape === 'carrier') {
      enemy.gun = scaledFireWait(2.4, state);
      launchScout(state, enemy);
      if (tint) fireEnemyBullet(state, enemy.x, enemy.y + enemy.r, 0, 180, tint);
    } else if (enemy.shape === 'battleship') {
      enemy.gun = scaledFireWait(2.6, state);
      fireSpread(state, enemy.x, enemy.y + enemy.r * 0.6, 3, 0.55, 150);
    } else if (enemy.shape === 'saucer') {
      enemy.gun = scaledFireWait(3.4, state);
      fireEnemyBullet(state, enemy.x, enemy.y + enemy.r, 0, 165, tint);
    } else if (enemy.shape === 'cruiser') {
      enemy.gun = scaledFireWait(2.8, state);
      fireEnemyBullet(state, enemy.x, enemy.y + enemy.r, (state.rng.next() - 0.5) * 40, 145, tint);
    } else if (enemy.shape === 'weaver') {
      enemy.gun = scaledFireWait(1.7, state);
      const dx = state.shipX - enemy.x;
      const dy = state.shipY - enemy.y;
      const dist = Math.hypot(dx, dy) || 1;
      fireEnemyBullet(state, enemy.x, enemy.y + enemy.r * 0.4, (dx / dist) * 150, (dy / dist) * 150, tint);
    } else if (enemy.shape === 'mine') {
      enemy.gun = 999;
      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2;
        fireEnemyBullet(state, enemy.x, enemy.y, Math.cos(angle) * 72, Math.sin(angle) * 72, tint);
      }
    } else if (enemy.shape === 'robot') {
      if (state.campaignStage === 'breakout') {
        enemy.gun = scaledFireWait(2.1, state);
        const dx = state.shipX - enemy.x;
        const dy = state.shipY - enemy.y;
        const dist = Math.hypot(dx, dy) || 1;
        fireEnemyBullet(state, enemy.x, enemy.y + enemy.r * 0.4, (dx / dist) * 120, (dy / dist) * 120, tint);
      } else {
        enemy.gun = scaledFireWait(1.45, state);
        enemy.phase = 0.28;
        fireEnemyBullet(state, enemy.x, enemy.y + enemy.r, 0, 520, tint);
      }
    } else if (enemy.shape === 'dart') {
      // Rosefall and Umbral darts are the quick ones; the rest fire at a gentler pace.
      // Tidehollow needlefins fire quick cyan needles, and Rime needles fire thin white ones.
      const sea = state.campaignSector === 2;
      const ice = state.campaignSector === 4;
      enemy.gun = scaledFireWait(dartGunWait(state.campaignSector), state);
      fireEnemyBullet(state, enemy.x, enemy.y + enemy.r, 0, sea ? 200 : ice ? 185 : 170, tint);
    } else if (enemy.shape === 'lance') {
      enemy.gun = scaledFireWait(seaOrIceLance(state) ? 2 : 2.2, state);
      fireEnemyBullet(state, enemy.x, enemy.y + enemy.r, 0, seaOrIceLance(state) ? 250 : 190, tint);
    } else if (enemy.shape === 'turret') {
      fireTurret(state, enemy);
    } else if (enemy.shape === 'rock' && rockSpits(state)) {
      // Urchin pods spit an aimed spine. Vein chunks drop a crystal shard with a little drift.
      enemy.gun = scaledFireWait(3, state);
      if (state.campaignSector === 2) {
        const dx = state.shipX - enemy.x;
        const dy = state.shipY - enemy.y;
        const dist = Math.hypot(dx, dy) || 1;
        fireEnemyBullet(state, enemy.x, enemy.y + enemy.r * 0.8, (dx / dist) * 125, (dy / dist) * 125, tint);
      } else {
        fireEnemyBullet(state, enemy.x, enemy.y + enemy.r * 0.8, (state.rng.next() - 0.5) * 50, 150, tint);
      }
    } else {
      // Other rocks are asteroids, not ships: they never shoot.
      enemy.gun = 999;
    }
  }
}

export function moveEnemyBullets(state: GameState, dt: number): void {
  // Quickened Fire (an endless loop twist) speeds every enemy shot up.
  const pace = warpPace(state) * stateTwistScale(state).bullet;
  for (const bullet of state.enemyBullets) {
    if (bullet.homing != null && bullet.homing > 0) {
      // Tide torpedoes: steer toward the ship, capped turn rate, then fly straight.
      bullet.homing -= dt * pace;
      const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
      const want = Math.atan2(state.shipY - bullet.y, state.shipX - bullet.x);
      const now = Math.atan2(bullet.vy, bullet.vx);
      let turn = want - now;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      const step = Math.max(-2.4 * dt * pace, Math.min(2.4 * dt * pace, turn));
      const angle = now + step;
      bullet.vx = Math.cos(angle) * speed;
      bullet.vy = Math.sin(angle) * speed;
    }
    bullet.x += bullet.vx * dt * pace;
    bullet.y += bullet.vy * dt * pace;
  }
  settleBossShots(state, dt * pace);
  state.enemyBullets = state.enemyBullets.filter(
    (bullet) => bullet.y < state.height + 30 && bullet.y > -40 && bullet.x > -40 && bullet.x < state.width + 40,
  );
}

export function tickWingmen(state: GameState, dt: number): void {
  if (state.wingmanTimer <= 0) return;
  state.wingmanCooldown -= dt;
  if (state.wingmanCooldown > 0 || state.bullets.length > MAX_BULLETS - 2) return;
  state.wingmanCooldown = WINGMAN_INTERVAL;
  for (const side of [-1, 1]) {
    state.bullets.push({
      id: state.nextId++,
      x: state.shipX + side * 36,
      y: state.shipY - 6,
      vx: 0,
      vy: -BULLET_SPEED * 0.92,
      r: 4,
    });
  }
}

export function startBoss(state: GameState): void {
  if (state.mode !== 'playing' || state.boss) return;
  state.sector = bossSectorForWave(state.wave);
  state.bossScore = nextBossScore(state.sector);
  const hp = scaledHp(bossHealth(state.sector), state);
  state.waveSpawned = 1;
  state.enemies = [];
  state.boss = {
    hp,
    maxHp: hp,
    x: state.width / 2,
    y: 132,
    dir: 1,
    age: 0,
    pattern: 0,
    patternTime: 0,
    cooldown: 0.35,
    beam: 0,
    beamDir: 1,
    burned: false,
  };
}

export function tickBoss(state: GameState, dt: number): void {
  const boss = state.boss;
  if (!boss || state.mode !== 'playing') return;
  if (state.commsText && state.commsHold) return;
  if (state.breakoutBoss && state.campaignStage === 'boss') {
    tickHangarDoor(state, boss, dt);
    return;
  }
  if (state.runKind === 'campaign' && state.campaignStage === 'shatter') {
    tickGiant(state, boss, dt);
    return;
  }
  const pace = warpPace(state);
  const stepDt = dt * pace;
  boss.age += stepDt;
  boss.patternTime += stepDt;
  const scales = threatScales(state);
  const speed = scaledSpeed(36 + state.sector * 7, state);
  boss.x += boss.dir * speed * stepDt;
  if (boss.x < 70) {
    boss.x = 70;
    boss.dir = 1;
  } else if (boss.x > state.width - 70) {
    boss.x = state.width - 70;
    boss.dir = -1;
  }
  // In the campaign finale, tuneFinale owns the pattern: it runs Vera's
  // phases and her aurelith cycle (pattern 3 = channelling, she fires from
  // campaign code in that power's colour instead of the generic patterns).
  // The six painted sector bosses run their own signature patterns.
  if (tickSignatureBoss(state, boss, stepDt)) return;
  const finale = state.runKind === 'campaign' && state.campaignStage === 'finale';
  if (!finale && boss.patternTime > 3.6) {
    boss.pattern = (boss.pattern + 1) % 3;
    boss.patternTime = 0;
    boss.cooldown = 0.3;
    boss.beam = 0;
  }
  boss.cooldown -= stepDt;
  const bulletSpeed = bossBulletSpeed(state.sector) * scales.speed;
  if (boss.pattern === 0 && boss.cooldown <= 0) {
    boss.cooldown = scaledFireWait(0.62, state);
    fireSpread(state, boss.x, boss.y + 36, 5 + Math.min(state.sector, 3), 0.9, bulletSpeed);
  } else if (boss.pattern === 1) {
    boss.beam += stepDt * (0.9 + state.sector * 0.05);
  } else if (boss.pattern === 2 && boss.cooldown <= 0) {
    boss.cooldown = 1.35;
    const darts = state.enemies.filter((enemy) => enemy.shape === 'dart').length;
    if (darts < 4) {
      launchScout(state, {
        x: boss.x,
        y: boss.y + 24,
        r: 28,
        vy: 70,
        tint: 0.4,
      } as Enemy);
    }
  }
}

export function damageBoss(state: GameState, amount: number): void {
  const boss = state.boss;
  if (!boss) return;
  if (isCometBoss(state)) {
    crackCometBoss(state, boss);
    return;
  }
  boss.hp -= amount;
  if (boss.hp > 0) return;
  const x = boss.x;
  const y = boss.y;
  startBossFx(state, boss);
  state.boss = null;
  state.enemyBullets = [];
  if (state.runKind === 'campaign') {
    onCampaignBossDown(state);
    explode(state, x, y, '#F4FBFF');
    return;
  }
  onEndlessBossDown(state, x, y, rollPower(state.run.dropRng.next()));
}

export function isCometBoss(state: GameState): boolean {
  return state.runKind === 'campaign' && state.campaignStage === 'shatter' && state.shatterPhase === 'giant' && state.boss != null;
}

/** The slab fills the top of the field and drifts down. Shooting cracks pieces off it. */
function tickGiant(state: GameState, boss: Boss, dt: number): void {
  boss.y += 16 * dt;
  boss.cooldown = Math.max(0, boss.cooldown - dt);
}

const COMET_CRACKS = 6;

function crackCometBoss(state: GameState, boss: Boss): void {
  if (boss.cooldown > 0) return;
  boss.cooldown = 0.16;
  spawnCometChunk(state, boss.y + 36, 2, (state.rng.next() - 0.5) * state.width * 0.7);
  boss.pattern += 1;
  burst(state, state.width * (0.2 + state.rng.next() * 0.6), boss.y, '#FFB15A', 6);
  if (boss.pattern < COMET_CRACKS) return;
  const y = boss.y + 20;
  state.boss = null;
  state.enemyBullets = [];
  for (const x of [state.width * 0.22, state.width * 0.5, state.width * 0.78]) {
    spawnCometChunk(state, y, 3, x - state.width / 2);
  }
}

function spawnCometChunk(state: GameState, y: number, tier: number, drift: number): void {
  const r = tier === 3 ? 34 : tier === 2 ? 18 : 10;
  const hp = tier === 1 ? 1 : 2;
  state.enemies.push({
    id: state.nextId++,
    kind: 'asteroid',
    shape: 'rock',
    x: state.width / 2 + drift,
    y,
    baseX: state.width / 2,
    vx: drift * 0.35 + (state.rng.next() - 0.5) * 40,
    vy: 70 + state.rng.next() * 50,
    r,
    rot: state.rng.next() * 6,
    rotSpeed: (state.rng.next() - 0.5) * 1.4,
    phase: tier,
    wobbleAmp: 0,
    wobbleFreq: 1,
    tint: 0.2 + tier * 0.15,
    score: 10 * tier,
    hp,
    maxHp: hp,
    gun: 999,
  });
}


/** Seconds of freeze-frame when a boss goes down. */
export const BOSS_HIT_STOP = 0.09;
/** When each chained blast goes off, in seconds after the kill. The last is the big one. */
export const BOSS_FX_BLASTS = [0, 0.1, 0.2, 0.32, 0.46, 0.62] as const;
/** The whole kill: chained blasts, then the shockwave. */
export const BOSS_FX_LENGTH = 1.3;

const FX_COLORS: Record<string, string> = {
  hangar: '#FFD36A',
  forgewarden: '#FF8A3D',
  bloom: '#FF4FA3',
  deepmaw: '#3FD0EE',
  rig: '#3FD9A0',
  rime: '#DDF4FF',
  bastion: '#FF3030',
  prism: '#C478FF',
  ember: '#FF8A3D',
  thornbow: '#FF4FA3',
  lure: '#3FD0EE',
  borehound: '#3FD9A0',
  chime: '#DDF4FF',
  spire: '#FF3030',
};

/** Capture the dying boss before it is removed: where it was, and the frame that burns out. */
function startBossFx(state: GameState, boss: Boss): void {
  const id = campaignBossId(state);
  let key = '';
  let w = 96;
  let h = 96;
  if (id && id !== 'hangar') {
    const [aw, ah] = BOSS_ART_SIZE[id];
    const size = BOSS_DRAW_SIZE[id];
    const scale = size / Math.max(aw, ah);
    key = id === 'prism' ? prismArtKey(state.finaleTaken, 'hurt') : bossArtKey(id, 'hurt');
    w = aw * scale;
    h = ah * scale;
  }
  const wide = id === 'hangar';
  state.bossFx = {
    x: wide ? state.width / 2 : boss.x,
    y: wide ? boss.y + 39 : boss.y,
    t: 0,
    key,
    w,
    h,
    color: (id && FX_COLORS[id]) || '#FFD36A',
    wide,
    booms: 0,
  };
  state.hitStop = BOSS_HIT_STOP;
  state.flash = Math.max(state.flash, 0.42);
  state.shake = 1;
}

/** Chained blasts across the body, then one big burst. Runs while lines are up, too. */
export function tickBossFx(state: GameState, dt: number): void {
  const fx = state.bossFx;
  if (!fx) return;
  fx.t += dt;
  while (fx.booms < BOSS_FX_BLASTS.length && fx.t >= BOSS_FX_BLASTS[fx.booms]) {
    const last = fx.booms === BOSS_FX_BLASTS.length - 1;
    fx.booms += 1;
    if (last) {
      explode(state, fx.x, fx.y, '#FFFFFF');
      burst(state, fx.x, fx.y, fx.color, 26);
      for (let i = 0; i < 18; i += 1) {
        const angle = (i / 18) * Math.PI * 2;
        const speed = 220 + state.rng.next() * 160;
        pushParticle(state, {
          x: fx.x,
          y: fx.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.5 + state.rng.next() * 0.3,
          maxLife: 0.8,
          r: 2.6 + state.rng.next() * 2,
          color: i % 2 ? fx.color : '#FFF6D8',
        });
      }
      state.shake = 1;
      state.flash = Math.max(state.flash, 0.22);
      continue;
    }
    const ox = fx.wide ? (state.rng.next() * 0.9 + 0.05) * state.width - fx.x : (state.rng.next() - 0.5) * fx.w * 0.7;
    const oy = fx.wide ? (state.rng.next() - 0.5) * 50 : (state.rng.next() - 0.5) * fx.h * 0.6;
    explode(state, fx.x + ox, fx.y + oy, fx.color);
    state.shake = Math.max(state.shake, 0.55);
  }
  if (fx.t >= BOSS_FX_LENGTH) state.bossFx = null;
}
