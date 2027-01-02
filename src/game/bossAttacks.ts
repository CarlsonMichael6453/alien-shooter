import { bossEnraged, campaignBossId, isMiniBossId, type BossId } from './bossArt';
import { scaledFireWait, threatScales } from './threat';
import type { Boss, EnemyBullet, GameState, ShotStyle } from './types';

/**
 * Signature attacks for the painted campaign bosses. Each boss cycles three
 * patterns. Every pattern opens with a short wind-up (the attack pose) where
 * nothing fires, so the player always gets a read before a volley.
 */

export const BOSS_PATTERN_SPAN = 3.8;
export const BOSS_TELL = 0.55;
const SHOT_CAP = 64;

export const BOSS_COLORS = {
  forgewarden: { fire: '#FF7A1A', ember: '#FFB347', slag: '#FF4A12', white: '#FFF1C8' },
  bloom: { pink: '#FF4FA3', purple: '#C43BFF', seed: '#FFF7FC', magenta: '#FF2BD6' },
  deepmaw: { torpedo: '#1EE0C8', tentacle: '#3FF0FF', ink: '#7A3FD0' },
  rig: { crystal: '#3FE0D0', spark: '#FFC24A', claw: '#C98A4A' },
  rime: { ring: '#F4FBFF', icicle: '#CFF4FF', shuriken: '#E7F7FF' },
  bastion: { bolt: '#E10600', shard: '#B0102A', missile: '#FF3030' },
  hangar: { spark: '#FF3B30', piston: '#C8D2DC' },
  ember: { fire: '#FF7A1A', ember: '#FFB347', white: '#FFF1C8' },
  thornbow: { pink: '#FF4FA3', purple: '#C43BFF', seed: '#FFF7FC' },
  lure: { shot: '#3FF0FF', ink: '#7A3FD0' },
  borehound: { spark: '#FFC24A', shard: '#3FE0D0' },
  chime: { ring: '#F4FBFF', icicle: '#CFF4FF' },
  spire: { bolt: '#E10600', beam: '#FF3030' },
} as const;

/** Mini-bosses cycle two patterns over a slightly shorter span than the sector bosses. */
export const MINI_PATTERN_SPAN = 3.2;
/** Seconds of the Watch Spire's pattern the eye beam stays lit before it shuts and the Spire pauses. */
export const SPIRE_BEAM_TIME = 2.35;

/** Whirlpool pull speed (px/s) and the furthest it drags the ship off the finger. */
export const WHIRL_PULL = 72;
export const WHIRL_MAX = 120;

function shoot(
  state: GameState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string,
  style: ShotStyle,
  extra: Partial<EnemyBullet> = {},
): void {
  if (state.enemyBullets.length >= SHOT_CAP) return;
  state.enemyBullets.push({ id: state.nextId++, x, y, vx, vy, r: 5, color, style, ...extra });
}

function aimAngle(state: GameState, x: number, y: number): number {
  return Math.atan2(state.shipY - y, state.shipX - x);
}

function fan(state: GameState, x: number, y: number, base: number, count: number, width: number, speed: number, color: (i: number) => string, style: ShotStyle, extra: Partial<EnemyBullet> = {}): void {
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const angle = base - width / 2 + t * width;
    shoot(state, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, color(i), style, extra);
  }
}

function ring(state: GameState, x: number, y: number, count: number, speed: number, offset: number, color: (i: number) => string, style: ShotStyle, extra: Partial<EnemyBullet> = {}): void {
  for (let i = 0; i < count; i += 1) {
    const angle = offset + (i / count) * Math.PI * 2;
    shoot(state, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, color(i), style, extra);
  }
}

/** Fire wait, scaled by the #70 threat curve and a little quicker once enraged. */
function wait(state: GameState, base: number, enraged: boolean): number {
  return scaledFireWait(base, state) * (enraged ? 0.82 : 1);
}

function nextPattern(boss: Boss, count: number): void {
  boss.pattern = (boss.pattern + 1) % count;
  boss.patternTime = 0;
  boss.cooldown = 0;
  boss.beam = 0;
  boss.tell = BOSS_TELL;
}

/**
 * Runs the painted sector boss. Returns false when the boss on the field is
 * not one of the six sector bosses (mini-bosses, endless, the finale).
 */
