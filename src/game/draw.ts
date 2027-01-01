import { paintStateTrail } from './trails';
import { hexPoints } from './abilityArt';
import { FINALE_POWERS, FINALE_TELEGRAPH, GEM_FLIGHT, GEM_LIFT, GEM_TRANSFER, WIRE_COLOR, WIRE_THICKNESS, wireSpan } from './campaign';
import { SHATTER, STORY_SECTORS } from './story';
import { menuShipBob, prefersReducedMotion } from './motion';
import { LASER_PINCH, candyGlowQuad, candyQuads, laserLength } from './candyCane';
import { shipStyle } from './ships';
import { shipTheme, type ShipTheme } from './shipTheme';
import { beamNose } from './logic';
import { sectorTheme } from './sectors';
import type { Boss, Enemy, EnemyBullet, GameState, Pickup } from './types';
import { paintPremiumShip } from './premiumShipArt';
import { paintScoreShip } from './scoreShipArt';
import { ENEMY_ART_SIZE, ENEMY_DRAW_SIZE, enemyArtId, enemyArtKey, enemyArtSector } from './enemyArt';
import { BOSS_ART_SIZE, BOSS_DRAW_SIZE, bossArtKey, bossEnraged, bossFrame, campaignBossId, prismArtKey, prismGemOffset, type BossId } from './bossArt';
import { BOSS_COLORS, DOOR_BAND } from './bossAttacks';
import { TURRET_BURST, TURRET_TELL } from './enemies';
import { drawAlly, drawNova } from './allyArt';
import type { Painter } from '../render/painter';

export function paintGame(painter: Painter, state: GameState): void {
  const { width: w, height: h } = state;
  const theme = sectorTheme(state.sector);
  const backdrop = backdropKey(state);
  const shown = trackBackdrop(state, backdrop);
  let painted = false;
  if (shown.prev && shown.t < 1) painted = drawBackdrop(painter, state, shown.prev, 1);
  if (backdrop) painted = drawBackdrop(painter, state, backdrop, painted ? shown.t : 1) || painted;
  if (!painted) {
    // Flat sky until the painted backdrop has loaded (and for the hangar, which draws its own room).
    painter.fillVerticalGradient(0, 0, w, h, theme.sky);
    drawSpace(painter, state);
  }
  if (!painted && state.mode !== 'ready') {
    const hangar = state.campaignStage === 'breakout' || state.breakoutBoss;
    const tint = state.campaignStage === 'shatter' ? SHATTER.tint : STORY_SECTORS[state.campaignSector]?.tint;
    if (tint && !hangar && state.campaignStage !== 'finale') painter.fillRect(0, 0, w, h, tint);
    if (!hangar) painter.fillRect(0, 0, w, h, `rgba(0,0,0,${Math.min(0.45, state.campaignSector * 0.06)})`);
  }

  for (const star of state.stars) {
    if (star.speed > 0.045) continue;
    painter.fillCircle(star.x * w, ((star.y * h + state.time * 6) % h), star.size * 0.7, rgba('#9BB0C9', star.alpha * 0.45));
  }
  for (const star of state.stars) {
    if (star.speed <= 0.045) continue;
    painter.fillCircle(
      star.x * w,
      star.y * h,
      star.size,
      rgba(star.warm ? '#D1BBA8' : '#C9E4FF', star.alpha * 0.66),
    );
  }
  if (state.mode !== 'ready') {
    const hangar = state.campaignStage === 'breakout' || state.breakoutBoss;
    if (hangar) drawHangar(painter, state);
    else if (state.campaignSector === 2 && state.campaignStage !== 'finale' && state.campaignStage !== 'shatter') drawTide(painter, state);
  }

  painter.save();
  const reduced = state.reducedEffects || prefersReducedMotion();
  const shake = worldShake(state, reduced);
  if (shake.x !== 0 || shake.y !== 0) painter.translate(shake.x, shake.y);

  for (const particle of state.particles) {
    const alpha = clamp01(particle.life / particle.maxLife);
    painter.fillCircle(particle.x, particle.y, particle.r, rgba(particle.color, alpha));
  }

  const refill = nearestRefill(state);
  for (const pickup of state.pickups) drawPickup(painter, pickup, state.time, pickup === refill);

  const ordered = state.enemies.slice().sort((a, b) => b.r - a.r);
  const look = sectorLook(state);
  const artSector = enemyArtSector(state);
  for (const enemy of ordered) {
    if (enemy.aimUntil != null && enemy.aimUntil > state.time && enemy.y > 0) {
      const alpha = Math.min(1, (enemy.aimUntil - state.time) / 0.55);
      const aligned = Math.abs(enemy.x - state.shipX) <= enemy.r;
      const color = rgba(aligned ? '#9CFFDC' : '#7EF0FF', 0.7 * alpha);
      painter.strokeCircle(enemy.x, enemy.y, enemy.r + 10, color, 2);
      for (let y = enemy.y + enemy.r + 20; y < state.shipY - 48; y += 24) {
        painter.fillRect(enemy.x - 1, y, 2, 6, color);
      }
    }
    drawEnemy(painter, enemy, state.runKind === 'campaign' && state.campaignStage === 'shatter', look, artSector);
    drawHealth(painter, enemy);
  }
  if (state.boss) {
    const art = campaignBossId(state);
    const painted = art != null && drawBossArt(painter, state, state.boss, art);
    if (painted) {
      // Painted boss drawn above.
    } else if (state.runKind === 'campaign' && state.campaignStage === 'shatter') drawGiantAsteroid(painter, state);
    else if (state.breakoutBoss) drawHangarDoor(painter, state);
    else drawBoss(painter, state.boss, theme.enemy, state.time, look);
    if (!painted && state.campaignSector === 2 && state.campaignStage === 'boss') {
      painter.fillCircle(state.boss.x, state.boss.y - 46, 7, '#E8FFF4');
      painter.strokeCircle(state.boss.x, state.boss.y - 46, 12, 'rgba(180, 255, 220, 0.7)', 2);
    }
    if (state.runKind === 'campaign' && state.campaignStage === 'finale' && state.finalePower >= 0) {
      // The telegraph's first layer: Vera glows in the incoming power's
      // Aurelith colour, swelling through the wind-up, steady while it fires.
      const power = FINALE_POWERS[state.finalePower];
      const winding = state.finalePowerTime < FINALE_TELEGRAPH;
      const pulse = winding
        ? 0.45 + (state.finalePowerTime / FINALE_TELEGRAPH) * 0.4
        : 0.6 + Math.sin(state.time * 6) * 0.12;
      painter.fillCircle(state.boss.x, state.boss.y, 74, rgba(power.color, 0.16 * pulse + 0.08));
      painter.strokeCircle(state.boss.x, state.boss.y, 62 + (winding ? state.finalePowerTime * 10 : 0), rgba(power.color, pulse), 3);
    }
  }

  if (state.bossFx) drawBossFx(painter, state);

  const pack = shipTheme(state.shipId);
  if (state.bomb) drawBomb(painter, state.bomb, pack);
  if (state.laserTimer > 0) drawLaser(painter, state);
  if (state.blast && state.blast.age <= 1.7) drawBlast(painter, state.blast, pack);

  for (const bullet of state.enemyBullets) {
    if (bullet.style) {
      drawBossShot(painter, bullet, state.time);
      continue;
    }
    if (bullet.color) {
      // Vera's finale attacks: the whole shot wears its Aurelith colour.
      painter.fillCircle(bullet.x, bullet.y, bullet.r + 3, rgba(bullet.color, 0.35));
      painter.fillCircle(bullet.x, bullet.y, bullet.r * 0.75, bullet.color);
      painter.fillCircle(bullet.x, bullet.y, bullet.r * 0.3, '#FFFFFF');
      continue;
    }
    if (bullet.vy >= 400) {
      painter.fillRect(bullet.x - 3.2, bullet.y - 24, 6.4, 40, '#251023');
      painter.fillRect(bullet.x - 1.8, bullet.y - 22, 3.6, 36, '#FF4C63');
      painter.fillCircle(bullet.x, bullet.y, 2.2, '#FFF4D0');
      continue;
    }
    // A dark keyline, rose-red shell and ivory core read as dangerous even against a furnace sky.
    painter.fillCircle(bullet.x, bullet.y, bullet.r + 2, '#221220');
    painter.fillCircle(bullet.x, bullet.y, bullet.r + 0.4, '#FF5266');
    painter.fillCircle(bullet.x, bullet.y, Math.max(1.5, bullet.r * 0.55), '#FFF4CC');
  }
  drawShots(painter, state, pack);

  if (state.wingmanTimer > 0) drawWingmen(painter, state, pack);
  for (const wire of state.tripwires) drawTripwire(painter, state, wire);
  if (state.vera && state.campaignStage !== 'finale') drawVera(painter, state);
  else if (state.vera && state.campaignStage === 'finale' && state.finaleStage >= 2) drawAlly(painter, state, state.finaleStage - 2);
  if (state.novaFlash > 0) drawNova(painter, state);
  drawShip(painter, state);
  if (state.shieldHits > 0) drawShield(painter, state, pack);
  drawGemTransfer(painter, state);
  painter.restore();

  if (state.warpTimer > 0) {
    const veil = pack.look === 'pink' ? 'rgba(255,80,160,0.16)' : pack.look === 'festive' ? 'rgba(80,160,255,0.14)' : pack.look === 'dark' ? 'rgba(40,0,0,0.22)' : 'rgba(70, 120, 255, 0.16)';
    painter.fillRect(0, 0, w, h, veil);
  }
  if (state.shatterWarn > 0) {
    painter.fillRect(0, 0, w, h, `rgba(255, 176, 64, ${0.22 * Math.min(1, state.shatterWarn / 0.7)})`);
  }
  if (state.flash > 0) {
    if (!reduced) painter.fillRect(0, 0, w, h, rgba('#FFFFFF', Math.min(0.28, state.flash * 0.55)));
  }
  if (state.hitFlash > 0) {
    const strength = Math.min(reduced ? 0.09 : 0.24, state.hitFlash * 0.75);
    drawDamageEdge(painter, w, h, strength);
    if (!reduced) painter.strokeCircle(state.shipX, state.shipY, 28 + (0.32 - Math.min(0.32, state.hitFlash)) * 24,
      rgba('#FF6278', strength * 2), 2);
  } else if (state.mode === 'playing' && state.lives === 1) {
    drawDamageEdge(painter, w, h, reduced ? 0.055 : 0.075 + Math.sin(state.time * 3) * 0.025);
  }

  painter.fillVerticalGradient(0, 0, w, Math.min(140, h * 0.2), [
    'rgba(5,8,16,0.72)',
    'rgba(5,8,16,0)',
  ]);
  if (state.finaleDark) {
    painter.fillRect(0, 0, w, h, 'rgba(0,0,0,0.86)');
    // In the dark the pilot flies by their own light: their ship, their shots, a lit laser,
    // and Vera's glow. Her shots stay dim.
    painter.save();
    if (shake.x !== 0 || shake.y !== 0) painter.translate(shake.x, shake.y);
    drawShots(painter, state, pack);
    if (state.laserTimer > 0) drawLaser(painter, state);
    drawShip(painter, state);
    if (state.shieldHits > 0) drawShield(painter, state, pack);
    if (state.boss) painter.fillCircle(state.boss.x, state.boss.y, 22, 'rgba(180, 40, 255, 0.9)');
    drawGemTransfer(painter, state);
    painter.restore();
  }
}

/** A soft perimeter warning leaves the central playfield and projectiles readable. */
function drawDamageEdge(painter: Painter, w: number, h: number, strength: number): void {
  const width = Math.min(19, w * 0.06);
  const height = Math.min(20, h * 0.04);
  for (let i = 0; i < 3; i++) {
    const a = rgba('#FF3355', strength * (1 - i / 4));
    const x = i * width / 3;
    const y = i * height / 3;
    painter.fillRect(x, y, width / 3, Math.max(0, h - y * 2), a);
    painter.fillRect(w - x - width / 3, y, width / 3, Math.max(0, h - y * 2), a);
    painter.fillRect(x, y, Math.max(0, w - 2 * x), height / 3, a);
    painter.fillRect(x, h - y - height / 3, Math.max(0, w - 2 * x), height / 3, a);
  }
}

