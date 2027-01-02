import { countBossLoss, wireHitsShip } from './campaign';
import { BOMB_BLAST_TIME, BOMB_DAMAGE, BULLET_DAMAGE, INVULN_TIME, LASER_DPS, MISSILE_DAMAGE, RAM_DAMAGE, SHIP_HIT_RADIUS } from './constants';
import { beamNose } from './beam';
import { damageBoss } from './enemies';
import { clamp, easeOut, hits, pointSegmentDistance } from './fieldMath';
import { burst, explode, pushParticle } from './particles';
import { isPowerKind, type Enemy, type GameState, type Missile, type Pickup } from './types';
import { inventoryCap, noteHit, scoreKill } from './endless';
import { ammoBonus } from './runUpgrades';

export function collide(state: GameState, dt: number): void {
  if (state.boss && !state.blast) state.boss.burned = false;
  const deadEnemies = new Set<number>();
  const deadBullets = new Set<number>();

  for (const bullet of state.bullets) {
    if (deadBullets.has(bullet.id)) continue;
    for (const enemy of state.enemies) {
      if (deadEnemies.has(enemy.id)) continue;
      if (bullet.passed === enemy.id) continue;
      if (!hits(bullet.x, bullet.y, bullet.r, enemy.x, enemy.y, enemy.r)) continue;
      hurt(state, enemy, BULLET_DAMAGE, deadEnemies, true);
      if (bullet.pierce && bullet.pierce > 0) {
        // Piercing Rounds: carry on through this ship.
        bullet.pierce -= 1;
        bullet.passed = enemy.id;
        continue;
      }
      deadBullets.add(bullet.id);
      break;
    }
    if (deadBullets.has(bullet.id) || !state.boss) continue;
    if (hitsBoss(state, bullet.x, bullet.y, bullet.r)) {
      deadBullets.add(bullet.id);
      damageBoss(state, BULLET_DAMAGE);
      if (state.boss) state.cues.chip += 1;
    }
  }

  const flying: Missile[] = [];
  for (const missile of state.missiles) {
    let hit = false;
    for (const enemy of state.enemies) {
      if (deadEnemies.has(enemy.id)) continue;
      if (!hits(missile.x, missile.y, 7, enemy.x, enemy.y, enemy.r)) continue;
      hurt(state, enemy, MISSILE_DAMAGE, deadEnemies, false);
      hit = true;
      break;
    }
    if (!hit && state.boss && hitsBoss(state, missile.x, missile.y, 7)) {
      damageBoss(state, MISSILE_DAMAGE);
      hit = true;
    }
    if (!hit) flying.push(missile);
  }
  state.missiles = flying.filter(
    (missile) =>
      missile.age < 5 &&
      missile.y > -50 &&
      missile.y < state.height + 50 &&
      missile.x > -50 &&
      missile.x < state.width + 50,
  );

  if (state.laserTimer > 0) {
    const nose = beamNose(state);
    const reach = 1600;
    const x2 = nose.x + Math.cos(state.laserAngle) * reach;
    const y2 = nose.y + Math.sin(state.laserAngle) * reach;
    for (const enemy of state.enemies) {
      if (deadEnemies.has(enemy.id)) continue;
      const distance = pointSegmentDistance(enemy.x, enemy.y, nose.x, nose.y, x2, y2);
      if (distance <= enemy.r + 8) {
        hurt(state, enemy, LASER_DPS * dt, deadEnemies, false);
        if (state.rng.next() < 0.22) {
          pushParticle(state, {
            x: enemy.x,
            y: enemy.y,
            vx: (state.rng.next() - 0.5) * 90,
            vy: (state.rng.next() - 0.5) * 90,
            life: 0.16 + state.rng.next() * 0.14,
            maxLife: 0.3,
            r: 1.2 + state.rng.next() * 1.6,
            color: state.rng.next() > 0.5 ? '#FFF6E4' : '#FF9A3A',
          });
        }
      }
    }
    const door = doorBand(state);
    const bossHit = door
      ? beamCrossesBand(door, nose.y, y2)
      : giantBand(state)
        ? beamCrossesGiant(state, nose.y, y2)
        : state.boss != null && pointSegmentDistance(state.boss.x, state.boss.y, nose.x, nose.y, x2, y2) <= 62;
    if (state.boss && bossHit) {
      damageBoss(state, LASER_DPS * dt);
    }
  }

  const blast = state.blast;
  if (blast && blast.age <= BOMB_BLAST_TIME) {
    const radius = blast.maxRadius * easeOut(clamp(blast.age / BOMB_BLAST_TIME, 0, 1));
    for (const enemy of state.enemies) {
      if (deadEnemies.has(enemy.id) || blast.hit.includes(enemy.id)) continue;
      if (!hits(blast.x, blast.y, radius, enemy.x, enemy.y, enemy.r)) continue;
      blast.hit.push(enemy.id);
      hurt(state, enemy, BOMB_DAMAGE, deadEnemies, false);
    }
    if (state.boss && !state.boss.burned && hitsBoss(state, blast.x, blast.y, radius)) {
      state.boss.burned = true;
      damageBoss(state, BOMB_DAMAGE);
    }
  }

  for (const pickup of state.pickups) {
    if (!hits(pickup.x, pickup.y, pickup.r, state.shipX, state.shipY, SHIP_HIT_RADIUS + 6)) continue;
    if (!collect(state, pickup)) continue;
    pickup.y = state.height + 999;
  }
  state.pickups = state.pickups.filter((pickup) => pickup.y < state.height + 40);

  let hitPlayer = false;
  const strike = () => {
    if (state.invuln > 0 || hitPlayer || state.mode !== 'playing') return;
    hitPlayer = true;
    if (state.shieldHits > 0) {
      noteHit(state, true);
      state.cues.shieldHit += 1;
      state.shieldHits -= 1;
      state.invuln = 0.6;
      state.hitFlash = 0.16;
      burst(state, state.shipX, state.shipY, '#9DEBFF', 12);
      return;
    }
    noteHit(state, false);
    state.cues.shipHit += 1;
    state.lives -= 1;
    state.invuln = INVULN_TIME;
    state.hitFlash = 0.32;
    state.shake = 1;
    if (state.lives <= 0) {
      state.lives = 0;
      state.cues.gameOver += 1;
      state.mode = 'over';
      state.firing = false;
      if (!state.run.practice) state.best = Math.max(state.best, state.score);
      // Lost at a boss: its checkpoint keeps count, so the next try at that fight is eased.
      countBossLoss(state);
    }
  };
  const band = giantBand(state);
  if (band && state.shipY - SHIP_HIT_RADIUS <= band.bottom && state.shipY + SHIP_HIT_RADIUS >= band.top) strike();
  const door = doorBand(state);
  if (door && state.shipY - SHIP_HIT_RADIUS <= door.bottom && state.shipY + SHIP_HIT_RADIUS >= door.top) strike();
  for (const wire of state.tripwires) {
    if (wireHitsShip(wire, state.width, state.shipX, state.shipY, SHIP_HIT_RADIUS)) strike();
  }
  for (const enemy of state.enemies) {
    if (deadEnemies.has(enemy.id)) continue;
    if (!hits(enemy.x, enemy.y, enemy.r, state.shipX, state.shipY, SHIP_HIT_RADIUS)) {
      // It has flown clear, so touching it again would be a new ram.
      if (enemy.rammed) enemy.rammed = false;
      continue;
    }
    // A ram counts only when it lands. A ship still flashing from its last hit, or already struck
    // this frame, passes through: touching used to delete any enemy, even a carrier, at no cost.
    // A big ship that has already rammed on this pass does not hit again while it slides across:
    // a shield's short grace would otherwise run out under a cruiser and cost a life as well.
    if (enemy.rammed || state.invuln > 0 || hitPlayer || state.mode !== 'playing') continue;
    burst(state, enemy.x, enemy.y, '#FFD0E4', 8);
    // The ram hits the enemy too. Small ships are destroyed, with the points and sound of any
    // other kill. Big ships lose a fixed piece of hull and fly on.
    hurt(state, enemy, BIG_SHAPES.has(enemy.shape) ? RAM_DAMAGE : enemy.hp, deadEnemies, true);
    if (!deadEnemies.has(enemy.id)) enemy.rammed = true;
    strike();
  }
  const deadEnemyBullets: number[] = [];
  for (const bullet of state.enemyBullets) {
    if (!hits(bullet.x, bullet.y, bullet.r, state.shipX, state.shipY, SHIP_HIT_RADIUS)) continue;
    deadEnemyBullets.push(bullet.id);
    strike();
  }
  if (deadEnemyBullets.length > 0) {
    const gone = new Set(deadEnemyBullets);
    state.enemyBullets = state.enemyBullets.filter((bullet) => !gone.has(bullet.id));
  }
  if (state.boss && state.boss.pattern === 1 && state.boss.beam > 0.25) {
    const nose = { x: state.boss.x, y: state.boss.y + 20 };
    const reach = 900;
    const angle = Math.PI / 2 + Math.sin(state.boss.beam) * 1.05;
    const x2 = nose.x + Math.cos(angle) * reach;
    const y2 = nose.y + Math.sin(angle) * reach;
    if (pointSegmentDistance(state.shipX, state.shipY, nose.x, nose.y, x2, y2) < SHIP_HIT_RADIUS + 14) strike();
  }

  if (deadBullets.size > 0) {
    state.bullets = state.bullets.filter((bullet) => !deadBullets.has(bullet.id));
  }
  if (deadEnemies.size > 0) {
    state.enemies = state.enemies.filter((enemy) => !deadEnemies.has(enemy.id));
  }
}