export function tickSignatureBoss(state: GameState, boss: Boss, dt: number): boolean {
  const id = campaignBossId(state);
  if (!id || id === 'prism' || id === 'hangar') return false;
  boss.pose = Math.max(0, (boss.pose ?? 0) - dt);
  if (boss.tell == null) boss.tell = BOSS_TELL;
  const mini = isMiniBossId(id);
  if (boss.patternTime > (mini ? MINI_PATTERN_SPAN : BOSS_PATTERN_SPAN)) nextPattern(boss, mini ? 2 : 3);
  if (boss.tell > 0) {
    boss.tell = Math.max(0, boss.tell - dt);
    return true;
  }
  const enraged = bossEnraged(state, id);
  const speed = threatScales(state).speed;
  boss.cooldown -= dt;
  SIGNATURE[id](state, boss, dt, enraged, speed);
  return true;
}

type Attack = (state: GameState, boss: Boss, dt: number, enraged: boolean, speed: number) => void;

const forgewarden: Attack = (state, boss, _dt, enraged, speed) => {
  if (boss.cooldown > 0) return;
  const c = BOSS_COLORS.forgewarden;
  const hot = enraged ? c.white : c.fire;
  const mouth = { x: boss.x, y: boss.y + 44 };
  boss.pose = 0.25;
  if (boss.pattern === 0) {
    // Forge-mouth fireballs: one heavy aimed ball and two embers beside it.
    boss.cooldown = wait(state, 0.95, enraged);
    const a = aimAngle(state, mouth.x, mouth.y);
    shoot(state, mouth.x, mouth.y, Math.cos(a) * 165 * speed, Math.sin(a) * 165 * speed, hot, 'fireball', { r: 9 });
    for (const off of [-0.32, 0.32]) {
      shoot(state, mouth.x, mouth.y, Math.cos(a + off) * 145 * speed, Math.sin(a + off) * 145 * speed, c.ember, 'fireball', { r: 5 });
    }
  } else if (boss.pattern === 1) {
    // Flame-wave crescents: a tight downward arc, gap-free but slow.
    boss.cooldown = wait(state, 1.25, enraged);
    const sweep = Math.sin(boss.patternTime * 1.4) * 0.35;
    fan(state, mouth.x, mouth.y, Math.PI / 2 + sweep, 7, 0.8, 150 * speed, () => (enraged ? c.white : c.ember), 'wave');
  } else {
    // Slag globs from the hammer arms: they land and leave a hot patch.
    boss.cooldown = wait(state, 1.15, enraged);
    for (const side of [-1, 1]) {
      const x = boss.x + side * 64;
      const landY = state.height * (0.5 + state.rng.next() * 0.28);
      shoot(state, x, boss.y + 30, side * (20 + state.rng.next() * 50), 150 * speed, c.slag, 'slag', { r: 10, stopY: landY, life: 2.2 });
    }
  }
};

const bloom: Attack = (state, boss, _dt, enraged, speed) => {
  if (boss.cooldown > 0) return;
  const c = BOSS_COLORS.bloom;
  const pink = enraged ? c.magenta : c.pink;
  const cx = boss.x;
  const cy = boss.y + 24;
  if (boss.pattern === 0) {
    // Vine-bow arrow volleys from both bows, aimed loosely at the ship.
    boss.cooldown = wait(state, 0.9, enraged);
    boss.pose = 0.25;
    for (const side of [-1, 1]) {
      const x = cx + side * 58;
      fan(state, x, cy, aimAngle(state, x, cy), 3, 0.3, 200 * speed, (i) => (i === 1 ? c.purple : pink), 'arrow');
    }
  } else if (boss.pattern === 1) {
    // Petal rings, with a few white seeds mixed in.
    boss.cooldown = wait(state, 1.5, enraged);
    boss.pose = 0.3;
    ring(state, cx, cy, 14, 105 * speed, boss.patternTime, (i) => (i % 4 === 0 ? c.seed : i % 2 ? c.purple : pink), 'petal');
  } else {
    // Spiral thorn darts: two arms turning slowly.
    boss.cooldown = wait(state, 0.16, enraged);
    const turn = boss.patternTime * 2.4;
    for (const arm of [0, Math.PI]) {
      const a = Math.PI / 2 + Math.sin(turn + arm) * 1.2;
      shoot(state, cx, cy, Math.cos(a) * 150 * speed, Math.sin(a) * 150 * speed, arm === 0 ? c.purple : pink, 'thorn', { r: 4 });
    }
  }
};