/** A pilot takes their power back: the gem's light leaves Vera's ship and flies into the player's. */
function drawGemTransfer(painter: Painter, state: GameState): void {
  const gem = state.finaleTransferGem;
  const boss = state.boss;
  if (gem < 0 || !boss) return;
  const t = state.finaleTransfer;
  const color = FINALE_POWERS[gem]?.color ?? '#FFFFFF';
  const [ox, oy] = prismGemOffset(gem);
  // The same bob the painted Engine uses, so the light starts in its socket.
  const sx = boss.x + ox;
  const sy = boss.y + Math.sin(state.time * 1.6) * 3 + oy;
  if (t < GEM_LIFT) {
    const f = t / GEM_LIFT;
    painter.fillCircle(sx, sy, 7 + f * 9, rgba(color, 0.25 + f * 0.35));
    painter.fillCircle(sx, sy, 3 + f * 3, rgba('#FFFFFF', 0.55 + f * 0.45));
    return;
  }
  const tx = state.shipX;
  const ty = state.shipY;
  const fly = (t - GEM_LIFT) / GEM_FLIGHT;
  if (fly < 1) {
    const dx = tx - sx;
    const dy = ty - sy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // A gentle arc, so it reads as light leaving her rather than a shot.
    const at = (e: number): [number, number] => {
      const bend = Math.sin(e * Math.PI) * 36;
      return [sx + dx * e + nx * bend, sy + dy * e + ny * bend];
    };
    const ease = fly * fly * (3 - 2 * fly);
    const [hx, hy] = at(ease);
    painter.fillPolygon(
      [
        [sx + nx * 1.5, sy + ny * 1.5],
        [hx + nx * 3, hy + ny * 3],
        [hx - nx * 3, hy - ny * 3],
        [sx - nx * 1.5, sy - ny * 1.5],
      ],
      rgba(color, 0.22 * (1 - fly)),
    );
    for (let i = 6; i >= 1; i -= 1) {
      const [px, py] = at(Math.max(0, ease - i * 0.035));
      painter.fillCircle(px, py, 6 - i * 0.6, rgba(color, 0.5 - i * 0.07));
    }
    painter.fillCircle(hx, hy, 11, rgba(color, 0.45));
    painter.fillCircle(hx, hy, 5, rgba('#FFFFFF', 0.95));
    return;
  }
  // It lands: a ring of its colour around the ship.
  const land = Math.min(1, (t - GEM_LIFT - GEM_FLIGHT) / Math.max(0.01, GEM_TRANSFER - GEM_LIFT - GEM_FLIGHT));
  painter.strokeCircle(tx, ty, 14 + land * 32, rgba(color, 0.9 * (1 - land)), 3);
  painter.fillCircle(tx, ty, 18, rgba(color, 0.25 * (1 - land)));
}

/** The pilot's missiles and shots, with returning pilots' shots and the Red Nova in their faction colour. */
function drawShots(painter: Painter, state: GameState, pack: ShipTheme): void {
  for (const missile of state.missiles) drawMissile(painter, missile, pack);
  for (const bullet of state.bullets) {
    if (bullet.veraAssist) {
      painter.save();
      painter.translate(bullet.x, bullet.y);
      painter.rotate(Math.atan2(bullet.vy, bullet.vx) + Math.PI / 2);
      painter.fillPolygon([[0, -8], [4, 1], [0, 6], [-4, 1]], '#123B43');
      painter.fillPolygon([[0, -6], [2.7, 0], [0, 4.5], [-2.7, 0]], '#53E5CF');
      painter.fillCircle(0, -1, 1.55, '#E7FFFA');
      painter.restore();
      continue;
    }
    if (bullet.tint) {
      painter.fillCircle(bullet.x, bullet.y, bullet.r + 2.5, rgba(bullet.tint, 0.35));
      painter.fillCircle(bullet.x, bullet.y, bullet.r * 0.7, bullet.tint);
      continue;
    }
    drawBullet(painter, bullet, pack);
  }
}

function drawHangar(painter: Painter, state: GameState): void {
  const { width: w, height: h } = state;
  const section = state.breakoutBoss ? 3 : state.campaignWave;
  painter.fillRect(0, 0, w, h, section >= 3 ? '#101820' : '#070B12');
  painter.fillRect(0, 0, section === 2 ? 18 : 34, h, '#243044');
  painter.fillRect(w - (section === 2 ? 18 : 34), 0, section === 2 ? 18 : 34, h, '#243044');
  painter.fillRect(0, 0, w, 64, '#121820');
  if (section <= 1) {
    for (let i = 0; i < 7; i += 1) {
      painter.fillRect(48 + i * ((w - 96) / 7), 80, 8, h - 100, '#1C2838');
      painter.fillRect(48 + i * ((w - 96) / 7), 80, 8, 10, '#8FE7EA');
    }
  } else if (section === 2) {
    for (let i = 0; i < 9; i += 1) {
      const y = ((i * 90 - state.time * 80) % (h + 40)) - 20;
      painter.fillRect(28, y, w - 56, 6, 'rgba(143, 231, 234, 0.35)');
    }
    painter.fillRect(w * 0.5 - 2, 70, 4, h, 'rgba(255, 196, 92, 0.35)');
  } else {
    painter.fillRect(w * 0.18, 70, w * 0.64, 22, '#8FE7EA');
    painter.fillRect(46, 110, w - 92, h - 150, 'rgba(20, 32, 48, 0.55)');
    painter.fillRect(w * 0.3, h - 90, w * 0.4, 8, '#FFD36A');
  }
}

function drawTide(painter: Painter, state: GameState): void {
  const { width: w, height: h } = state;
  painter.fillRect(0, h * 0.55, w, h * 0.45, 'rgba(8, 70, 90, 0.35)');
  painter.fillRect(0, h * 0.72, w, h * 0.28, 'rgba(6, 40, 60, 0.4)');
  for (let i = 0; i < 3; i += 1) {
    const x = w * (0.18 + i * 0.28);
    painter.fillPolygon(
      [
        [x, 0],
        [x + 28, 0],
        [x - 36, h],
        [x - 64, h],
      ],
      'rgba(190, 240, 255, 0.08)',
    );
  }
  for (let i = 0; i < 5; i += 1) {
    const x = ((i * 73 + state.time * 18) % (w + 40)) - 20;
    const y = h * 0.78 + Math.sin(state.time + i) * 8;
    painter.fillPolygon(
      [
        [x, h],
        [x + 8, y],
        [x + 16, h],
      ],
      'rgba(20, 90, 70, 0.85)',
    );
  }
  for (let i = 0; i < 8; i += 1) {
    const y = ((i * 90 - state.time * 36) % (h + 30)) - 10;
    const x = (i * 47) % w;
    painter.strokeCircle(x, y, 4 + (i % 3), 'rgba(180, 240, 255, 0.35)', 1.2);
  }
}

function drawVera(painter: Painter, state: GameState): void {
  const flick = state.reducedEffects ? 1 : 0.7 + Math.sin(state.time * 34) * 0.3;
  painter.save();
  painter.translate(state.veraX, state.veraY);
  if (!state.reducedEffects && state.bullets.some((shot) => shot.veraAssist && Math.hypot(shot.x - state.veraX, shot.y - state.veraY) < 34)) {
    painter.fillCircle(-15, -14, 6, 'rgba(83,229,207,0.25)');
    painter.fillCircle(15, -14, 6, 'rgba(83,229,207,0.25)');
  }
  painter.rotate(Math.max(-0.35, Math.min(0.35, state.veraVx * 0.004)));
  painter.fillPolygon(
    [
      [-28, 6],
      [-16, -2],
      [-10, 14],
      [-22, 20],
    ],
    '#1C6E86',
  );
  painter.fillPolygon(
    [
      [28, 6],
      [16, -2],
      [10, 14],
      [22, 20],
    ],
    '#1C6E86',
  );
  painter.fillPolygon(
    [
      [0, -26],
      [12, 16],
      [0, 8],
      [-12, 16],
    ],
    '#D7F7FF',
  );
  painter.fillPolygon(
    [
      [0, -14],
      [5, 10],
      [0, 4],
      [-5, 10],
    ],
    '#7EF0FF',
  );
  painter.fillCircle(0, -4, 4.2, '#073044');
  painter.fillCircle(-1.2, -5.2, 1.4, '#E9FBFF');
  painter.fillPolygon(
    [
      [-4, 12],
      [0, 12 + 12 * flick],
      [4, 12],
    ],
    '#7EF0FF',
  );
  painter.fillPolygon(
    [
      [-14, 14],
      [-8, 14],
      [-10, 14 + 8 * flick],
    ],
    '#3EC8E0',
  );
  painter.fillPolygon(
    [
      [14, 14],
      [8, 14],
      [10, 14 + 8 * flick],
    ],
    '#3EC8E0',
  );
  painter.restore();
}

function drawSpace(painter: Painter, state: GameState): void {
  const { width: w, height: h, time } = state;
  const theme = sectorTheme(state.sector);
  const dust = (time * 12) % h;
  painter.fillEllipse(w * 0.2, (h * 0.3 + dust * 0.15) % h, w * 0.46, h * 0.18, theme.nebula);
  painter.fillEllipse(w * 0.72, (h * 0.58 + dust * 0.08) % h, w * 0.38, h * 0.14, theme.dust);
  painter.fillEllipse(w * 0.48, h * 0.82, w * 0.55, h * 0.1, 'rgba(255,255,255,0.04)');
  if (state.sector % 5 === 1) {
    painter.fillEllipse(w * 0.3, h * 0.4, 18, 10, 'rgba(160,140,110,0.35)');
    painter.fillEllipse(w * 0.62, h * 0.66, 28, 14, 'rgba(120,100,80,0.4)');
  }
  const planet = state.sector % 5 === 3 ? '#8A4030' : state.sector % 5 === 4 ? '#3E6A48' : '#6E5A48';
  drawPlanet(painter, w * 0.82, h * 0.18, state.sector % 5 === 3 ? 40 : 26, planet, '#2A2018', true);
  drawPlanet(painter, w * 0.14, h * 0.7, 15, '#31465C', '#1C2A38', false);
}

function drawPlanet(
  painter: Painter,
  x: number,
  y: number,
  radius: number,
  body: string,
  shade: string,
  ring: boolean,
): void {
  if (ring) painter.fillEllipse(x, y, radius * 1.7, radius * 0.28, 'rgba(210, 196, 170, 0.28)');
  painter.fillCircle(x, y, radius, body);
  painter.fillCircle(x - radius * 0.28, y - radius * 0.22, radius * 0.72, shade);
  painter.fillCircle(x - radius * 0.45, y - radius * 0.4, radius * 0.18, 'rgba(255,255,255,0.18)');
}

export interface ShipPose {
  shipId: string;
  blink: boolean;
  flick: number;
  firing: boolean;
  muzzle: number;
  invuln: boolean;
  time: number;
}

/** Still frame of the ship, used by the hangar icons. */
export function idleShipPose(shipId: string): ShipPose {
  return { shipId, blink: false, flick: 1, firing: false, muzzle: 0, invuln: false, time: 0 };
}