function giantBand(state: GameState): { top: number; bottom: number } | null {
  if (state.runKind !== 'campaign' || state.campaignStage !== 'shatter' || state.shatterPhase !== 'giant' || !state.boss) return null;
  return { top: state.boss.y - 46, bottom: state.boss.y + 30 };
}

function doorBand(state: GameState): { top: number; bottom: number } | null {
  if (!state.breakoutBoss || state.campaignStage !== 'boss' || !state.boss) return null;
  return { top: state.boss.y, bottom: state.boss.y + 78 };
}

function hitsBoss(state: GameState, x: number, y: number, pad: number): boolean {
  const door = doorBand(state);
  if (door) return x > -24 && x < state.width + 24 && y + pad >= door.top && y - pad <= door.bottom;
  const band = giantBand(state);
  if (band) return y + pad >= band.top && y - pad <= band.bottom;
  return !!state.boss && hits(x, y, pad, state.boss.x, state.boss.y, 54);
}

function beamCrossesBand(band: { top: number; bottom: number }, y0: number, y1: number): boolean {
  const top = Math.min(y0, y1);
  const bottom = Math.max(y0, y1);
  return bottom >= band.top && top <= band.bottom;
}

function beamCrossesGiant(state: GameState, y0: number, y1: number): boolean {
  const band = giantBand(state);
  if (!band) return false;
  return beamCrossesBand(band, y0, y1);
}