const deepmaw: Attack = (state, boss, _dt, enraged, speed) => {
  const c = BOSS_COLORS.deepmaw;
  if (boss.pattern === 2) {
    // The jaw opens into a whirlpool and pulls the ship toward it.
    state.vortex = 0.15;
    state.vortexX = boss.x;
    state.vortexY = boss.y + 40;
    boss.pose = 0.2;
    if (boss.cooldown > 0) return;
    // Ink mines drift down, sit, then burst.
    boss.cooldown = wait(state, 1.4, enraged);
    const landY = state.height * (0.42 + state.rng.next() * 0.26);
    shoot(state, boss.x + (state.rng.next() - 0.5) * 120, boss.y + 40, 0, 90 * speed, c.ink, 'ink', { r: 8, stopY: landY, life: 1.6, burst: 6 });
    return;
  }
  if (boss.cooldown > 0) return;
  if (boss.pattern === 0) {
    // Homing teal torpedoes from the cheek tubes. They steer for a short time, then run straight.
    boss.cooldown = wait(state, 1.45, enraged);
    boss.pose = 0.3;
    for (const side of [-1, 1]) {
      const x = boss.x + side * 42;
      const a = aimAngle(state, x, boss.y + 30);
      shoot(state, x, boss.y + 30, Math.cos(a) * 135 * speed, Math.sin(a) * 135 * speed, c.torpedo, 'torpedo', { r: 6, homing: 1.3 });
    }
  } else {
    // Tentacle sweeps: two gun tips swinging across the field.
    boss.cooldown = wait(state, 0.17, enraged);
    const swing = Math.sin(boss.patternTime * 2.1) * 0.95;
    for (const side of [-1, 1]) {
      const a = Math.PI / 2 + swing * side;
      shoot(state, boss.x + side * 66, boss.y + 46, Math.cos(a) * 170 * speed, Math.sin(a) * 170 * speed, c.tentacle, 'spark', { r: 4 });
    }
  }
};

const rig: Attack = (state, boss, _dt, enraged, speed) => {
  if (boss.cooldown > 0) return;
  const c = BOSS_COLORS.rig;
  // After the split, both halves fire, so each volley comes from two points.
  const mouths = state.rigSplit ? [boss.x - 34, boss.x + 34] : [boss.x];
  if (boss.pattern === 0) {
    // Turquoise crystal shards from the cage.
    boss.cooldown = wait(state, state.rigSplit ? 1.1 : 0.85, enraged);
    boss.pose = 0.25;
    for (const x of mouths) fan(state, x, boss.y + 10, aimAngle(state, x, boss.y + 10), 3, 0.24, 205 * speed, () => c.crystal, 'shard');
  } else if (boss.pattern === 1) {
    // Spinning drill spark spray.
    boss.cooldown = wait(state, 0.1, enraged);
    const a = Math.PI / 2 + Math.sin(boss.patternTime * 4.4) * 1.05;
    shoot(state, boss.x, boss.y + 62, Math.cos(a) * 215 * speed, Math.sin(a) * 215 * speed, c.spark, 'spark', { r: 3.5 });
  } else {
    // Chained claws lunge at the ship, and a crystal mine drops.
    boss.cooldown = wait(state, 1.6, enraged);
    boss.pose = 0.3;
    for (const side of [-1, 1]) {
      const x = boss.x + side * 70;
      const a = aimAngle(state, x, boss.y + 30);
      shoot(state, x, boss.y + 30, Math.cos(a) * 150 * speed, Math.sin(a) * 150 * speed, c.claw, 'claw', { r: 9 });
    }
    const landY = state.height * (0.4 + state.rng.next() * 0.25);
    shoot(state, boss.x, boss.y + 40, (state.rng.next() - 0.5) * 60, 110 * speed, c.crystal, 'mine', { r: 8, stopY: landY, life: 1.5, burst: 6 });
  }
};