/** The in-game ship, drawn around the current origin. */
export function paintShipSprite(painter: Painter, pose: ShipPose): void {
  const paint = shipStyle(pose.shipId);
  const look = shipTheme(pose.shipId).look;
  const { blink, flick } = pose;
  if (look !== 'classic' && paintPremiumShip(painter, pose)) return;
  if (look === 'classic' && paintScoreShip(painter, pose)) return;
  if (look === 'festive') {
    drawGingerbread(painter, blink, flick);
    return;
  }
  if (look === 'dark') {
    drawMenacing(painter, blink, pose.firing, pose.time);
    return;
  }
  if (blink) {
    painter.fillCircle(0, 2, 22, 'rgba(126,240,255,0.12)');
  }
  painter.fillEllipse(0, 18, 16, 10, 'rgba(255, 140, 40, 0.35)');
  painter.fillPolygon(
    [
      [-26, 8],
      [-12, 2],
      [-8, 16],
      [-18, 18],
    ],
    paint.wing,
  );
  painter.fillPolygon(
    [
      [26, 8],
      [12, 2],
      [8, 16],
      [18, 18],
    ],
    paint.wing,
  );
  painter.fillPolygon(
    [
      [0, -24],
      [13, 16],
      [0, 10],
      [-13, 16],
    ],
    blink ? 'rgba(217,251,255,0.35)' : paint.hull,
  );
  painter.fillPolygon(
    [
      [0, -16],
      [6, 12],
      [0, 7],
      [-6, 12],
    ],
    blink ? 'rgba(126,240,255,0.35)' : paint.core,
  );
  painter.fillPolygon(
    [
      [-7, 6],
      [-2, 8],
      [-2, 14],
      [-8, 12],
    ],
    '#0E3E66',
  );
  painter.fillPolygon(
    [
      [7, 6],
      [2, 8],
      [2, 14],
      [8, 12],
    ],
    '#0E3E66',
  );
  painter.fillCircle(-20, 10, 2.2, paint.accent);
  painter.fillCircle(20, 10, 2.2, paint.accent);
  if (look === 'pink') {
    drawBow(painter, -28, 6, 1);
    drawBow(painter, 28, 6, -1);
  }
  painter.fillCircle(0, -2, 4.2, '#072033');
  painter.fillCircle(-1.2, -3.4, 1.5, 'rgba(184,246,255,0.95)');

  const length = (pose.firing ? 24 : 13) * flick;
  painter.fillPolygon(
    [
      [-5, 14],
      [0, 14 + length],
      [5, 14],
    ],
    pose.firing ? '#FFD36A' : '#FF8A3D',
  );
  painter.fillPolygon(
    [
      [-2.4, 14],
      [0, 14 + length * 0.62],
      [2.4, 14],
    ],
    '#FFF6D8',
  );
  if (pose.muzzle > 0) {
    painter.fillCircle(0, -26, 8, 'rgba(231,251,255,0.85)');
  }
  if (pose.invuln) {
    painter.strokeCircle(0, 0, 30, 'rgba(154,246,255,0.75)', 1.5);
  }
}

function drawShip(painter: Painter, state: GameState): void {
  const calm = !!state.reducedEffects || prefersReducedMotion();
  const blink = !calm && state.invuln > 0 && Math.sin(state.invuln * 28) < 0;
  const idle = state.mode === 'ready';
  const flick = calm ? 1 : 0.72 + Math.sin(state.time * (idle ? 18 : 42)) * 0.28;
  // Streak trail: looks only, painted under the hull, on every ship and in every mode.
  if (state.trailId && state.mode !== 'over') paintStateTrail(painter, state, calm);
  painter.save();
  painter.translate(state.shipX, state.shipY + (idle ? menuShipBob(state.time, calm) : 0));
  if (state.laserTimer > 0) painter.rotate(state.laserAngle + Math.PI / 2);
  paintShipSprite(painter, {
    shipId: state.shipId,
    blink,
    flick,
    firing: state.firing,
    muzzle: state.muzzle,
    invuln: state.invuln > 0,
    time: state.time,
  });
  painter.restore();
}

function drawBow(painter: Painter, x: number, y: number, side: number): void {
  painter.fillCircle(x - side * 4.2, y, 4.6, '#FF4FA3');
  painter.fillCircle(x + side * 4.2, y, 4.6, '#FF7AB8');
  painter.fillCircle(x, y, 2.4, '#FFF0F7');
  painter.fillPolygon(
    [
      [x, y + 1],
      [x - side * 5, y + 8],
      [x - side * 1.5, y + 3],
    ],
    '#FF4FA3',
  );
  painter.fillPolygon(
    [
      [x, y + 1],
      [x + side * 5, y + 8],
      [x + side * 1.5, y + 3],
    ],
    '#FFB3D9',
  );
}

function drawGingerbread(painter: Painter, blink: boolean, flick = 1): void {
  const wall = blink ? 'rgba(196,138,85,0.4)' : '#C48A55';
  const roof = blink ? 'rgba(122,72,40,0.4)' : '#7A4828';
  painter.fillPolygon(
    [
      [0, -28],
      [20, -6],
      [-20, -6],
    ],
    roof,
  );
  painter.fillPolygon(
    [
      [0, -24],
      [14, -8],
      [-14, -8],
    ],
    '#FFF8F0',
  );
  painter.fillRoundRect(-16, -6, 32, 24, 3, wall);
  painter.fillRect(-5, 4, 10, 14, '#6A3018');
  painter.fillRect(-12, -1, 7, 7, '#FFF8F0');
  painter.fillRect(5, -1, 7, 7, '#FFF8F0');
  painter.fillCircle(-10, -16, 2.6, '#E23B3B');
  painter.fillCircle(0, -18, 2.6, '#2F9E4F');
  painter.fillCircle(10, -16, 2.6, '#F0C040');
  painter.fillCircle(-14, 2, 2.2, '#E23B3B');
  painter.fillCircle(14, 2, 2.2, '#2F9E4F');
  painter.fillPolygon(
    [
      [-4, 16],
      [0, 16 + 12 * flick],
      [4, 16],
    ],
    '#FFE08A',
  );
}

function drawMenacing(painter: Painter, blink: boolean, firing: boolean, time: number): void {
  const hull = blink ? 'rgba(20,20,24,0.45)' : '#141418';
  painter.fillPolygon(
    [
      [-30, 10],
      [-16, -2],
      [-6, 14],
      [-22, 20],
      [-32, 16],
    ],
    '#0A0A0C',
  );
  painter.fillPolygon(
    [
      [30, 10],
      [16, -2],
      [6, 14],
      [22, 20],
      [32, 16],
    ],
    '#0A0A0C',
  );
  painter.fillPolygon(
    [
      [0, -28],
      [14, 18],
      [0, 8],
      [-14, 18],
    ],
    hull,
  );
  painter.fillPolygon(
    [
      [0, -18],
      [5, 12],
      [0, 4],
      [-5, 12],
    ],
    '#E10600',
  );
  painter.fillRect(-8, -2, 16, 2.2, '#FF2020');
  painter.fillCircle(-22, 12, 1.8, '#E10600');
  painter.fillCircle(22, 12, 1.8, '#E10600');
  const flick = 0.72 + Math.sin(time * 42) * 0.28;
  const length = (firing ? 24 : 13) * flick;
  painter.fillPolygon(
    [
      [-4, 16],
      [0, 16 + length],
      [4, 16],
    ],
    '#8E0000',
  );
}

function drawBullet(
  painter: Painter,
  bullet: { id: number; x: number; y: number; vx: number; vy: number },
  pack: ShipTheme,
): void {
  const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
  const ux = bullet.vx / speed;
  const uy = bullet.vy / speed;
  const px = -uy;
  const py = ux;
  const color = pack.bullets[Math.abs(bullet.id) % 2];
  painter.fillPolygon(
    [
      [bullet.x + px * 2.2, bullet.y + py * 2.2],
      [bullet.x - px * 2.2, bullet.y - py * 2.2],
      [bullet.x - ux * 14 - px * 1.2, bullet.y - uy * 14 - py * 1.2],
      [bullet.x - ux * 14 + px * 1.2, bullet.y - uy * 14 + py * 1.2],
    ],
    color,
  );
  painter.fillCircle(bullet.x, bullet.y, 9, pack.bulletGlow);
  painter.fillCircle(bullet.x, bullet.y, 4.2, color);
}

function drawHealth(painter: Painter, enemy: Enemy): void {
  if (enemy.maxHp <= 1) return;
  const width = Math.max(22, enemy.r * 1.7);
  const x = enemy.x - width / 2;
  const y = enemy.y - enemy.r - 12;
  const ratio = clamp01(enemy.hp / enemy.maxHp);
  painter.fillRoundRect(x, y, width, 5, 2, 'rgba(5,8,16,0.75)');
  const color = ratio > 0.55 ? '#7DFFB2' : ratio > 0.28 ? '#FFD36A' : '#FF5D7A';
  if (ratio > 0) painter.fillRoundRect(x, y, Math.max(3, width * ratio), 5, 2, color);
}

export function pickupBob(time: number, spin: number): number {
  return Math.sin(time * 4 + spin) * 2;
}

export function worldShake(state: { time: number; shake: number }, reduced = false): { x: number; y: number } {
  if (reduced || state.shake <= 0) return { x: 0, y: 0 };
  return {
    x: Math.sin(state.time * 55) * state.shake * 7,
    y: Math.cos(state.time * 63) * state.shake * 5,
  };
}

// One visible supply box gets a halo before the first empty magazine. No extra drops.
export function nearestRefill(state: GameState): Pickup | null {
  if (state.mode !== 'playing' || state.runKind !== 'endless' || state.run.daily || state.ammo > 30) return null;
  let nearest: Pickup | null = null;
  let distance = Infinity;
  for (const pickup of state.pickups) {
    if (pickup.kind !== 'ammo' || pickup.y < 12 || pickup.y > state.height - 12 || pickup.x < 0 || pickup.x > state.width) continue;
    const d = (pickup.x - state.shipX) ** 2 + (pickup.y - state.shipY) ** 2;
    if (d < distance) {
      nearest = pickup;
      distance = d;
    }
  }
  return nearest;
}

function drawPickup(painter: Painter, pickup: Pickup, time: number, highlight: boolean): void {
  // Ability pickups are the same AbilityGlyph as the HUD slots, placed by ArenaPickups.
  if (pickup.kind !== 'ammo') return;
  painter.save();
  painter.translate(pickup.x, pickup.y);
  const bob = pickupBob(time, pickup.spin);
  painter.translate(0, bob);
  if (highlight) {
    const pulse = prefersReducedMotion() ? 0.5 : (Math.sin(time * 5) + 1) / 2;
    painter.strokeCircle(0, 0, 28 + pulse * 6, rgba('#FFD36A', 0.95 - pulse * 0.45), 2.5);
  }
  drawAmmoIcon(painter, pickup.amount);
  painter.restore();
}

/** A supply canister: lit metal body, dark end caps with amber running lights, the count on a label. */
function drawAmmoIcon(painter: Painter, amount: number): void {
  painter.fillCircle(0, 0, 27, 'rgba(255, 196, 92, 0.13)');
  painter.fillRoundRect(-19, -14, 38, 28, 7, '#1C2632');
  painter.fillRoundRect(-19, -14, 38, 12, 7, '#3A4A5C');
  painter.fillRoundRect(-16, -12, 32, 4, 2, 'rgba(200, 236, 255, 0.32)');
  painter.fillRoundRect(-19, 6, 38, 8, 5, '#141C25');
  painter.fillRoundRect(-23, -12, 7, 24, 2, '#0E141A');
  painter.fillRoundRect(16, -12, 7, 24, 2, '#0E141A');
  for (const x of [-22, 17]) {
    painter.fillRect(x, -8, 5, 2, '#FFD36A');
    painter.fillRect(x, 6, 5, 2, '#FFD36A');
  }
  painter.fillRoundRect(-13, -8, 26, 16, 3, '#09111A');
  painter.strokePolygon(
    [
      [-13, -8],
      [13, -8],
      [13, 8],
      [-13, 8],
    ],
    'rgba(255, 211, 106, 0.85)',
    1.2,
  );
  drawDigits(painter, String(amount), 0, 0.5, amount >= 100 ? 2 : 2.3, '#FFE7A0');
}