/** Big ships get the long, low explosion; everything else gets the quick pop. */
const BIG_SHAPES: ReadonlySet<Enemy['shape']> = new Set(['cruiser', 'battleship', 'carrier']);

function hurt(state: GameState, enemy: Enemy, amount: number, dead: Set<number>, chip: boolean): void {
  enemy.hp -= amount;
  if (enemy.hp > 0) {
    if (chip) {
      burst(state, enemy.x, enemy.y, '#FFFFFF', 2);
      state.cues.chip += 1;
    }
    return;
  }
  if (BIG_SHAPES.has(enemy.shape)) state.cues.boom += 1;
  else state.cues.pop += 1;
  if (enemy.shape === 'rock' && state.runKind === 'campaign' && state.campaignStage === 'shatter') {
    if (enemy.phase > 1) splitTier(state, enemy);
    else if (enemy.phase === 0 && enemy.r >= 20) splitRock(state, enemy);
  }
  dead.add(enemy.id);
  state.score += scoreKill(state, enemy.score);
  explode(state, enemy.x, enemy.y, enemy.shape === 'cruiser' ? '#FFD36A' : '#FF8CC8');
}

function splitTier(state: GameState, enemy: Enemy): void {
  const next = enemy.phase - 1;
  for (let i = 0; i < 2; i += 1) {
    const r = next === 2 ? 18 : 10;
    state.enemies.push({
      id: state.nextId++,
      kind: 'asteroid',
      shape: 'rock',
      x: enemy.x + (i === 0 ? -10 : 10),
      y: enemy.y + 4,
      baseX: enemy.x,
      vx: (i === 0 ? -1 : 1) * (40 + state.rng.next() * 50),
      vy: Math.max(60, enemy.vy * 0.8),
      r,
      rot: enemy.rot,
      rotSpeed: (state.rng.next() - 0.5) * 1.8,
      phase: next,
      wobbleAmp: 0,
      wobbleFreq: 1,
      tint: enemy.tint,
      score: 8 * next,
      hp: next === 1 ? 1 : 2,
      maxHp: next === 1 ? 1 : 2,
      gun: 999,
    });
  }
}

function splitRock(state: GameState, enemy: Enemy): void {
  for (let i = 0; i < 2; i += 1) {
    const r = Math.max(8, enemy.r * 0.46);
    state.enemies.push({
      id: state.nextId++,
      kind: 'asteroid',
      shape: 'rock',
      x: enemy.x + (i === 0 ? -6 : 6),
      y: enemy.y,
      baseX: enemy.x,
      vx: (i === 0 ? -1 : 1) * (55 + state.rng.next() * 75),
      vy: Math.max(80, enemy.vy * 0.65),
      r,
      rot: enemy.rot,
      rotSpeed: (state.rng.next() - 0.5) * 2.2,
      phase: 0,
      wobbleAmp: 0,
      wobbleFreq: 1,
      tint: enemy.tint,
      score: 10,
      hp: 1,
      maxHp: 1,
      gun: 999,
    });
  }
}

function collect(state: GameState, pickup: Pickup): boolean {
  if (pickup.kind === 'ammo') {
    const amount = Number.isFinite(pickup.amount) ? pickup.amount : 0;
    state.ammo += state.runKind === 'endless' ? Math.round(amount * ammoBonus(state.run.upgrades)) : amount;
    burst(state, pickup.x, pickup.y, '#7EF0FF', 10);
    state.cues.ammoPickup += 1;
    return true;
  }
  if (!isPowerKind(pickup.kind)) return true;
  if (state.inventory.length >= inventoryCap(state)) return false;
  state.inventory.push(pickup.kind);
  state.cues.powerPickup += 1;
  burst(state, pickup.x, pickup.y, pickup.kind === 'laser' ? '#FF4A2A' : '#FFE7B0', 8);
  return true;
}