const rime: Attack = (state, boss, _dt, enraged, speed) => {
  if (boss.cooldown > 0) return;
  const c = BOSS_COLORS.rime;
  const bells = [boss.x - 64, boss.x, boss.x + 64];
  if (boss.pattern === 0) {
    // All three bells ring together: slow expanding sound rings.
    boss.cooldown = wait(state, 1.6, enraged);
    boss.pose = 0.35;
    bells.forEach((x, i) => {
      const main = i === 1;
      ring(state, x, boss.y + (main ? 30 : 40), main ? 14 : 7, (main ? 92 : 80) * speed, boss.patternTime * 0.7 + i, () => c.ring, 'ring', { r: main ? 5 : 4 });
    });
  } else if (boss.pattern === 1) {
    // Icicle spears drop in columns. The column under the ship and one more always stay open.
    boss.cooldown = wait(state, 1.05, enraged);
    boss.pose = 0.25;
    const columns = [0.1, 0.26, 0.42, 0.58, 0.74, 0.9];
    let near = 0;
    columns.forEach((frac, i) => {
      if (Math.abs(state.width * frac - state.shipX) < Math.abs(state.width * columns[near] - state.shipX)) near = i;
    });
    const spare = (near + 2 + Math.floor(state.rng.next() * 3)) % columns.length;
    columns.forEach((frac, i) => {
      if (i === near || i === spare) return;
      shoot(state, state.width * frac, boss.y + 20, 0, (enraged ? 270 : 240) * speed, c.icicle, 'icicle', { r: 4 });
    });
  } else {
    // Snowflake shurikens from the two side bells.
    boss.cooldown = wait(state, 0.85, enraged);
    boss.pose = 0.2;
    for (const x of [bells[0], bells[2]]) {
      const a = aimAngle(state, x, boss.y + 30);
      shoot(state, x, boss.y + 30, Math.cos(a) * 160 * speed, Math.sin(a) * 160 * speed, c.shuriken, 'shuriken', { r: 6 });
    }
  }
};

const bastion: Attack = (state, boss, dt, enraged, speed) => {
  const c = BOSS_COLORS.bastion;
  if (boss.pattern === 1) {
    // The red eye beam sweeps the field. The shared beam check in combat.ts does the hitting.
    boss.beam += dt * (enraged ? 1.05 : 0.9);
    boss.pose = 0.2;
    return;
  }
  if (boss.cooldown > 0) return;
  if (boss.pattern === 0) {
    // Turret bolts, mostly red.
    boss.cooldown = wait(state, 0.8, enraged);
    boss.pose = 0.25;
    fan(state, boss.x, boss.y + 40, Math.PI / 2, 5, 0.75, 175 * speed, () => c.bolt, 'bolt');
  } else {
    // Crimson shards in a ring, and two spire missiles that home briefly.
    boss.cooldown = wait(state, 1.4, enraged);
    boss.pose = 0.3;
    ring(state, boss.x, boss.y + 10, 8, 120 * speed, boss.patternTime, () => c.shard, 'shard');
    for (const side of [-1, 1]) {
      const x = boss.x + side * 46;
      const a = aimAngle(state, x, boss.y - 20);
      shoot(state, x, boss.y - 20, Math.cos(a) * 140 * speed, Math.sin(a) * 140 * speed, c.missile, 'missile', { r: 6, homing: 1.1 });
    }
  }
};

/** Ember Smith: a molten forge smith. Hammer-thrown fireballs, then a flame-wave fan. */
const ember: Attack = (state, boss, _dt, enraged, speed) => {
  if (boss.cooldown > 0) return;
  const c = BOSS_COLORS.ember;
  const hot = enraged ? c.white : c.fire;
  const mouth = { x: boss.x, y: boss.y + 34 };
  boss.pose = 0.25;
  if (boss.pattern === 0) {
    // Three ember bolts at the ship, the middle one heavy.
    boss.cooldown = wait(state, 0.85, enraged);
    const a = aimAngle(state, mouth.x, mouth.y);
    shoot(state, mouth.x, mouth.y, Math.cos(a) * 160 * speed, Math.sin(a) * 160 * speed, hot, 'fireball', { r: 8 });
    for (const off of [-0.3, 0.3]) {
      shoot(state, mouth.x, mouth.y, Math.cos(a + off) * 140 * speed, Math.sin(a + off) * 140 * speed, c.ember, 'fireball', { r: 5 });
    }
  } else {
    // A downward fan of flame waves, drifting side to side.
    boss.cooldown = wait(state, 1.1, enraged);
    const sweep = Math.sin(boss.patternTime * 1.6) * 0.3;
    fan(state, mouth.x, mouth.y, Math.PI / 2 + sweep, 6, 0.85, 145 * speed, () => (enraged ? c.white : c.ember), 'wave');
  }
};