function drawBomb(painter: Painter, bomb: { x: number; y: number; age: number; pulse: number }, pack: ShipTheme): void {
  const secondsLeft = Math.max(1, 3 - Math.floor(bomb.age));
  const scale = 1 + bomb.pulse * 0.28;
  painter.save();
  painter.translate(bomb.x, bomb.y);
  if (pack.look === 'festive') {
    painter.fillRoundRect(-10, -8, 20, 16, 2, '#C43B3B');
    painter.fillRect(-2, -8, 4, 16, '#FFE08A');
    painter.fillRect(-10, -2, 20, 4, '#FFE08A');
    painter.fillCircle(0, -12, 3, '#2F9E4F');
  } else if (pack.look === 'pink') {
    painter.fillCircle(0, 2, 11 * scale, pack.bomb.body);
    painter.fillCircle(-4, -2, 3.2, '#FF4FA3');
    painter.fillCircle(4, -2, 3.2, '#FFB3D9');
    painter.fillCircle(0, -1, 2, '#FFF0F7');
    painter.fillRect(-1, -14, 2, 10, pack.bomb.fuse);
    painter.fillCircle(0, -15, 2.4, pack.bomb.hot);
  } else if (pack.look === 'dark') {
    painter.fillCircle(0, 2, 11, '#101014');
    painter.strokeCircle(0, 2, 11, '#E10600', 1.6);
    painter.fillRect(-1, -12, 2, 10, '#4A0008');
    painter.fillCircle(0, -13, 2.4, '#FF2020');
  } else {
    painter.fillCircle(0, 0, 16 * scale, 'rgba(255,140,40,0.28)');
    painter.fillCircle(0, 0, 9, pack.bomb.body);
    painter.fillCircle(0, 0, 4, pack.bomb.band);
  }
  drawDigits(painter, String(secondsLeft), 0, 18, 2.1, pack.bomb.band);
  painter.restore();
}

function drawMushroomCloud(painter: Painter, scale: number, time: number): void {
  const sway = Math.sin(time * 6) * 0.6 * scale;
  painter.fillPolygon(
    [
      [-2.4 * scale, 9 * scale],
      [2.2 * scale, 9 * scale],
      [4.4 * scale + sway, -1 * scale],
      [-4.6 * scale + sway, -1 * scale],
    ],
    '#4A382F',
  );
  painter.fillPolygon(
    [
      [-1.1 * scale, 8 * scale],
      [1.2 * scale, 8 * scale],
      [1.8 * scale + sway * 0.4, 0],
      [-1.5 * scale + sway * 0.4, 0],
    ],
    '#E26A28',
  );
  painter.fillEllipse(sway, -1.5 * scale, 10.5 * scale, 3.6 * scale, '#3A241C');
  painter.fillCircle(-6.2 * scale + sway, -4.2 * scale, 5 * scale, '#5C3428');
  painter.fillCircle(6.4 * scale + sway, -3.6 * scale, 4.8 * scale, '#7A3A2A');
  painter.fillCircle(sway * 0.3, -7.2 * scale, 6 * scale, '#C44A22');
  painter.fillCircle(-3.2 * scale + sway, -8.4 * scale, 3.8 * scale, '#E07030');
  painter.fillCircle(3 * scale + sway, -9 * scale, 3.1 * scale, '#F09A48');
  painter.fillEllipse(sway * 0.2, -7 * scale, 2.8 * scale, 1.8 * scale, '#FFE4B0');
  painter.fillCircle(-8 * scale + sway, -6 * scale, 2.1 * scale, 'rgba(28,22,20,0.9)');
  painter.fillCircle(8.2 * scale + sway, -5.2 * scale, 1.8 * scale, 'rgba(46,32,28,0.85)');
}

function drawBlast(
  painter: Painter,
  blast: { x: number; y: number; age: number; maxRadius: number },
  pack: ShipTheme,
): void {
  if (pack.look === 'pink') {
    drawGlitter(painter, blast);
    return;
  }
  if (pack.look === 'festive') {
    drawConfetti(painter, blast);
    return;
  }
  if (pack.look === 'dark') {
    drawDarkBlast(painter, blast);
    return;
  }
  const age = blast.age;
  const grow = clamp01(age / 0.5);
  const radius = blast.maxRadius * (1 - (1 - grow) * (1 - grow));
  const fade = clamp01(1 - Math.max(0, age - 0.4) / 1.15);
  const flash = clamp01(1 - age / 0.11);
  const ring = blast.maxRadius * Math.min(1.05, age / 0.38);

  painter.strokeCircle(blast.x, blast.y, Math.max(4, ring), rgba('#FFF0D2', 0.7 * clamp01(1 - age / 0.62)), 3.5);
  painter.strokeCircle(blast.x, blast.y, Math.max(2, ring * 0.86), rgba('#FFB060', 0.35 * clamp01(1 - age / 0.5)), 8);

  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2 + age * 0.8;
    const wobble = 0.7 + Math.sin(age * 11 + i * 1.7) * 0.22;
    const reach = radius * (0.62 + (i % 3) * 0.08);
    painter.fillCircle(
      blast.x + Math.cos(angle) * reach,
      blast.y + Math.sin(angle) * reach * 0.92,
      radius * (0.28 + (i % 2) * 0.08) * wobble,
      rgba(i % 2 === 0 ? '#241816' : '#5A301C', 0.55 * fade),
    );
  }

  painter.fillCircle(blast.x, blast.y, radius * 0.9, rgba('#B43210', 0.4 * fade));
  painter.fillCircle(blast.x, blast.y, radius * 0.58, rgba('#FF6A18', 0.5 * fade));
  painter.fillCircle(blast.x, blast.y, radius * 0.32, rgba('#FFC56A', 0.62 * fade));
  painter.fillCircle(blast.x, blast.y, radius * 0.14, rgba('#FFF8E8', 0.8 * fade));
  if (flash > 0) painter.fillCircle(blast.x, blast.y, radius * 0.45 + 24, rgba('#FFFFFF', 0.72 * flash));

  if (age > 0.28) {
    const rise = (age - 0.28) * 120;
    painter.save();
    painter.translate(blast.x, blast.y - radius * 0.15 - rise);
    drawMushroomCloud(painter, Math.max(1.8, radius / 56), age);
    painter.restore();
  }
}

function drawGlitter(painter: Painter, blast: { x: number; y: number; age: number; maxRadius: number }): void {
  const fade = clamp01(1 - blast.age / 1.4);
  for (let i = 0; i < 28; i += 1) {
    const angle = (i / 28) * Math.PI * 2 + blast.age;
    const reach = blast.maxRadius * (0.2 + (i % 5) * 0.14) * clamp01(blast.age / 0.35);
    const color = i % 3 === 0 ? '#FF4FA3' : i % 3 === 1 ? '#FFB3D9' : '#F4E8FF';
    painter.fillCircle(blast.x + Math.cos(angle) * reach, blast.y + Math.sin(angle) * reach, 2 + (i % 4), rgba(color, 0.85 * fade));
  }
  painter.fillCircle(blast.x, blast.y, 18 * fade, rgba('#FFF0F8', 0.7 * fade));
}

function drawConfetti(painter: Painter, blast: { x: number; y: number; age: number; maxRadius: number }): void {
  const fade = clamp01(1 - blast.age / 1.4);
  const colors = ['#E23B3B', '#2F9E4F', '#F0C040', '#FFF8F0', '#7EC8FF'];
  for (let i = 0; i < 26; i += 1) {
    const angle = (i / 26) * Math.PI * 2;
    const reach = blast.maxRadius * (0.25 + (i % 4) * 0.12) * clamp01(blast.age / 0.4);
    painter.save();
    painter.translate(blast.x + Math.cos(angle) * reach, blast.y + Math.sin(angle) * reach);
    painter.rotate(angle + blast.age * 3);
    if (i % 2 === 0) painter.fillRect(-3, -3, 6, 6, rgba(colors[i % colors.length], fade));
    else painter.fillCircle(0, 0, 3.2, rgba('#FFF8F0', fade));
    painter.restore();
  }
}

function drawDarkBlast(painter: Painter, blast: { x: number; y: number; age: number; maxRadius: number }): void {
  const fade = clamp01(1 - blast.age / 1.3);
  const radius = blast.maxRadius * clamp01(blast.age / 0.45);
  painter.fillCircle(blast.x, blast.y, radius * 0.7, rgba('#0A0A0C', 0.55 * fade));
  painter.fillCircle(blast.x, blast.y, radius * 0.28, rgba('#E10600', 0.7 * fade));
  painter.fillCircle(blast.x, blast.y, radius * 0.1, rgba('#FFD0D0', 0.8 * fade));
}

function drawLaser(painter: Painter, state: GameState): void {
  const pack = shipTheme(state.shipId);
  if (pack.look === 'festive') {
    drawCandyCane(painter, state, pack);
    return;
  }
  const nose = beamNose(state);
  const angle = state.laserAngle;
  const length = laserLength(state.width, state.height);
  const flicker = 0.78 + Math.sin(state.time * 54) * 0.14 + Math.sin(state.time * 97) * 0.08;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const px = -dy;
  const py = dx;
  const tipX = nose.x + dx * length;
  const tipY = nose.y + dy * length;
  const band = (half: number, color: string, pinch = LASER_PINCH) => {
    painter.fillPolygon(
      [
        [nose.x + px * half, nose.y + py * half],
        [nose.x - px * half, nose.y - py * half],
        [tipX - px * half * pinch, tipY - py * half * pinch],
        [tipX + px * half * pinch, tipY + py * half * pinch],
      ],
      color,
    );
  };
  const shimmer = Math.sin(state.time * 36) * 1.6;
  band(15 * flicker, pack.laser.glow);
  band(9 * flicker, pack.laser.body);
  painter.save();
  painter.translate(px * shimmer, py * shimmer);
  band(6.4 * flicker, pack.laser.body, 0.55);
  painter.restore();
  band(3.1 * flicker, pack.laser.core, 0.4);
  band(1.35, pack.laser.hot, 0.28);

  const steps = 9;
  for (let i = 1; i <= steps; i += 1) {
    const along = (i / steps) * Math.min(length, 460);
    const wave = Math.sin(state.time * 22 + i * 1.4) * (2.4 + (i % 3));
    const side = i % 2 === 0 ? 1 : -1;
    const x = nose.x + dx * along + px * wave * side;
    const y = nose.y + dy * along + py * wave * side;
    painter.fillCircle(x, y, 2.4 + (i % 3) * 0.7, i % 2 === 0 ? pack.laser.spark : pack.laser.core);
  }

  painter.fillCircle(nose.x, nose.y, 16 * flicker, pack.laser.glow);
  painter.fillCircle(nose.x, nose.y, 9 * flicker, pack.laser.core);
  painter.fillCircle(nose.x, nose.y, 4.2, pack.laser.hot);

  for (const enemy of state.enemies) {
    const distance = pointLineDistance(enemy.x, enemy.y, nose.x, nose.y, tipX, tipY);
    if (distance > enemy.r + 10) continue;
    const glow = 0.65 + Math.sin(state.time * 40 + enemy.id) * 0.35;
    painter.fillCircle(enemy.x, enemy.y, enemy.r * 0.55, rgba('#2A120C', 0.45));
    painter.fillCircle(enemy.x, enemy.y, 7 * glow, 'rgba(255,220,150,0.85)');
    painter.fillCircle(enemy.x + px * 6, enemy.y + py * 6, 2.2, '#FFF8E8');
  }
}

function pointLineDistance(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

type SectorLook = 'plain' | 'rose' | 'dark';

function sectorLook(state: GameState): SectorLook {
  if (state.campaignStage === 'breakout' || state.campaignStage === 'shatter' || state.campaignStage === 'finale') return 'plain';
  if (state.campaignSector === 1) return 'rose';
  if (state.campaignSector === 5) return 'dark';
  return 'plain';
}

/** Painted grunt for this sector and shape. Returns false until its sprite has loaded. */
function drawEnemyArt(painter: Painter, enemy: Enemy, sector: number): boolean {
  if (!painter.drawImage) return false;
  const id = enemyArtId(sector, enemy.shape);
  if (!id) return false;
  const [aw, ah] = ENEMY_ART_SIZE[id];
  const scale = ENEMY_DRAW_SIZE[id] / Math.max(aw, ah);
  const w = aw * scale;
  const h = ah * scale;
  return painter.drawImage(enemyArtKey(id), enemy.x - w / 2, enemy.y - h / 2, w, h);
}

function drawEnemy(painter: Painter, enemy: Enemy, comet: boolean, look: SectorLook = 'plain', artSector: number | null = null): void {
  if (enemy.shape === 'turret') {
    drawTurret(painter, enemy);
    return;
  }
  if (artSector != null && drawEnemyArt(painter, enemy, artSector)) return;
  if (look === 'rose') {
    drawRoseEnemy(painter, enemy);
    return;
  }
  if (look === 'dark') {
    drawDarkEnemy(painter, enemy);
    return;
  }
  painter.save();
  if (enemy.shape === 'cruiser') drawCruiser(painter, enemy);
  else if (enemy.shape === 'rock') {
    if (comet) drawCometTail(painter, enemy);
    drawRock(painter, enemy);
  }
  else if (enemy.shape === 'dart') drawDart(painter, enemy);
  else if (enemy.shape === 'battleship') drawBattleship(painter, enemy);
  else if (enemy.shape === 'carrier') drawCarrier(painter, enemy);
  else if (enemy.shape === 'weaver') drawWeaver(painter, enemy);
  else if (enemy.shape === 'mine') drawMine(painter, enemy);
  else if (enemy.shape === 'lance') drawLance(painter, enemy);
  else if (enemy.shape === 'robot') drawRobot(painter, enemy);
  else drawSaucer(painter, enemy);
  painter.restore();
}

function drawRoseEnemy(painter: Painter, enemy: Enemy): void {
  painter.save();
  painter.translate(enemy.x, enemy.y);
  const r = enemy.r;
  painter.rotate(Math.sin(enemy.phase + enemy.x * 0.01) * 0.10);
  if (enemy.shape === 'cruiser') {
    painter.fillPolygon([[0, r * 1.1], [r * 0.85, -r * 0.2], [r * 0.4, -r], [0, -r * 0.55], [-r * 0.4, -r], [-r * 0.85, -r * 0.2]], '#FF4FA3');
    painter.fillPolygon([[0, r * 0.55], [r * 0.28, -r * 0.15], [0, -r * 0.35], [-r * 0.28, -r * 0.15]], '#FFE4F4');
    painter.fillPolygon([[0,r*1.1],[r*0.85,-r*0.2],[r*0.4,-r],[r*0.25,-r*0.1]], '#8C2F80');
    painter.fillCircle(0,r*0.25,r*0.12,'#FFDFF7');
    drawBow(painter, -r * 0.7, r * 0.45, 1);
    drawBow(painter, r * 0.7, r * 0.45, -1);
  } else if (enemy.shape === 'dart') {
    painter.fillPolygon([[0, r * 1.4], [r * 0.7, -r * 0.8], [0, -r * 0.2], [-r * 0.7, -r * 0.8]], '#FF7AB8');
    painter.fillPolygon([[0,r*1.4],[r*0.7,-r*0.8],[r*0.32,-r*0.15]], '#8C2F80');
    painter.fillCircle(0, r * 0.15, 3, '#C43BFF');
    drawBow(painter, r * 0.15, r * 0.7, -1);
  } else {
    painter.fillEllipse(0, 4, r * 0.99, r * 0.61, '#351D43');
    painter.fillEllipse(0, 4, r * 0.95, r * 0.55, '#FF4FA3');
    painter.fillEllipse(0,r*0.42,r*0.7,r*0.15,'#8C2F80');
    painter.fillEllipse(0, -2, r * 0.45, r * 0.32, '#FFE4F4');
    painter.fillCircle(0, -2, 3.2, '#C43BFF');
    drawBow(painter, r * 0.15, r * 0.35, -1);
  }
  painter.restore();
}

function drawDarkEnemy(painter: Painter, enemy: Enemy): void {
  painter.save();
  painter.translate(enemy.x, enemy.y);
  const r = enemy.r;
  if (enemy.shape === 'robot') {
    painter.fillPolygon([[-r, -r * 0.35], [-r * 0.55, r * 0.85], [r * 0.55, r * 0.85], [r, -r * 0.35], [r * 0.35, -r], [-r * 0.35, -r]], '#141418');
    painter.fillPolygon([[0, r * 0.45], [r * 0.28, -r * 0.15], [0, -r * 0.45], [-r * 0.28, -r * 0.15]], '#E10600');
    painter.fillRect(-r * 0.55, 2, r * 1.1, 3, '#FF2020');
    if (enemy.phase > 0) painter.fillRect(-1.6, r * 0.9, 3.2, r * 3.2, 'rgba(255, 32, 32, 0.85)');
  } else if (enemy.shape === 'carrier') {
    painter.fillPolygon([[0, r * 0.95], [r * 1.2, -r * 0.1], [r * 0.55, -r * 0.55], [-r * 0.55, -r * 0.55], [-r * 1.2, -r * 0.1]], '#0E0E12');
    painter.fillRect(-r * 0.5, r * 0.15, r, 5, '#E10600');
    painter.fillCircle(-r * 0.28, r * 0.32, 2.6, '#FF2020');
    painter.fillCircle(r * 0.28, r * 0.32, 2.6, '#FF2020');
  } else {
    painter.fillPolygon([[-r * 1.15, -8], [-r * 0.45, r], [0, r * 0.35], [r * 0.45, r], [r * 1.15, -8], [0, -r * 0.7]], '#141418');
    painter.fillPolygon([[0, r * 0.45], [r * 0.22, -4], [0, -r * 0.25], [-r * 0.22, -4]], '#E10600');
    painter.fillCircle(-r * 0.55, r * 0.15, 2.4, '#FF2020');
    painter.fillCircle(r * 0.55, r * 0.15, 2.4, '#FF2020');
  }
  painter.restore();
}

function drawRoseBoss(painter: Painter, boss: Boss, time: number): void {
  painter.save();
  painter.translate(boss.x, boss.y);
  const pulse = 1 + Math.sin(time * 3) * 0.03;
  painter.fillPolygon([[-58 * pulse, -12], [-36, 30], [0, 46], [36, 30], [58 * pulse, -12], [24, -34], [-24, -34]], '#FF4FA3');
  painter.fillPolygon([[-22, -2], [0, 24], [22, -2], [10, -18], [-10, -18]], '#FFE4F4');
  painter.fillCircle(0, 8, 7, '#C43BFF');
  drawBow(painter, -40, 18, 1);
  drawBow(painter, 40, 18, -1);
  painter.restore();
}

function drawDarkBoss(painter: Painter, boss: Boss, time: number): void {
  painter.save();
  painter.translate(boss.x, boss.y);
  const pulse = 1 + Math.sin(time * 3) * 0.03;
  painter.fillPolygon([[-64 * pulse, -14], [-42, 36], [0, 50], [42, 36], [64 * pulse, -14], [26, -36], [-26, -36]], '#0A0A0C');
  painter.fillPolygon([[-24, -4], [0, 28], [24, -4], [10, -20], [-10, -20]], '#E10600');
  painter.fillRect(-18, 6, 36, 4, '#FF2020');
  painter.fillCircle(-36, 18, 3.5, '#E10600');
  painter.fillCircle(36, 18, 3.5, '#E10600');
  painter.restore();
}

function drawBattleship(painter: Painter, enemy: Enemy): void {
  painter.save();
  painter.translate(enemy.x, enemy.y);
  painter.fillPolygon(
    [
      [-enemy.r, 6],
      [-enemy.r * 0.7, -enemy.r * 0.55],
      [enemy.r * 0.7, -enemy.r * 0.55],
      [enemy.r, 6],
      [enemy.r * 0.45, enemy.r * 0.55],
      [-enemy.r * 0.45, enemy.r * 0.55],
    ],
    '#4A5564',
  );
  painter.fillRoundRect(-enemy.r * 0.35, -enemy.r * 0.28, enemy.r * 0.7, enemy.r * 0.5, 4, '#D8DEE6');
  painter.fillRect(-enemy.r * 0.7, -2, enemy.r * 1.4, 5, '#8A7344');
  painter.fillCircle(0, -enemy.r * 0.05, 5, '#F2D48A');
  painter.restore();
}

function drawCarrier(painter: Painter, enemy: Enemy): void {
  painter.save();
  painter.translate(enemy.x, enemy.y);
  painter.fillRoundRect(-enemy.r, -enemy.r * 0.38, enemy.r * 2, enemy.r * 0.76, 8, '#5C6A78');
  painter.fillRoundRect(-enemy.r * 0.72, -enemy.r * 0.16, enemy.r * 0.7, enemy.r * 0.34, 3, '#1C2430');
  painter.fillRect(-enemy.r * 0.2, -enemy.r * 0.55, enemy.r * 0.28, enemy.r * 0.7, '#C8D2DC');
  painter.fillCircle(enemy.r * 0.45, 0, 4, '#F0C878');
  painter.restore();
}

function drawBoss(painter: Painter, boss: Boss, tint: string, time: number, look: SectorLook = 'plain'): void {
  if (look === 'rose') {
    drawRoseBoss(painter, boss, time);
    return;
  }
  if (look === 'dark') {
    drawDarkBoss(painter, boss, time);
    return;
  }
  painter.save();
  painter.translate(boss.x, boss.y);
  const pulse = 1 + Math.sin(time * 3) * 0.03;
  // Nose is +Y, toward the player, matching the Rosefall and Umbral vector bosses.
  painter.fillPolygon(
    [
      [-62 * pulse, -10],
      [-40, 34],
      [0, 48],
      [40, 34],
      [62 * pulse, -10],
      [28, -36],
      [-28, -36],
    ],
    '#1B2836',
  );
  painter.fillPolygon(
    [
      [-28, -4],
      [0, 26],
      [28, -4],
      [12, -20],
      [-12, -20],
    ],
    tint,
  );
  painter.fillCircle(0, 0, 8, '#F6FBFF');
  painter.fillCircle(-34, -14, 4, '#FFB089');
  painter.fillCircle(34, -14, 4, '#FFB089');
  painter.restore();
  if (boss.pattern === 1 && boss.beam > 0.25) {
    const angle = Math.PI / 2 + Math.sin(boss.beam) * 1.05;
    const x2 = boss.x + Math.cos(angle) * 900;
    const y2 = boss.y + 20 + Math.sin(angle) * 900;
    painter.fillCircle(boss.x, boss.y + 18, 10, 'rgba(255,70,40,0.8)');
    const steps = 18;
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      painter.fillCircle(boss.x + (x2 - boss.x) * t, boss.y + 20 + (y2 - (boss.y + 20)) * t, 7, 'rgba(255,90,50,0.45)');
    }
  }
}

function drawCandyCane(painter: Painter, state: GameState, pack: ShipTheme): void {
  const nose = beamNose(state);
  const angle = state.laserAngle;
  const length = laserLength(state.width, state.height);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const px = -dy;
  const py = dx;
  const tipX = nose.x + dx * length;
  const tipY = nose.y + dy * length;
  const place = (along: number, side: number): [number, number] => [nose.x + dx * along + px * side, nose.y + dy * along + py * side];
  painter.fillPolygon(
    candyGlowQuad(length).map(([along, side]) => place(along, side)),
    pack.laser.glow,
  );
  for (const stripe of candyQuads(length, state.time, pack.laser.body, pack.laser.core)) {
    painter.fillPolygon(
      stripe.corners.map(([along, side]) => place(along, side)),
      stripe.color,
    );
  }
  painter.fillCircle(nose.x, nose.y, 14, pack.laser.glow);
  painter.fillCircle(nose.x, nose.y, 6, pack.laser.hot);

  for (const enemy of state.enemies) {
    const distance = pointLineDistance(enemy.x, enemy.y, nose.x, nose.y, tipX, tipY);
    if (distance > enemy.r + 10) continue;
    const glow = 0.65 + Math.sin(state.time * 40 + enemy.id) * 0.35;
    painter.fillCircle(enemy.x, enemy.y, enemy.r * 0.55, rgba('#2A120C', 0.45));
    painter.fillCircle(enemy.x, enemy.y, 7 * glow, 'rgba(255,220,150,0.85)');
    painter.fillCircle(enemy.x + px * 6, enemy.y + py * 6, 2.2, '#FFF8E8');
  }
}

function drawShield(painter: Painter, state: GameState, pack: ShipTheme): void {
  const flicker = 0.72 + Math.sin(state.time * 8) * 0.18;
  const outer = hexPoints(state.shipX, state.shipY, 42);
  const inner = hexPoints(state.shipX, state.shipY, 33);
  painter.strokePolygon(outer, rgba(pack.shield.neon, 0.34 * flicker), 11);
  painter.strokePolygon(outer, rgba(pack.shield.neon, flicker), 2.6);
  painter.strokePolygon(inner, rgba(pack.shield.hot, 0.92 * flicker), 1.8);
}