/** Thornbow: a pink bud with a vine bow. Arrow volleys, then it bursts open in thorn darts. */
const thornbow: Attack = (state, boss, _dt, enraged, speed) => {
  if (boss.cooldown > 0) return;
  const c = BOSS_COLORS.thornbow;
  const cx = boss.x;
  const cy = boss.y + 20;
  boss.pose = 0.25;
  if (boss.pattern === 0) {
    // Pink and purple arrows from the vine bow, three at a time.
    boss.cooldown = wait(state, 0.8, enraged);
    const bowX = cx + 34;
    fan(state, bowX, cy, aimAngle(state, bowX, cy), 3, 0.3, 190 * speed, (i) => (i === 1 ? c.purple : c.pink), 'arrow');
  } else {
    // The bud bursts open: a ring of thorn darts, mostly purple and pink with the odd white seed.
    boss.cooldown = wait(state, 1.4, enraged);
    boss.pose = 0.35;
    ring(state, cx, cy, 12, 112 * speed, boss.patternTime * 0.9, (i) => (i % 5 === 0 ? c.seed : i % 2 ? c.purple : c.pink), 'thorn', { r: 4 });
  }
};

/** Lure Herald: a small cyber-octopus angler. Tentacle gun shots, then drifting ink puffs. */
const lure: Attack = (state, boss, _dt, enraged, speed) => {
  if (boss.cooldown > 0) return;
  const c = BOSS_COLORS.lure;
  if (boss.pattern === 0) {
    // The tentacle gun fires aimed pairs, with a little wobble.
    boss.cooldown = wait(state, 0.38, enraged);
    boss.pose = 0.2;
    const x = boss.x - 40;
    const y = boss.y + 30;
    const a = aimAngle(state, x, y);
    for (const off of [-0.1, 0.1]) {
      shoot(state, x, y, Math.cos(a + off) * 170 * speed, Math.sin(a + off) * 170 * speed, c.shot, 'spark', { r: 4 });
    }
  } else {
    // Ink puffs drift down, sit, then burst into a small ring.
    boss.cooldown = wait(state, 1.5, enraged);
    boss.pose = 0.3;
    for (const side of [-1, 1]) {
      const landY = state.height * (0.4 + state.rng.next() * 0.26);
      shoot(state, boss.x + side * 30, boss.y + 34, side * (10 + state.rng.next() * 30), 90 * speed, c.ink, 'ink', { r: 8, stopY: landY, life: 1.5, burst: 5 });
    }
  }
};

/** Borehound: a mining rover with a drill nose. Crystal sparks off the drill, then flung shards. */
const borehound: Attack = (state, boss, _dt, enraged, speed) => {
  const c = BOSS_COLORS.borehound;
  if (boss.cooldown > 0) return;
  if (boss.pattern === 0) {
    // The drill spins and sprays crystal sparks in a sweeping arc.
    boss.cooldown = wait(state, 0.15, enraged);
    boss.pose = 0.2;
    const a = Math.PI / 2 + Math.sin(boss.patternTime * 4) * 0.95;
    shoot(state, boss.x, boss.y + 60, Math.cos(a) * 190 * speed, Math.sin(a) * 190 * speed, c.spark, 'spark', { r: 3.5 });
  } else {
    // The claw arm flings a fan of crystal shards at the ship.
    boss.cooldown = wait(state, 1.1, enraged);
    boss.pose = 0.3;
    const x = boss.x + 44;
    const y = boss.y + 10;
    fan(state, x, y, aimAngle(state, x, y), 5, 0.7, 180 * speed, () => c.shard, 'shard');
  }
};