function drawTripwire(painter: Painter, state: GameState, wire: GameState['tripwires'][number]): void {
  const span = wireSpan(state.width, wire.side);
  painter.fillRect(span.x, wire.y - WIRE_THICKNESS / 2, span.w, WIRE_THICKNESS, WIRE_COLOR);
  // Endpoint housings and chevrons follow the real hazard span, never imply an extra hit area.
  for (const x of [span.x + 4, span.x + span.w - 4]) {
    painter.fillRoundRect(x - 4, wire.y - 5, 8, 10, 2, '#252B3C');
    painter.fillRect(x - 2, wire.y - 3, 4, 6, '#FFE8B9');
  }
  for (let x = span.x + 20; x < span.x + span.w - 12; x += 24) {
    painter.fillPolygon([[x - 3, wire.y - 2], [x + 2, wire.y], [x - 3, wire.y + 2]], '#FFF4C7');
  }
}

function drawHangarDoor(painter: Painter, state: GameState): void {
  const boss = state.boss;
  if (!boss) return;
  const y = boss.y;
  const w = state.width;
  painter.fillRect(0, y, w, 78, '#8EA0B2');
  painter.fillRect(0, y, w, 8, '#F4FBFF');
  painter.fillRect(0, y + 70, w, 8, '#E2B34A');
  for (let i = 0; i < 5; i += 1) {
    const x = 18 + i * ((w - 36) / 5);
    painter.fillRect(x, y + 16, 8, 44, '#243140');
  }
  painter.fillRect(w / 2 - 28, y + 24, 56, 30, '#E23B3B');
  painter.fillRect(w / 2 - 8, y + 32, 16, 14, '#F6E27A');
}

function drawWeaver(painter: Painter, enemy: Enemy): void {
  painter.save();
  painter.translate(enemy.x, enemy.y);
  painter.rotate(Math.sin(enemy.phase) * 0.4);
  painter.fillPolygon(
    [
      [-enemy.r * 1.3, -4],
      [-enemy.r * 0.2, enemy.r],
      [enemy.r * 0.2, enemy.r * 0.2],
      [enemy.r * 1.3, -4],
      [0, -enemy.r * 0.7],
    ],
    '#7EE0C8',
  );
  painter.fillCircle(0, 0, 3, '#08302A');
  painter.restore();
}

function drawMine(painter: Painter, enemy: Enemy): void {
  painter.save();
  painter.translate(enemy.x, enemy.y);
  painter.rotate(enemy.rot);
  painter.fillCircle(0, 0, enemy.r * 0.72, '#F0C040');
  painter.fillRect(-enemy.r, -2, enemy.r * 2, 4, '#8A5A12');
  painter.fillRect(-2, -enemy.r, 4, enemy.r * 2, '#8A5A12');
  painter.fillCircle(0, 0, 3, '#2A1A08');
  painter.restore();
}

function drawLance(painter: Painter, enemy: Enemy): void {
  painter.save();
  painter.translate(enemy.x, enemy.y);
  const stretch = enemy.vy > 180 ? 1.8 : 1;
  painter.fillPolygon(
    [
      [0, enemy.r * 1.6 * stretch],
      [enemy.r * 0.45, -enemy.r],
      [0, -enemy.r * 0.45],
      [-enemy.r * 0.45, -enemy.r],
    ],
    '#F27B6A',
  );
  painter.fillCircle(0, 0, 2.4, '#FFF1EA');
  painter.restore();
}

/** Azhurel wall turret: a gunmetal mount with hazard trim and a red eye that glows before a burst. */
function drawTurret(painter: Painter, enemy: Enemy): void {
  const r = enemy.r;
  const left = enemy.x < 100;
  const wall = left ? -1 : 1;
  const charging = (enemy.burst ?? TURRET_BURST) === TURRET_BURST && enemy.gun < TURRET_TELL;
  painter.save();
  painter.translate(enemy.x, enemy.y);
  // Wall plate with hazard stripes.
  painter.fillRoundRect(wall * r * 0.2 - r * 0.9, -r * 1.5, r * 1.8, r * 3, 4, '#3A434E');
  for (let i = 0; i < 4; i += 1) {
    painter.fillRect(wall * r * 0.2 - r * 0.9, -r * 1.5 + i * r * 0.8, r * 1.8, r * 0.28, i % 2 === 0 ? '#E8B400' : '#1A1F26');
  }
  painter.fillCircle(0, 0, r, '#5A6472');
  painter.strokeCircle(0, 0, r, '#1A1F26', 2);
  // Barrel, aimed at the ship.
  painter.save();
  painter.rotate(enemy.rot);
  painter.fillRect(r * 0.2, -3.5, r * 1.15, 7, '#C8D2DC');
  painter.fillRect(r * 1.15, -4.5, 4, 9, '#2A313A');
  painter.restore();
  if (charging) painter.fillCircle(0, 0, r * 0.75, 'rgba(255, 59, 48, 0.35)');
  painter.fillCircle(0, 0, r * 0.38, charging ? '#FF6A5E' : '#FF3B30');
  painter.fillCircle(-r * 0.12, -r * 0.12, r * 0.12, 'rgba(255,255,255,0.6)');
  painter.restore();
}

function drawRobot(painter: Painter, enemy: Enemy): void {
  painter.save();
  painter.translate(enemy.x, enemy.y);
  painter.fillRoundRect(-enemy.r, -enemy.r * 0.7, enemy.r * 2, enemy.r * 1.4, 4, '#8AA0B5');
  painter.fillRect(-enemy.r * 0.7, enemy.r * 0.05, enemy.r * 1.4, enemy.r * 0.35, '#14202C');
  painter.fillCircle(-enemy.r * 0.35, enemy.r * 0.18, 2, '#7EF0FF');
  painter.fillCircle(enemy.r * 0.35, enemy.r * 0.18, 2, '#7EF0FF');
  painter.fillPolygon(
    [
      [-5, enemy.r * 0.55],
      [0, enemy.r * 1.25],
      [5, enemy.r * 0.55],
    ],
    '#5C6E80',
  );
  painter.restore();
}

function drawWingmen(painter: Painter, state: GameState, pack: ShipTheme): void {
  for (const side of [-1, 1]) {
    const x = state.shipX + side * 36;
    const y = state.shipY + 4;
    if (pack.look === 'festive') {
      painter.fillCircle(x, y + 2, 6, '#F3D2A4');
      painter.fillPolygon(
        [
          [x, y - 12],
          [x + side * 7, y],
          [x - side * 7, y],
        ],
        pack.wingman.trim,
      );
      painter.fillCircle(x, y - 8, 2.2, '#FFF8F0');
      painter.fillCircle(x - 2, y + 1, 0.8, '#1A120C');
      painter.fillCircle(x + 2, y + 1, 0.8, '#1A120C');
      painter.fillRect(x - 3, y + 6, 6, 5, pack.wingman.body);
      continue;
    }
    painter.fillPolygon(
      [
        [x, y - 12],
        [x + side * 8, y + 6],
        [x - side * 4, y + 4],
      ],
      pack.wingman.body,
    );
    painter.fillCircle(x, y + 8, 2.4, pack.wingman.trim);
    if (pack.look === 'pink') drawBow(painter, x, y - 12, side);
  }
}

function drawMissile(painter: Painter, missile: { x: number; y: number; angle: number }, pack: ShipTheme): void {
  const { x, y, angle } = missile;
  for (let i = 5; i >= 1; i -= 1) {
    painter.fillCircle(x - Math.cos(angle) * i * 6, y - Math.sin(angle) * i * 6, 3.4 - i * 0.4, rgba(pack.missile.trail, 0.12 + (6 - i) * 0.08));
  }
  painter.save();
  painter.translate(x, y);
  painter.rotate(angle + Math.PI / 2);
  if (pack.look === 'festive') {
    painter.fillPolygon(
      [
        [0, -12],
        [6, -2],
        [-6, -2],
      ],
      pack.missile.body,
    );
    painter.fillPolygon(
      [
        [0, -7],
        [4.5, 2],
        [-4.5, 2],
      ],
      pack.missile.core,
    );
    painter.fillRect(-1.4, 2, 2.8, 5, '#7A4828');
    painter.fillCircle(0, -10, 1.6, pack.missile.tip);
  } else {
    painter.fillPolygon(
      [
        [0, -10],
        [4.2, 7],
        [-4.2, 7],
      ],
      pack.missile.body,
    );
    painter.fillCircle(0, -6, 2.1, pack.missile.core);
    painter.fillCircle(0, 4, 1.6, pack.missile.tip);
  }
  painter.restore();
}


function drawCruiser(painter: Painter, enemy: Enemy): void {
  const { r } = enemy;
  painter.save();
  painter.translate(enemy.x, enemy.y);
  painter.rotate(Math.sin(enemy.phase + enemy.x * 0.008) * 0.10);
  painter.fillPolygon([[0,r*1.04],[r*0.78,r*0.15],[r*0.53,-r*0.59],[0,-r*0.31],[-r*0.53,-r*0.59],[-r*0.78,r*0.15]],'#242D3E');
  // Nose is +Y, toward the player at the bottom of the screen, like the dart and lance.
  painter.fillEllipse(0, r * 0.7, r * 0.7, r * 0.18, 'rgba(0,0,0,0.3)');
  painter.fillPolygon(
    [
      [0, r],
      [r * 0.72, r * 0.15],
      [r * 0.48, -r * 0.55],
      [0, -r * 0.28],
      [-r * 0.48, -r * 0.55],
      [-r * 0.72, r * 0.15],
    ],
    '#F0B429',
  );
  painter.fillPolygon(
    [
      [0, r * 0.62],
      [r * 0.32, r * 0.05],
      [0, -r * 0.12],
      [-r * 0.32, r * 0.05],
    ],
    '#6A3A12',
  );
  painter.fillCircle(-r * 0.22, -r * 0.22, r * 0.12, '#FF6A22');
  painter.fillCircle(r * 0.22, -r * 0.22, r * 0.12, '#FF6A22');
  painter.fillPolygon([[0,r*0.87],[r*0.69,r*0.15],[r*0.48,-r*0.55],[r*0.29,r*0.1]], '#A26B2B');
  painter.fillPolygon([[-r*0.65,r*0.12],[-r*0.44,-r*0.49],[-r*0.29,-r*0.4],[-r*0.32,r*0.02]],'#FFF0B0');
  painter.fillCircle(0, r * 0.35, r * 0.1, '#FFF6D8');
  painter.restore();
}

const GLYPHS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
};

function drawDigits(painter: Painter, text: string, x: number, y: number, scale: number, color: string): void {
  const gap = scale;
  const width = text.length * 3 * scale + (text.length - 1) * gap;
  let cursor = x - width / 2;
  for (const char of text) {
    const rows = GLYPHS[char];
    if (!rows) continue;
    rows.forEach((row, rowIndex) => {
      for (let col = 0; col < row.length; col += 1) {
        if (row[col] !== '1') continue;
        painter.fillRect(cursor + col * scale, y - 2.5 * scale + rowIndex * scale, scale * 0.86, scale * 0.86, color);
      }
    });
    cursor += 3 * scale + gap;
  }
}

function drawSaucer(painter: Painter, enemy: Enemy): void {
  const { r } = enemy;
  const body = enemy.tint < 0.34 ? '#FF4F9A' : enemy.tint < 0.67 ? '#B06CFF' : '#3DDC97';
  const rim = enemy.tint < 0.34 ? '#FFD0E6' : enemy.tint < 0.67 ? '#E4D4FF' : '#D8FFE8';
  painter.save();
  painter.translate(enemy.x, enemy.y);
  painter.rotate(Math.sin(enemy.phase + enemy.x * 0.012) * 0.11);
  painter.fillEllipse(0, r * 0.42, r * 0.72, r * 0.16, 'rgba(0,0,0,0.28)');
  painter.fillEllipse(0, r * 0.08, r * 1.02, r * 0.48, '#18243B');
  painter.fillEllipse(0, -r * 0.28, r * 0.4, r * 0.34, '#F7FBFF');
  painter.fillEllipse(0, -r * 0.36, r * 0.18, r * 0.12, 'rgba(255,255,255,0.8)');
  painter.fillEllipse(0, r * 0.02, r, r * 0.38, body);
  painter.fillEllipse(0, r * 0.12, r * 0.7, r * 0.14, rim);
  painter.fillEllipse(0, r * 0.23, r * 0.72, r * 0.13, '#26364E');
  painter.fillEllipse(-r * 0.36, -r * 0.04, r * 0.34, r * 0.07, 'rgba(255,255,255,0.5)');
  painter.fillCircle(0, r * 0.31, Math.max(1.6, r * 0.12), rim);
  for (const side of [-0.46, 0, 0.46]) {
    painter.fillCircle(side * r, r * 0.06, Math.max(1.5, r * 0.075), '#FFF6C8');
  }
  painter.restore();
}