/** Chime Cantor: an ice bell. White sound rings, then icicle shards falling in columns. */
const chime: Attack = (state, boss, _dt, enraged, speed) => {
  if (boss.cooldown > 0) return;
  const c = BOSS_COLORS.chime;
  if (boss.pattern === 0) {
    // The bell rings: a slow expanding ring of sound.
    boss.cooldown = wait(state, 1.6, enraged);
    boss.pose = 0.35;
    ring(state, boss.x, boss.y + 30, 10, 88 * speed, boss.patternTime * 0.7, () => c.ring, 'ring', { r: 5 });
  } else {
    // Icicle shards fall in columns. The column under the ship and one more always stay open.
    boss.cooldown = wait(state, 1.0, enraged);
    boss.pose = 0.25;
    const columns = [0.1, 0.26, 0.42, 0.58, 0.74, 0.9];
    let near = 0;
    columns.forEach((frac, i) => {
      if (Math.abs(state.width * frac - state.shipX) < Math.abs(state.width * columns[near] - state.shipX)) near = i;
    });
    const spare = (near + 2 + Math.floor(state.rng.next() * 3)) % columns.length;
    columns.forEach((frac, i) => {
      if (i === near || i === spare) return;
      shoot(state, state.width * frac, boss.y + 20, 0, (enraged ? 250 : 225) * speed, c.icicle, 'icicle', { r: 4 });
    });
  }
};

/** Watch Spire: a black tower with one red slit eye. Red bolts, then a short sweep of the eye beam. */
const spire: Attack = (state, boss, dt, enraged, speed) => {
  const c = BOSS_COLORS.spire;
  if (boss.pattern === 1) {
    // The shared beam check in combat.ts does the hitting. The beam goes dark after SPIRE_BEAM_TIME.
    boss.pose = 0.2;
    boss.beam = boss.patternTime < SPIRE_BEAM_TIME ? boss.beam + dt * (enraged ? 1.15 : 1) : 0;
    return;
  }
  if (boss.cooldown > 0) return;
  // Red bolts only: the Umbral Deep fires nothing but red.
  boss.cooldown = wait(state, 0.75, enraged);
  boss.pose = 0.25;
  const y = boss.y + 38;
  fan(state, boss.x, y, aimAngle(state, boss.x, y), 3, 0.45, 170 * speed, () => c.bolt, 'bolt');
};

const SIGNATURE: Record<Exclude<BossId, 'prism' | 'hangar'>, Attack> = {
  ember,
  thornbow,
  lure,
  borehound,
  chime,
  spire,
  forgewarden,
  bloom,
  deepmaw,
  rig,
  rime,
  bastion,
};

/** Door height on screen. Matches the hit band in combat.ts. */
export const DOOR_BAND = 78;
/** Seconds a piston wall glows before it slams. */
export const PISTON_TELL = 0.75;

/**
 * Breakout's hangar door keeps sliding down and fights back: sparks off the
 * seam, pistons that slam in from a wall (after a warning glow on that wall),
 * and a security drone dropped from the door now and then.
 */
export function tickHangarDoor(state: GameState, boss: Boss, dt: number): void {
  boss.y += 16 * dt;
  boss.age += dt;
  boss.patternTime += dt;
  boss.pose = Math.max(0, (boss.pose ?? 0) - dt);
  if (boss.age < 1.4) return;
  if (boss.patternTime > 4.2) {
    boss.pattern = (boss.pattern + 1) % 3;
    boss.patternTime = 0;
    boss.cooldown = 0.3;
    boss.tell = 0;
    if (boss.pattern === 2) dropDrones(state, boss);
  }
  const c = BOSS_COLORS.hangar;
  const bottom = boss.y + DOOR_BAND;
  if (boss.tell != null && boss.tell > 0) {
    boss.tell = Math.max(0, boss.tell - dt);
    if (boss.tell > 0) return;
    // Slam: a three-segment piston bar crosses from the glowing wall.
    const side = boss.side ?? 0;
    const dir = side === 0 ? 1 : -1;
    const x0 = side === 0 ? -10 : state.width + 10;
    for (let i = 0; i < 3; i += 1) {
      shoot(state, x0 - dir * i * 18, boss.aimY ?? bottom + 80, dir * 250, 0, c.piston, 'piston', { r: 8 });
    }
    boss.pose = 0.35;
    return;
  }
  boss.cooldown -= dt;
  if (boss.cooldown > 0) return;
  if (boss.pattern === 0) {
    boss.cooldown = wait(state, 1.15, false);
    boss.pose = 0.25;
    fan(state, state.width / 2, bottom, Math.PI / 2, 3, 0.5, 150, () => c.spark, 'spark', { r: 4 });
  } else if (boss.pattern === 1) {
    boss.cooldown = wait(state, 1.9, false);
    boss.side = state.rng.next() < 0.5 ? 0 : 1;
    boss.aimY = Math.max(bottom + 40, Math.min(state.height - 40, state.shipY));
    boss.tell = PISTON_TELL;
    boss.pose = PISTON_TELL;
  } else {
    boss.cooldown = wait(state, 1.4, false);
    for (const x of [state.width * 0.22, state.width * 0.78]) {
      shoot(state, x, bottom, 0, 140, c.spark, 'spark', { r: 4 });
    }
  }
}