function drawDart(painter: Painter, enemy: Enemy): void {
  const { r } = enemy;
  const body = enemy.tint < 0.5 ? '#FF5D8F' : '#7AA2FF';
  painter.save();
  painter.translate(enemy.x, enemy.y);
  painter.rotate(Math.sin(enemy.phase + enemy.y * 0.01) * 0.18);
  painter.fillPolygon([[0, r * 1.05], [-r * 0.94, -r * 0.65], [0, -r * 0.17], [r * 0.94, -r * 0.65]], '#18243B');
  painter.fillPolygon([[-r * 0.52, -r * 0.49], [-r * 0.36, -r * 0.89], [-r * 0.15, -r * 0.4]], '#48647C');
  painter.fillPolygon([[r * 0.52, -r * 0.49], [r * 0.36, -r * 0.89], [r * 0.15, -r * 0.4]], '#48647C');
  painter.fillPolygon(
    [
      [0, r],
      [-r * 0.9, -r * 0.62],
      [0, -r * 0.12],
      [r * 0.9, -r * 0.62],
    ],
    body,
  );
  painter.fillPolygon(
    [
      [0, r * 0.72],
      [-r * 0.28, -r * 0.2],
      [0, -r * 0.02],
      [r * 0.28, -r * 0.2],
    ],
    '#F4FBFF',
  );
  painter.fillPolygon([[0, r * 0.98], [r * 0.9, -r * 0.62], [r * 0.31, -r * 0.08]], '#314060');
  painter.fillPolygon([[0, r * 0.7], [-r * 0.28, -r * 0.2], [0, -r * 0.02], [r * 0.28, -r * 0.2]], '#B9CEDC');
  painter.fillCircle(0, r * 0.15, r * 0.14, '#1B2436');
  painter.fillCircle(-r * 0.04, r * 0.1, r * 0.055, '#E7FFFA');
  painter.restore();
}

function drawGiantAsteroid(painter: Painter, state: GameState): void {
  const boss = state.boss;
  if (!boss) return;
  const w = state.width;
  const y = boss.y;
  const cracks = Math.min(6, boss.pattern);
  painter.fillPolygon(
    [
      [0, y - 52],
      [w * 0.12, y - 70],
      [w * 0.28, y - 48],
      [w * 0.46, y - 74],
      [w * 0.63, y - 50],
      [w * 0.8, y - 68],
      [w, y - 46],
      [w, y + 28],
      [w * 0.72, y + 40],
      [w * 0.4, y + 26],
      [w * 0.18, y + 38],
      [0, y + 24],
    ],
    '#8E8274',
  );
  painter.fillCircle(w * 0.3, y - 8, 16, '#645C50');
  painter.fillCircle(w * 0.62, y + 6, 12, '#645C50');
  for (let i = 0; i < cracks; i += 1) {
    const x = w * (0.12 + i * 0.13);
    painter.fillPolygon(
      [
        [x, y - 20],
        [x + 28, y + 16],
        [x + 32, y + 14],
        [x + 4, y - 22],
      ],
      '#2A241C',
    );
  }
  for (let i = 0; i < 8; i += 1) {
    const x = w * (0.08 + i * 0.12);
    const flicker = 10 + ((i * 17 + Math.floor(state.time * 12)) % 5) * 3;
    painter.fillPolygon(
      [
        [x - 8, y + 28],
        [x + 8, y + 28],
        [x, y + 28 + flicker],
      ],
      i % 2 === 0 ? '#FF7A2A' : '#FFD36A',
    );
  }
}

function drawCometTail(painter: Painter, enemy: Enemy): void {
  const speed = Math.hypot(enemy.vx, enemy.vy) || 1;
  const dx = -enemy.vx / speed;
  const dy = -enemy.vy / speed;
  const px = -dy;
  const py = dx;
  const len = enemy.r * 2.6;
  painter.fillPolygon(
    [
      [enemy.x + px * enemy.r * 0.45, enemy.y + py * enemy.r * 0.45],
      [enemy.x - px * enemy.r * 0.45, enemy.y - py * enemy.r * 0.45],
      [enemy.x + dx * len, enemy.y + dy * len],
    ],
    'rgba(255, 92, 28, 0.9)',
  );
  painter.fillPolygon(
    [
      [enemy.x + px * enemy.r * 0.18, enemy.y + py * enemy.r * 0.18],
      [enemy.x - px * enemy.r * 0.18, enemy.y - py * enemy.r * 0.18],
      [enemy.x + dx * len * 0.62, enemy.y + dy * len * 0.62],
    ],
    '#FFE08A',
  );
}

function drawRock(painter: Painter, enemy: Enemy): void {
  const body = enemy.tint < 0.5 ? '#A39886' : '#7E8C96';
  const pit = enemy.tint < 0.5 ? '#6E6558' : '#556068';
  painter.save();
  painter.translate(enemy.x, enemy.y);
  painter.rotate(enemy.rot);
  painter.fillPolygon(rockPoints(enemy.id, enemy.r), body);
  painter.fillCircle(-enemy.r * 0.22, -enemy.r * 0.08, enemy.r * 0.2, pit);
  painter.fillCircle(enemy.r * 0.24, enemy.r * 0.16, enemy.r * 0.12, pit);
  painter.restore();
}

function rockPoints(id: number, radius: number): Array<[number, number]> {
  const count = 7 + (Math.abs(id) % 3);
  const points: Array<[number, number]> = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    const jag = 0.74 + ((Math.imul(id + 3, i + 5) >>> 0) % 26) / 100;
    points.push([Math.cos(angle) * radius * jag, Math.sin(angle) * radius * jag]);
  }
  return points;
}

function rgba(hex: string, alpha: number): string {
  const value = hex.startsWith('#') ? hex : '#FFFFFF';
  const n = Number.parseInt(value.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${clamp01(alpha)})`;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Painted campaign boss. Returns false until its frame has loaded. */
function drawBossArt(painter: Painter, state: GameState, boss: Boss, id: BossId): boolean {
  if (!painter.drawImage) return false;
  const frame = bossFrame(state);
  const key = id === 'prism' ? prismArtKey(state.finaleTaken, frame) : bossArtKey(id, frame);
  const enraged = bossEnraged(state, id);
  if (id === 'hangar') {
    const top = boss.y + DOOR_BAND / 2 - 66;
    // The middle band of the painted door: the seam, the red core and both pistons.
    if (!painter.drawImage(key, -4, top, state.width + 8, 132, 1, [0, 0.29, 1, 0.42])) return false;
    drawDoorTells(painter, state, boss);
    return true;
  }
  const [aw, ah] = BOSS_ART_SIZE[id];
  const size = BOSS_DRAW_SIZE[id];
  const scale = size / Math.max(aw, ah);
  const w = aw * scale;
  const h = ah * scale;
  const bob = Math.sin(state.time * 1.6) * 3;
  const cx = boss.x;
  const cy = boss.y + bob;
  // Wind-up glow under the attack pose, in the boss's own colour.
  const glow = bossGlow(id, enraged);
  if ((boss.tell ?? 0) > 0) {
    const t = 1 - (boss.tell ?? 0) / 0.55;
    painter.fillCircle(cx, cy + 10, 60 + t * 18, rgba(glow, 0.12 + t * 0.14));
  }
  if (id === 'deepmaw' && state.vortex > 0) drawWhirlpool(painter, state.vortexX, state.vortexY, state.time);
  if ((id === 'bastion' || id === 'spire') && boss.pattern === 1 && boss.beam > 0) drawBossBeam(painter, boss, boss.beam > 0.25 ? 'rgba(225, 6, 0, 0.5)' : 'rgba(225, 6, 0, 0.16)', '#FF6B6B', boss.y + 20);
  if (id === 'prism' && boss.pattern === 1 && boss.beam > 0.25) drawBossBeam(painter, boss, 'rgba(196, 120, 255, 0.45)', '#FFF4FF', boss.y + 20);
  if (!painter.drawImage(key, cx - w / 2, cy - h / 2, w, h)) return false;
  if (enraged) drawEnragedFx(painter, state, id, cx, cy);
  return true;
}

function bossGlow(id: BossId, enraged: boolean): string {
  if (id === 'forgewarden') return enraged ? '#FFF1C8' : '#FF7A1A';
  if (id === 'bloom') return enraged ? '#FF2BD6' : '#FF4FA3';
  if (id === 'deepmaw') return '#1EE0C8';
  if (id === 'rig') return '#3FE0D0';
  if (id === 'rime') return '#E7F7FF';
  if (id === 'bastion' || id === 'spire') return '#E10600';
  if (id === 'ember') return enraged ? '#FFF1C8' : '#FF7A1A';
  if (id === 'thornbow') return '#FF4FA3';
  if (id === 'lure') return '#3FF0FF';
  if (id === 'borehound') return '#FFC24A';
  if (id === 'chime') return '#CFF4FF';
  if (id === 'prism') return '#B46BFF';
  return '#FF3B30';
}

function drawEnragedFx(painter: Painter, state: GameState, id: BossId, cx: number, cy: number): void {
  const flick = 0.5 + Math.sin(state.time * 11) * 0.5;
  if (id === 'forgewarden') {
    painter.fillCircle(cx, cy + 30, 30 + flick * 6, rgba('#FFF1C8', 0.12 + flick * 0.08));
  } else if (id === 'bastion') {
    // Red lightning over the hull, re-struck a few times a second.
    const seed = Math.floor(state.time * 7);
    for (let bolt = 0; bolt < 2; bolt += 1) {
      let x = cx + (hash(seed * 3 + bolt) - 0.5) * 120;
      let y = cy - 70;
      for (let i = 0; i < 6; i += 1) {
        const nx = x + (hash(seed * 17 + bolt * 7 + i) - 0.5) * 34;
        const ny = y + 24;
        drawSegment(painter, x, y, nx, ny, 2, rgba('#FF2020', 0.55 + flick * 0.4));
        x = nx;
        y = ny;
      }
    }
  } else if (id === 'prism') {
    painter.strokeCircle(cx, cy, 92 + flick * 6, rgba('#F4E8FF', 0.35 + flick * 0.2), 3);
  }
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function drawSegment(painter: Painter, x1: number, y1: number, x2: number, y2: number, width: number, color: string): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * width * 0.5;
  const ny = (dx / len) * width * 0.5;
  painter.fillPolygon([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], color);
}

function drawBossBeam(painter: Painter, boss: Boss, glow: string, core: string, noseY: number): void {
  const angle = Math.PI / 2 + Math.sin(boss.beam) * 1.05;
  const x2 = boss.x + Math.cos(angle) * 900;
  const y2 = boss.y + 20 + Math.sin(angle) * 900;
  const live = boss.beam > 0.25;
  drawSegment(painter, boss.x, noseY, x2, y2, live ? 26 : 8, glow);
  if (live) drawSegment(painter, boss.x, noseY, x2, y2, 7, core);
  painter.fillCircle(boss.x, noseY, live ? 12 : 7, core);
}

function drawWhirlpool(painter: Painter, x: number, y: number, time: number): void {
  for (let i = 0; i < 4; i += 1) {
    const r = 30 + ((time * 70 + i * 34) % 136);
    painter.strokeCircle(x, y, r, rgba('#1EE0C8', 0.32 * (1 - r / 170)), 2.5);
  }
  for (let i = 0; i < 10; i += 1) {
    const a = time * 2.6 + i * 0.63;
    const r = 26 + ((i * 23 + time * 50) % 120);
    painter.fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, 2.2, rgba('#7EF0FF', 0.6));
  }
}

/** The hangar door's piston warning: the wall it will come from glows across its lane. */
function drawDoorTells(painter: Painter, state: GameState, boss: Boss): void {
  if ((boss.tell ?? 0) <= 0 || boss.aimY == null) return;
  const t = 1 - (boss.tell ?? 0) / 0.75;
  const left = (boss.side ?? 0) === 0;
  const reach = state.width * (0.12 + t * 0.18);
  const x = left ? 0 : state.width - reach;
  painter.fillRect(x, boss.aimY - 10, reach, 20, rgba('#FF3B30', 0.12 + t * 0.3));
  for (let i = 0; i < 4; i += 1) {
    const sx = left ? 4 + i * 16 : state.width - 16 - i * 16;
    painter.fillRect(sx, boss.aimY - 10, 8, 20, rgba('#E2B34A', 0.5 + t * 0.4));
  }
}

/** Boss shots, drawn in code in each boss's colours. The hit circle is always bullet.r. */
function drawBossShot(painter: Painter, bullet: EnemyBullet, time: number): void {
  const color = bullet.color ?? '#FFE0B0';
  const { x, y, r } = bullet;
  const angle = Math.atan2(bullet.vy, bullet.vx);
  switch (bullet.style) {
    case 'fireball':
      painter.fillCircle(x, y, r + 5, rgba(color, 0.3));
      painter.fillCircle(x, y, r, color);
      painter.fillCircle(x, y - r * 0.2, r * 0.45, '#FFF6D8');
      return;
    case 'slag': {
      const parked = bullet.vx === 0 && bullet.vy === 0;
      if (parked) {
        const pulse = 0.6 + Math.sin(time * 8 + bullet.id) * 0.25;
        painter.fillEllipse(x, y, r + 7, r * 0.7 + 3, rgba('#FF4A12', 0.28 * pulse + 0.1));
        painter.fillEllipse(x, y, r, r * 0.6, rgba('#FFB347', pulse));
      } else {
        painter.fillCircle(x, y, r + 3, rgba(color, 0.35));
        painter.fillCircle(x, y, r * 0.8, '#3A1A10');
        painter.fillCircle(x, y, r * 0.5, color);
      }
      return;
    }
    case 'ink':
    case 'mine': {
      const parked = bullet.vx === 0 && bullet.vy === 0 && bullet.life != null;
      if (bullet.life == null && bullet.style === 'ink') {
        painter.fillCircle(x, y, r + 2, rgba(color, 0.35));
        painter.fillCircle(x, y, r * 0.7, color);
        return;
      }
      const blink = parked && (bullet.life ?? 1) < 0.6 ? 0.5 + Math.sin(time * 30) * 0.5 : 0.3;
      painter.save();
      painter.translate(x, y);
      painter.rotate(time * 1.5);
      const spikes: Array<[number, number]> = [];
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        const rr = i % 2 === 0 ? r * 1.35 : r * 0.85;
        spikes.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      painter.fillPolygon(spikes, bullet.style === 'ink' ? '#2A1240' : '#123A38');
      painter.fillCircle(0, 0, r * 0.55, color);
      painter.restore();
      painter.strokeCircle(x, y, r + 5, rgba(color, blink), 2);
      return;
    }
    case 'ring':
      painter.strokeCircle(x, y, r + 1, rgba(color, 0.9), 2);
      painter.fillCircle(x, y, r * 0.45, '#FFFFFF');
      return;
    case 'shuriken':
    case 'petal':
    case 'seed':
    case 'claw':
    case 'piston':
    default:
      break;
  }
  painter.save();
  painter.translate(x, y);
  if (bullet.style === 'shuriken') {
    painter.rotate(time * 9 + bullet.id);
    const star: Array<[number, number]> = [];
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const rr = i % 2 === 0 ? r * 1.5 : r * 0.45;
      star.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    painter.fillCircle(0, 0, r + 3, rgba('#BDEBFF', 0.25));
    painter.fillPolygon(star, color);
    painter.fillCircle(0, 0, r * 0.3, '#9FD8F0');
  } else if (bullet.style === 'petal') {
    painter.rotate(angle + time * 3);
    painter.fillEllipse(0, 0, r * 1.4, r * 0.7, rgba(color, 0.95));
    painter.fillEllipse(0, 0, r * 0.6, r * 0.3, '#FFFFFF');
  } else if (bullet.style === 'piston') {
    painter.fillRect(-11, -r, 22, r * 2, '#5C6A78');
    painter.fillRect(-11, -r, 22, 3, '#E8EEF4');
    painter.fillRect(-3, -r, 6, r * 2, '#E2B34A');
  } else if (bullet.style === 'claw') {
    painter.rotate(angle - Math.PI / 2);
    painter.fillCircle(0, 0, r + 3, rgba(color, 0.25));
    painter.fillPolygon([[-r, -r * 0.4], [-r * 0.5, r * 1.3], [0, r * 0.2], [r * 0.5, r * 1.3], [r, -r * 0.4], [0, -r]], color);
    painter.fillCircle(0, -r * 0.2, r * 0.35, '#3FE0D0');
  } else if (bullet.style === 'torpedo' || bullet.style === 'missile') {
    painter.rotate(angle);
    painter.fillEllipse(-r * 1.8, 0, r * 1.2, r * 0.5, rgba(color, 0.3));
    painter.fillRoundRect(-r * 1.3, -r * 0.55, r * 2.6, r * 1.1, r * 0.55, bullet.style === 'torpedo' ? '#0E3A44' : '#1A0A0C');
    painter.fillCircle(r * 0.9, 0, r * 0.5, color);
  } else if (bullet.style === 'spark' || bullet.style === 'seed') {
    painter.rotate(angle);
    painter.fillEllipse(-r, 0, r * 1.8, r * 0.6, rgba(color, 0.35));
    painter.fillCircle(0, 0, r, color);
    painter.fillCircle(0, 0, r * 0.45, '#FFFFFF');
  } else if (bullet.style === 'wave') {
    painter.rotate(angle);
    painter.fillEllipse(0, 0, r * 0.9, r * 1.6, rgba(color, 0.45));
    painter.fillEllipse(r * 0.2, 0, r * 0.5, r * 1.1, '#FFF1C8');
  } else {
    // Long darts: arrow, thorn, shard, icicle, bolt.
    painter.rotate(angle);
    const len = bullet.style === 'icicle' ? r * 3.4 : bullet.style === 'bolt' ? r * 2.6 : r * 2.2;
    painter.fillEllipse(0, 0, len * 0.8, r * 1.1, rgba(color, 0.3));
    painter.fillPolygon([[len * 0.6, 0], [0, r * 0.6], [-len * 0.6, 0], [0, -r * 0.6]], color);
    painter.fillCircle(len * 0.15, 0, r * 0.32, '#FFFFFF');
  }
  painter.restore();
}


/**
 * A boss going down: its last frame shakes and burns out under a white-hot core while
 * the chained blasts go off (see tickBossFx), then one shockwave rolls out.
 */
function drawBossFx(painter: Painter, state: GameState): void {
  const fx = state.bossFx;
  if (!fx) return;
  const burnout = 0.62;
  const t = fx.t;
  if (t < burnout) {
    const k = t / burnout;
    if (fx.key && painter.drawImage) {
      const jx = state.reducedEffects ? 0 : Math.sin(t * 90) * 4 * (1 - k);
      const jy = state.reducedEffects ? 0 : Math.cos(t * 70) * 3 * (1 - k);
      painter.drawImage(fx.key, fx.x - fx.w / 2 + jx, fx.y - fx.h / 2 + jy, fx.w, fx.h, 1 - k * 0.85);
    }
    if (fx.wide) {
      for (let i = 0; i < 5; i += 1) {
        const x = state.width * (0.1 + i * 0.2);
        painter.fillCircle(x, fx.y, 14 + k * 30, rgba(fx.color, 0.3 * (1 - k)));
      }
    } else {
      painter.fillCircle(fx.x, fx.y, Math.max(fx.w, fx.h) * (0.25 + 0.3 * k), rgba(fx.color, 0.28 * (1 - k)));
      painter.fillCircle(fx.x, fx.y, Math.max(fx.w, fx.h) * (0.08 + 0.16 * k), rgba('#FFFFFF', (state.reducedEffects ? 0.15 : 0.6) * (1 - k * 0.5)));
    }
    return;
  }
  const u = Math.min(1, (t - burnout) / 0.62);
  const reach = Math.max(state.width, state.height) * 0.8;
  painter.strokeCircle(fx.x, fx.y, 30 + u * reach, rgba('#FFF4E0', 0.85 * (1 - u)), 10 * (1 - u) + 1.5);
  painter.strokeCircle(fx.x, fx.y, 18 + u * reach * 0.6, rgba(fx.color, 0.6 * (1 - u)), 6 * (1 - u) + 1);
  painter.fillCircle(fx.x, fx.y, 70 * (1 - u) + 8, rgba('#FFFFFF', (state.reducedEffects ? 0.15 : 0.55) * (1 - u)));
}


/** Painted backdrop files are 540 x 1170 (a tall phone). */
export const BACKDROP_SIZE = [540, 1170] as const;

const WORLD_BACKDROPS = ['ember', 'rose', 'tide', 'drift', 'rime', 'umbra'] as const;
/** Endless sky themes, in SECTORS order: Deep Space, Asteroid Belt, Nebula, Red Giant, Alien Homeworld. */
const ENDLESS_BACKDROPS = ['deep', 'shatter', 'rose', 'ember', 'homeworld'] as const;

/** The painted backdrop for where the run is, or null where the scene draws its own room. */
export function backdropKey(
  state: Pick<GameState, 'runKind' | 'mode' | 'campaignStage' | 'campaignSector' | 'breakoutBoss' | 'sector'>,
): string | null {
  // Campaign and endless both fly the six painted worlds. The menu keeps the deep-space sky.
  if (state.mode !== 'ready') {
    if (state.campaignStage === 'breakout' || state.breakoutBoss) return null;
    if (state.campaignStage === 'finale') return 'backdrop-finale';
    if (state.campaignStage === 'shatter') return 'backdrop-shatter';
    const world = WORLD_BACKDROPS[state.campaignSector];
    return world ? `backdrop-${world}` : null;
  }
  return `backdrop-${ENDLESS_BACKDROPS[((state.sector % 5) + 5) % 5]}`;
}

/** Seconds a new world's backdrop takes to fade in over the last one. */
export const BACKDROP_FADE = 1.6;

const backdropShown = { key: '', prev: '', t: 1, at: -1 };

/**
 * Which backdrops are on screen. A level break keeps the finished world up behind its
 * "complete" banner; the next world fades in once the new level opens.
 */
function trackBackdrop(state: GameState, key: string | null): { prev: string; t: number } {
  const next = key ?? '';
  const dt = backdropShown.at >= 0 ? Math.min(0.1, Math.max(0, state.time - backdropShown.at)) : 0;
  backdropShown.at = state.time;
  if (next !== backdropShown.key) {
    backdropShown.prev = backdropShown.key;
    backdropShown.key = next;
    backdropShown.t = backdropShown.prev ? 0 : 1;
  } else if (!state.levelNext) {
    backdropShown.t = Math.min(1, backdropShown.t + dt / BACKDROP_FADE);
  }
  return { prev: backdropShown.prev, t: backdropShown.t };
}

/** Cover the field with the backdrop, drifting slowly so the sky never sits dead still. */
function drawBackdrop(painter: Painter, state: GameState, key: string, alpha = 1): boolean {
  if (!painter.drawImage) return false;
  if (alpha <= 0) return true;
  const { width: w, height: h } = state;
  const [iw, ih] = BACKDROP_SIZE;
  const scale = Math.max(w / iw, h / ih) * 1.06;
  const dw = iw * scale;
  const dh = ih * scale;
  const slack = Math.max(0, dh - h);
  const y = -slack / 2 + Math.sin(state.time * 0.045) * slack * 0.4;
  return painter.drawImage(key, (w - dw) / 2, y, dw, dh, alpha);
}