function dropDrones(state: GameState, boss: Boss): void {
  const live = state.enemies.filter((enemy) => enemy.shape === 'robot').length;
  for (let i = live; i < 2; i += 1) {
    const x = state.width * (i === 0 ? 0.3 : 0.7);
    state.enemies.push({
      id: state.nextId++,
      kind: 'alien',
      shape: 'robot',
      x,
      y: boss.y + DOOR_BAND + 10,
      baseX: x,
      vx: 0,
      // Dropped drones hold their row while the door comes down on them.
      vy: 0,
      r: 15,
      rot: 0,
      rotSpeed: 0,
      phase: 0,
      wobbleAmp: 0,
      wobbleFreq: 1,
      tint: 0.3,
      score: 40,
      hp: 4,
      maxHp: 4,
      gun: 1.2,
    });
  }
}

/** Mines and slag stop where they land, sit for their life, then go (mines burst). */
export function settleBossShots(state: GameState, dt: number): void {
  const spawned: EnemyBullet[] = [];
  let changed = false;
  for (const bullet of state.enemyBullets) {
    if (bullet.stopY != null && bullet.vy > 0 && bullet.y >= bullet.stopY) {
      bullet.y = bullet.stopY;
      bullet.vx = 0;
      bullet.vy = 0;
    }
    if (bullet.life == null) continue;
    const parked = bullet.stopY == null || (bullet.vx === 0 && bullet.vy === 0);
    if (!parked) continue;
    bullet.life -= dt;
    if (bullet.life > 0) continue;
    changed = true;
    const count = bullet.burst ?? 0;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + 0.3;
      spawned.push({ id: state.nextId++, x: bullet.x, y: bullet.y, vx: Math.cos(a) * 105, vy: Math.sin(a) * 105, r: 4, color: bullet.color, style: bullet.style === 'ink' ? 'ink' : 'shard' });
    }
  }
  if (!changed) return;
  state.enemyBullets = state.enemyBullets.filter((bullet) => bullet.life == null || bullet.life > 0);
  for (const shot of spawned) if (state.enemyBullets.length < SHOT_CAP) state.enemyBullets.push(shot);
}

/** Deepmaw's whirlpool. Drag control keeps an offset that eases back once the pull stops. */
export function whirlpoolPull(state: GameState, dt: number): { x: number; y: number } {
  if (state.vortex > 0) {
    state.vortex = Math.max(0, state.vortex - dt);
    const dx = state.vortexX - state.shipX;
    const dy = state.vortexY - state.shipY;
    const dist = Math.hypot(dx, dy) || 1;
    const sx = (dx / dist) * WHIRL_PULL * dt;
    const sy = (dy / dist) * WHIRL_PULL * dt;
    state.pullX += sx;
    state.pullY += sy;
    const mag = Math.hypot(state.pullX, state.pullY);
    if (mag > WHIRL_MAX) {
      state.pullX *= WHIRL_MAX / mag;
      state.pullY *= WHIRL_MAX / mag;
    }
    return { x: sx, y: sy };
  }
  const mag = Math.hypot(state.pullX, state.pullY);
  if (mag > 0) {
    const keep = Math.max(0, mag - 200 * dt) / mag;
    state.pullX *= keep;
    state.pullY *= keep;
  }
  return { x: 0, y: 0 };
}
