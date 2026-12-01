import { markCheckpoint } from './checkpoint';
import type { CampaignCheckpoint, GameState, Tripwire } from './types';
import type { Kv } from '../ui/kv';
import type { EnemyShape } from './types';
import {
  ALLY_RETURNS,
  BETRAYAL_LINES,
  BREAKOUT_CLEAR,
  BREAKOUT_DIRECTIONS,
  BREAKOUT_SECTIONS,
  ENDING_LINES,
  DARK_OPEN,
  PRISM_WARNING,
  ROSE_OPEN,
  prismSocketLine,
  SHATTER,
  SHATTER_LINES,
  SOCKET_LINE,
  WAVE_CLEAR,
  STORY,
  STORY_SECTORS,
  type VeraLine,
  type VeraMood,
} from './story';

export const CAMPAIGN_UNLOCK_SCORE = 5000;
export const CAMPAIGN_KEY = 'alien-shooter:campaign';

export interface CampaignSector {
  name: string;
  intro: string;
}

/** Six story sectors. Breakout and the finale sit beside this list. */
export const CAMPAIGN_SECTORS: readonly CampaignSector[] = STORY_SECTORS.map((sector) => ({
  name: sector.name,
  intro: `${sector.name}. ${sector.boss} guards an ${STORY.prism}.`,
}));

export const CAMPAIGN_CLEAR_TEXT = ENDING_LINES[0];

export type CampaignStage = 'breakout' | 'waves' | 'miniboss' | 'boss' | 'finale' | 'shatter';

export interface CampaignProgress {
  /** Highest story sector index the player may start. 0..5 */
  sector: number;
  cleared: boolean;
  breakout: boolean;
  finale: boolean;
  /** The Shatter Belt is open. It sits after Tidehollow. */
  belt: boolean;
}

export const FRESH_CAMPAIGN: CampaignProgress = { sector: 0, cleared: false, breakout: false, finale: false, belt: false };

export interface CommsLine {
  name: string;
  text: string;
  hold: boolean;
  mood: VeraMood | '';
}

export function campaignUnlocked(bestScore: number, dev = false): boolean {
  return dev || bestScore >= CAMPAIGN_UNLOCK_SCORE;
}

/** 0 to 1, for the locked campaign row on the start screen. */
export function campaignProgress(bestScore: number): number {
  if (!Number.isFinite(bestScore) || bestScore <= 0) return 0;
  return Math.min(1, bestScore / CAMPAIGN_UNLOCK_SCORE);
}

export function menuBestLabel(bestScore: number): string {
  const score = Number.isFinite(bestScore) ? Math.max(0, Math.floor(bestScore)) : 0;
  return `Best ${score.toLocaleString('en-US')}`;
}

export function campaignCountLabel(bestScore: number): string {
  const score = Number.isFinite(bestScore) ? Math.max(0, Math.floor(bestScore)) : 0;
  const shown = Math.min(score, CAMPAIGN_UNLOCK_SCORE);
  return `${shown.toLocaleString('en-US')} / ${CAMPAIGN_UNLOCK_SCORE.toLocaleString('en-US')}`;
}

export function devCampaignFromLocation(search: string): boolean {
  const query = new URLSearchParams(search);
  return query.get('unlockCampaign') === '1' || query.get('unlockAll') === '1';
}

/** `?sector=1`..`6`, `breakout`, `finale`, or `asteroids`. */
export function devSectorFromLocation(search: string): number | 'breakout' | 'finale' | 'asteroids' | null {
  const raw = new URLSearchParams(search).get('sector');
  if (raw == null) return null;
  const text = raw.trim().toLowerCase();
  if (text === 'finale') return 'finale';
  if (text === 'breakout') return 'breakout';
  if (text === 'asteroids') return 'asteroids';
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  const index = Math.floor(value) - 1;
  if (index < 0 || index >= STORY_SECTORS.length) return null;
  return index;
}

export function parseCampaign(raw: string | null): CampaignProgress {
  if (!raw) return { ...FRESH_CAMPAIGN };
  try {
    const value = JSON.parse(raw) as Partial<CampaignProgress> | null;
    if (!value || typeof value !== 'object') return { ...FRESH_CAMPAIGN };
    const sector = typeof value.sector === 'number' && Number.isFinite(value.sector) ? Math.floor(value.sector) : 0;
    return {
      sector: Math.min(STORY_SECTORS.length - 1, Math.max(0, sector)),
      cleared: value.cleared === true,
      breakout: value.breakout === true || value.cleared === true || sector > 0,
      finale: value.finale === true || value.cleared === true,
      belt: value.belt === true || value.cleared === true || sector > 2,
    };
  } catch {
    return { ...FRESH_CAMPAIGN };
  }
}

function clearComms(state: GameState): void {
  state.commsName = '';
  state.commsText = '';
  state.commsMood = '';
  state.commsQueue = [];
  state.hold = false;
}

function lineParts(line: string | VeraLine): { text: string; mood: VeraMood | '' } {
  if (typeof line === 'string') return { text: line, mood: '' };
  return { text: line.text, mood: line.mood };
}

/** Queue a line. It stays hidden until a break calls presentComms. */
function say(state: GameState, name: string, line: string | VeraLine): void {
  const parts = lineParts(line);
  const mood = name === STORY.vera ? parts.mood || 'neutral' : '';
  state.commsQueue.push({ name, text: parts.text, hold: true, mood });
}

/**
 * Show the next queued line and freeze the sim so nothing is firing.
 * Returns true when a line is on screen.
 */
function presentComms(state: GameState): boolean {
  if (!state.commsText) {
    const next = state.commsQueue.shift();
    if (!next) return false;
    state.commsName = next.name;
    state.commsText = next.text;
    state.commsMood = next.mood;
  }
  state.hold = true;
  state.enemyBullets = [];
  if (state.boss) {
    state.boss.cooldown = 0.8;
    state.boss.beam = 0;
  }
  return true;
}

export function advanceComms(state: GameState): void {
  const next = state.commsQueue.shift();
  if (!next) {
    state.commsName = '';
    state.commsText = '';
    state.commsMood = '';
    state.hold = false;
    return;
  }
  state.commsName = next.name;
  state.commsText = next.text;
  state.commsMood = next.mood;
  state.hold = true;
  state.enemyBullets = [];
}

function resetEncounter(state: GameState): void {
  state.boss = null;
  state.enemies = [];
  state.enemyBullets = [];
  state.waveSpawned = 0;
  state.campaignWave = 1;
  state.rigSplit = false;
  state.finaleDark = false;
  state.finaleGifts = 0;
  state.campaignBriefed = false;
  state.waveNoted = false;
  state.shatterPhase = 'off';
  state.shatterWarn = 0;
}

function applyMods(state: GameState): void {
  state.sideStreams = state.modSides;
  if (state.modShield && state.shieldHits <= 0) state.shieldHits = 1;
  if (state.modLaser && !state.inventory.includes('laser') && state.inventory.length < 3) state.inventory.push('laser');
}

function grantPrior(state: GameState, sector: number): void {
  state.modFire = sector > 0;
  state.modShield = sector > 1;
  state.modTorpedo = sector > 2;
  state.modSides = sector > 3;
  state.modLaser = sector > 4;
  applyMods(state);
}

function stripMods(state: GameState): void {
  state.modFire = false;
  state.modShield = false;
  state.modTorpedo = false;
  state.modSides = false;
  state.modLaser = false;
  state.sideStreams = false;
  state.shieldHits = 0;
  state.laserTimer = 0;
  state.inventory = state.inventory.filter((kind) => kind !== 'laser');
}

export function beginBreakout(state: GameState): void {
  resetEncounter(state);
  clearComms(state);
  stripMods(state);
  state.runKind = 'campaign';
  state.mode = 'playing';
  state.campaignStage = 'breakout';
  state.campaignSector = 0;
  state.sector = 0;
  state.campaignCleared = false;
  state.breakoutBoss = false;
  state.breakoutCleared = false;
  state.vera = false;
  state.veraLeaving = false;
  state.time = 0;
  state.score = 0;
  state.lives = state.lives > 0 ? state.lives : 3;
  state.introText = `${BREAKOUT_SECTIONS[0]}. Move quick.`;
  state.introTimer = 1.4;
  state.sectorBanner = 1.4;
  state.spawnCooldown = 0.35;
  state.robotTimer = 2.2;
  state.tripwireSide = 0;
  state.tripwireTimer = 0;
  spawnTripwire(state);
  markCheckpoint(state, 'breakout', 0);
}

/** Solid red. One beam, no cyan fade. */
export const WIRE_COLOR = 'rgba(255, 48, 56, 1)';
export const WIRE_THICKNESS = 6;
const WIRE_RISE = 64;
const WIRE_SPEED = 84;
const WIRE_GAP = 0.45;

export function wireSpan(width: number, side: 0 | 1): { x: number; w: number } {
  const w = width / 2;
  return { x: side === 0 ? 0 : w, w };
}

export function wireHitsShip(wire: Tripwire, width: number, shipX: number, shipY: number, radius: number): boolean {
  const span = wireSpan(width, wire.side);
  const top = wire.y - WIRE_THICKNESS / 2;
  const bottom = wire.y + WIRE_THICKNESS / 2;
  const closestX = Math.max(span.x, Math.min(shipX, span.x + span.w));
  const closestY = Math.max(top, Math.min(shipY, bottom));
  const dx = shipX - closestX;
  const dy = shipY - closestY;
  return dx * dx + dy * dy <= radius * radius;
}

function spawnTripwire(state: GameState): void {
  state.tripwires.push({
    y: state.height * 0.62,
    side: state.tripwireSide,
    rise: WIRE_RISE,
  });
  state.tripwireSide = state.tripwireSide === 0 ? 1 : 0;
}

function tickTripwires(state: GameState, dt: number): void {
  if (state.campaignStage !== 'breakout' || state.breakoutBoss) {
    if (state.breakoutBoss) state.tripwires = [];
    return;
  }
  const before = state.tripwires.length;
  for (const wire of state.tripwires) {
    const step = WIRE_SPEED * dt;
    wire.y -= step;
    wire.rise -= step;
  }
  state.tripwires = state.tripwires.filter((wire) => wire.rise > 0);
  if (before > 0 && state.tripwires.length === 0) state.tripwireTimer = WIRE_GAP;
  if (state.tripwires.length > 0) return;
  state.tripwireTimer -= dt;
  if (state.tripwireTimer > 0) return;
  spawnTripwire(state);
}

function tickRobots(state: GameState, dt: number): void {
  if (state.campaignStage !== 'breakout' || state.campaignWave < 2 || state.breakoutBoss) return;
  state.robotTimer -= dt;
  if (state.robotTimer > 0) return;
  const walking = state.enemies.filter((enemy) => enemy.shape === 'robot').length;
  if (walking >= 2) {
    state.robotTimer = 0.5;
    return;
  }
  state.robotTimer = 3.6;
  const fromLeft = state.rng.next() > 0.5;
  const y = state.height * (0.38 + state.rng.next() * 0.28);
  state.enemies.push({
    id: state.nextId++,
    kind: 'alien',
    shape: 'robot',
    x: fromLeft ? -20 : state.width + 20,
    y,
    baseX: state.width / 2,
    vx: fromLeft ? 78 : -78,
    vy: 0,
    r: 16,
    rot: 0,
    rotSpeed: 0,
    phase: 0,
    wobbleAmp: 0,
    wobbleFreq: 1,
    tint: 0.4,
    score: 30,
    hp: 5,
    maxHp: 5,
    gun: 0.8,
  });
}

export function beginCampaign(state: GameState, sector: number): void {
  const index = Math.min(STORY_SECTORS.length - 1, Math.max(0, Math.floor(sector)));
  resetEncounter(state);
  clearComms(state);
  state.runKind = 'campaign';
  state.mode = 'playing';
  state.campaignStage = 'waves';
  state.campaignSector = index;
  state.sector = index;
  state.campaignCleared = false;
  state.vera = false;
  state.veraLeaving = false;
  state.breakoutBoss = false;
  state.time = 0;
  state.score = 0;
  state.lives = state.lives > 0 ? state.lives : 3;
  grantPrior(state, index);
  const place = STORY_SECTORS[index];
  state.introText = CAMPAIGN_SECTORS[index].intro;
  state.introTimer = 1.8;
  state.sectorBanner = 1.8;
  state.spawnCooldown = 0.5;
  const open = sectorOpen(index);
  if (open) {
    say(state, STORY.vera, open);
    presentComms(state);
  }
  markCheckpoint(state, 'sector', index);
}

function sectorOpen(index: number): VeraLine | null {
  if (index === 0) return PRISM_WARNING;
  if (index === 1) return ROSE_OPEN;
  if (index === 5) return DARK_OPEN;
  return null;
}

export function beginFinale(state: GameState): void {
  resetEncounter(state);
  clearComms(state);
  stripMods(state);
  state.runKind = 'campaign';
  state.mode = 'playing';
  state.campaignStage = 'finale';
  state.campaignSector = STORY_SECTORS.length - 1;
  state.sector = state.campaignSector;
  state.campaignCleared = false;
  state.vera = false;
  state.time = 0;
  state.score = 0;
  state.lives = state.lives > 0 ? state.lives : 3;
  state.introText = `${STORY.vera} and the ${STORY.engine}.`;
  state.introTimer = 0.4;
  state.sectorBanner = 0.4;
  state.spawnCooldown = 0.4;
  for (const line of BETRAYAL_LINES) say(state, line.name, { text: line.text, mood: line.mood });
  presentComms(state);
  markCheckpoint(state, 'finale', state.campaignSector);
}

/** Jump into the belt from the sector list or `?sector=asteroids`. */
export function beginShatter(state: GameState, unlockedSector = 2): void {
  const keep = Math.min(STORY_SECTORS.length - 1, Math.max(2, Math.floor(unlockedSector)));
  resetEncounter(state);
  clearComms(state);
  state.runKind = 'campaign';
  state.mode = 'playing';
  state.campaignSector = keep;
  state.sector = keep;
  state.campaignCleared = false;
  state.vera = false;
  state.veraLeaving = false;
  state.breakoutBoss = false;
  state.time = 0;
  state.score = 0;
  state.lives = state.lives > 0 ? state.lives : 3;
  grantPrior(state, Math.max(3, keep));
  enterShatter(state);
  markCheckpoint(state, 'shatter', state.campaignSector);
}

function enterShatter(state: GameState): void {
  state.campaignStage = 'shatter';
  state.shatterPhase = 'transit';
  state.shatterWarn = 0;
  state.campaignWave = 1;
  state.waveSpawned = 0;
  state.waveNoted = false;
  state.campaignBriefed = false;
  state.boss = null;
  state.enemies = [];
  state.enemyBullets = [];
  state.vera = false;
  state.veraLeaving = false;
  state.introText = `${SHATTER.name}. A quiet transit.`;
  state.introTimer = 1.1;
  state.sectorBanner = 1.1;
  state.spawnCooldown = 0.4;
  say(state, STORY.vera, SHATTER_LINES.open);
  presentComms(state);
}

function spawnGrunt(state: GameState, shape: EnemyShape): void {
  const radius = shape === 'cruiser' || shape === 'carrier' ? 30 : shape === 'rock' ? 18 : 15;
  const pad = radius + 16;
  const x = pad + state.rng.next() * Math.max(8, state.width - pad * 2);
  state.enemies.push({
    id: state.nextId++,
    kind: shape === 'rock' ? 'asteroid' : 'alien',
    shape,
    x,
    y: -radius - 6,
    baseX: x,
    vx: 0,
    vy: 70 + state.rng.next() * 50,
    r: radius,
    rot: 0,
    rotSpeed: shape === 'rock' ? 0.8 : 0,
    phase: state.rng.next() * 6,
    wobbleAmp: shape === 'dart' ? 18 : 0,
    wobbleFreq: 1.2,
    tint: 0.3 + state.campaignSector * 0.08,
    score: 40 + state.campaignSector * 10,
    hp: shape === 'cruiser' ? 8 : shape === 'lance' || shape === 'robot' ? 4 : shape === 'mine' ? 2 : 3,
    maxHp: shape === 'cruiser' ? 8 : shape === 'lance' || shape === 'robot' ? 4 : shape === 'mine' ? 2 : 3,
    gun: shape === 'weaver' ? 0.7 : shape === 'mine' ? 1 : shape === 'robot' ? 0.45 : 999,
  });
  const spawned = state.enemies[state.enemies.length - 1];
  if (spawned.shape === 'weaver') {
    spawned.vy = 50 + state.rng.next() * 14;
    spawned.wobbleAmp = 64;
    spawned.wobbleFreq = 2.3;
  } else if (spawned.shape === 'mine') {
    spawned.vy = 26 + state.rng.next() * 10;
    spawned.r = 16;
  } else if (spawned.shape === 'lance') {
    spawned.vy = 42;
    spawned.phase = 1.2;
    spawned.wobbleAmp = 0;
  }
  state.waveSpawned += 1;
}

const HANGAR_DOOR_HP = 160;

function spawnHangarDoor(state: GameState): void {
  state.enemies = state.enemies.filter((enemy) => enemy.shape !== 'robot');
  state.tripwires = [];
  state.boss = {
    hp: HANGAR_DOOR_HP,
    maxHp: HANGAR_DOOR_HP,
    x: state.width / 2,
    y: 16,
    dir: 1,
    age: 0,
    pattern: 0,
    patternTime: 0,
    cooldown: 9,
    beam: 0,
    beamDir: 1,
    burned: false,
  };
}

function spawnBoss(state: GameState, name: string, hp: number): void {
  state.enemies = [];
  state.boss = {
    hp,
    maxHp: hp,
    x: state.width / 2,
    y: 128,
    dir: 1,
    age: 0,
    pattern: 0,
    patternTime: 0,
    cooldown: 0.4,
    beam: 0,
    beamDir: 1,
    burned: false,
  };
  state.introText = name;
  state.introTimer = Math.max(state.introTimer, 1.2);
  state.sectorBanner = Math.max(state.sectorBanner, 1.2);
}

const SHOWER_COUNT = 42;

function spawnMeteor(state: GameState, chip = false): void {
  const roll = state.rng.next();
  const big = !chip && roll < 0.3;
  const small = chip || roll > 0.62;
  const r = big ? 24 + state.rng.next() * 12 : small ? 8 + state.rng.next() * 4 : 14 + state.rng.next() * 6;
  const fromSide = !chip && state.rng.next() < 0.34;
  let x = r + state.rng.next() * Math.max(8, state.width - r * 2);
  let y = -r - 10;
  let vx = (state.rng.next() - 0.5) * 170;
  let vy = 140 + state.rng.next() * 170;
  if (fromSide) {
    const left = state.rng.next() < 0.5;
    x = left ? -r - 4 : state.width + r + 4;
    y = 20 + state.rng.next() * state.height * 0.4;
    vx = (left ? 1 : -1) * (80 + state.rng.next() * 100);
    vy = 80 + state.rng.next() * 130;
  }
  state.enemies.push({
    id: state.nextId++,
    kind: 'asteroid',
    shape: 'rock',
    x,
    y,
    baseX: x,
    vx,
    vy,
    r,
    rot: state.rng.next() * 6,
    rotSpeed: (state.rng.next() - 0.5) * 2.6,
    phase: 0,
    wobbleAmp: 0,
    wobbleFreq: 1,
    tint: state.rng.next(),
    score: big ? 40 : 15,
    hp: big ? 4 : small ? 1 : 2,
    maxHp: big ? 4 : small ? 1 : 2,
    gun: 999,
  });
  if (!chip) state.waveSpawned += 1;
}

function spawnGiant(state: GameState): void {
  state.enemies = [];
  state.boss = {
    hp: 1,
    maxHp: 1,
    x: state.width / 2,
    y: 54,
    dir: 1,
    age: 0,
    pattern: 0,
    patternTime: 0,
    cooldown: 1,
    beam: 0,
    beamDir: 1,
    burned: false,
  };
}

function tickShatter(state: GameState, dt: number): void {
  if (state.shatterPhase === 'transit') {
    if (state.waveSpawned < 12) {
      state.spawnCooldown -= dt;
      if (state.spawnCooldown > 0) return;
      state.spawnCooldown = 0.55;
      spawnGrunt(state, state.waveSpawned % 2 === 0 ? 'dart' : 'saucer');
      return;
    }
    if (state.enemies.length > 0) return;
    if (!state.waveNoted) {
      state.waveNoted = true;
      say(state, STORY.vera, SHATTER_LINES.before);
    }
    if (presentComms(state)) return;
    state.shatterPhase = 'warn';
    state.shatterWarn = 0.7;
    state.shake = 1;
    return;
  }
  if (state.shatterPhase === 'warn') {
    state.shatterWarn = Math.max(0, state.shatterWarn - dt);
    state.shake = Math.max(state.shake, 0.55);
    if (state.shatterWarn > 0) return;
    state.shatterPhase = 'shower';
    state.waveSpawned = 0;
    state.spawnCooldown = 0.02;
    return;
  }
  if (state.shatterPhase === 'shower') {
    if (state.waveSpawned < SHOWER_COUNT) {
      state.spawnCooldown -= dt;
      if (state.spawnCooldown > 0) return;
      state.spawnCooldown = 0.18;
      spawnMeteor(state);
      if (state.rng.next() < 0.35) spawnMeteor(state);
      return;
    }
    if (state.enemies.length > 0) return;
    if (!state.campaignBriefed) {
      state.campaignBriefed = true;
      say(state, STORY.vera, SHATTER_LINES.after);
    }
    if (presentComms(state)) return;
    spawnGiant(state);
    say(state, STORY.vera, SHATTER_LINES.giant);
    presentComms(state);
    state.shatterPhase = 'giant';
    return;
  }
  if (!state.boss && !state.enemies.some((enemy) => enemy.shape === 'rock')) {
    if (presentComms(state)) return;
    onCampaignBossDown(state);
  }
}

function waveGoal(state: GameState): number {
  if (state.campaignStage === 'breakout') return state.campaignWave === 2 ? 16 : 14;
  return 6 + state.campaignWave;
}

function shapesFor(sector: number, index: number): EnemyShape {
  if (sector === 0) return index % 3 === 0 ? 'weaver' : index % 3 === 1 ? 'dart' : 'saucer';
  if (sector === 1) return index % 3 === 0 ? 'saucer' : index % 3 === 1 ? 'dart' : 'cruiser';
  if (sector === 2) return index % 4 === 0 ? 'lance' : index % 3 === 0 ? 'rock' : index % 3 === 1 ? 'dart' : 'saucer';
  if (sector === 3) return index % 3 === 0 ? 'mine' : index % 2 === 0 ? 'rock' : 'cruiser';
  if (sector === 4) return index % 3 === 0 ? 'lance' : index % 2 === 0 ? 'cruiser' : 'dart';
  if (sector === 5) return index % 3 === 0 ? 'robot' : index % 3 === 1 ? 'cruiser' : 'carrier';
  return index % 2 === 0 ? 'dart' : 'saucer';
}

function clampVera(state: GameState, x: number, y: number): { x: number; y: number } {
  const margin = 28;
  return {
    x: Math.max(margin, Math.min(state.width - margin, x)),
    y: Math.max(margin + 36, Math.min(state.height - 72, y)),
  };
}

/** Vera steers herself around the player and fires at her own targets. */
function tickVera(state: GameState, dt: number): void {
  const orbit = state.time * 0.65;
  let goalX = state.shipX + Math.cos(orbit) * 84;
  let goalY = state.shipY - 48 + Math.sin(orbit * 0.8) * 36;
  const awayX = state.veraX - state.shipX;
  const awayY = state.veraY - state.shipY;
  const gap = Math.hypot(awayX, awayY);
  if (gap < 54 && gap > 0.01) {
    goalX = state.veraX + (awayX / gap) * 80;
    goalY = state.veraY + (awayY / gap) * 48;
  }
  let threatX = 0;
  let threatY = 0;
  let threat = 0;
  for (const enemy of state.enemies) {
    const dx = state.veraX - enemy.x;
    const dy = state.veraY - enemy.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 78 && dist > 0.01) {
      threat += 1;
      threatX += (dx / dist) * (78 - dist);
      threatY += (dy / dist) * (78 - dist);
    }
  }
  if (threat > 0) {
    goalX += threatX;
    goalY += threatY;
  }
  const spot = clampVera(state, goalX, goalY);
  const steer = Math.min(1, dt * 3.1);
  state.veraVx += ((spot.x - state.veraX) * 2.6 - state.veraVx) * steer;
  state.veraVy += ((spot.y - state.veraY) * 2.6 - state.veraVy) * steer;
  const next = clampVera(state, state.veraX + state.veraVx * dt, state.veraY + state.veraVy * dt);
  state.veraX = next.x;
  state.veraY = next.y;
  state.veraCooldown -= dt;
  if (state.veraCooldown > 0 || state.bullets.length > 70) return;
  let targetX = 0;
  let targetY = 0;
  let best = 1e12;
  let found = false;
  for (const enemy of state.enemies) {
    const d = (enemy.x - state.veraX) ** 2 + (enemy.y - state.veraY) ** 2;
    if (d < best) {
      best = d;
      targetX = enemy.x;
      targetY = enemy.y;
      found = true;
    }
  }
  if (state.boss) {
    const d = (state.boss.x - state.veraX) ** 2 + (state.boss.y - state.veraY) ** 2;
    if (d < best) {
      targetX = state.boss.x;
      targetY = state.boss.y;
      found = true;
    }
  }
  if (!found) return;
  const angle = Math.atan2(targetY - state.veraY, targetX - state.veraX);
  state.veraCooldown = 0.52;
  state.bullets.push({
    id: state.nextId++,
    x: state.veraX + Math.cos(angle) * 18,
    y: state.veraY + Math.sin(angle) * 18,
    vx: Math.cos(angle) * 620,
    vy: Math.sin(angle) * 620,
    r: 5,
  });
}

function flyVeraOut(state: GameState, dt: number): void {
  state.veraVy = -340;
  state.veraVx *= 0.9;
  state.veraX += state.veraVx * dt;
  state.veraY += state.veraVy * dt;
  if (state.veraY > -36) return;
  state.vera = false;
  state.veraLeaving = false;
  state.campaignStage = 'waves';
  state.campaignSector = 0;
  state.sector = 0;
  state.campaignWave = 1;
  state.waveSpawned = 0;
  state.waveNoted = false;
  state.introText = CAMPAIGN_SECTORS[0].intro;
  state.introTimer = 1.6;
  state.sectorBanner = 1.6;
  say(state, STORY.vera, PRISM_WARNING);
  presentComms(state);
}

export function tickCampaign(state: GameState, dt: number): void {
  if (state.mode !== 'playing' || state.runKind !== 'campaign') return;
  if (state.commsText) {
    state.hold = true;
    state.enemyBullets = [];
    return;
  }
  if (state.veraLeaving) {
    flyVeraOut(state, dt);
    return;
  }
  if (state.breakoutCleared && state.campaignStage === 'breakout') {
    state.vera = false;
    state.campaignStage = 'waves';
    state.campaignSector = 0;
    state.sector = 0;
    state.campaignWave = 1;
    state.waveSpawned = 0;
    state.waveNoted = false;
    state.introText = CAMPAIGN_SECTORS[0].intro;
    state.introTimer = 1.6;
    state.sectorBanner = 1.6;
    markCheckpoint(state, 'sector', 0);
    say(state, STORY.vera, PRISM_WARNING);
    presentComms(state);
    return;
  }
  if (state.vera) tickVera(state, dt);
  if (state.modTorpedo && state.campaignStage !== 'finale') {
    state.torpedoCooldown -= dt;
    if (state.torpedoCooldown <= 0) {
      state.torpedoCooldown = 1.35;
      state.missiles.push({
        x: state.shipX,
        y: state.shipY - 20,
        angle: -Math.PI / 2,
        targetId: null,
        boss: false,
        smoke: 0.05,
        age: 0,
      });
    }
  }
  if (state.campaignStage === 'breakout' && !state.breakoutBoss) tickTripwires(state, dt);
  if (state.introTimer > 0) {
    state.introTimer = Math.max(0, state.introTimer - dt);
    if (state.introTimer > 0) return;
  }
  if (state.campaignStage === 'shatter') {
    tickShatter(state, dt);
    return;
  }
  if (state.boss) {
    if (state.campaignStage === 'finale') tuneFinale(state);
    else if (state.campaignSector === 3 && !state.rigSplit && state.boss.hp < state.boss.maxHp * 0.5) {
      state.rigSplit = true;
      spawnGrunt(state, 'cruiser');
      spawnGrunt(state, 'cruiser');
    }
    return;
  }
  if (state.campaignStage === 'miniboss' || state.campaignStage === 'boss') {
    const place = STORY_SECTORS[state.campaignSector];
    const hangar = state.breakoutBoss;
    if (!hangar && !state.campaignBriefed) {
      state.campaignBriefed = true;
      say(state, place.faction, place.taunt);
    }
    if (presentComms(state)) return;
    if (state.campaignStage === 'miniboss') spawnBoss(state, place.mini, 42 + state.campaignSector * 6);
    else if (hangar) spawnHangarDoor(state);
    else spawnBoss(state, place.boss, state.campaignSector === 2 ? 90 : 64 + state.campaignSector * 12);
    if (state.campaignStage === 'boss') state.campaignBriefed = false;
    return;
  }
  if (state.campaignStage === 'finale') {
    if (presentComms(state)) return;
    spawnBoss(state, STORY.vera, 180);
    return;
  }
  if (state.campaignStage === 'breakout') tickRobots(state, dt);
  const goal = waveGoal(state);
  if (state.waveSpawned < goal) {
    state.spawnCooldown -= dt;
    if (state.spawnCooldown > 0) return;
    state.spawnCooldown = state.campaignStage === 'breakout' ? 0.45 : 0.62;
    spawnGrunt(state, shapesFor(state.campaignSector, state.waveSpawned));
    return;
  }
  if (state.enemies.length > 0) return;
  if (state.campaignStage === 'waves' && state.campaignWave === 1 && !state.waveNoted) {
    state.waveNoted = true;
    say(state, STORY.vera, WAVE_CLEAR);
  }
  if (presentComms(state)) return;
  if (state.campaignStage === 'breakout') {
    const cue = BREAKOUT_DIRECTIONS[state.campaignWave - 1];
    if (cue) {
      say(state, STORY.vera, cue);
      presentComms(state);
    }
    if (state.campaignWave < BREAKOUT_SECTIONS.length) {
      state.campaignWave += 1;
      state.waveSpawned = 0;
      state.spawnCooldown = 0.4;
      const section = BREAKOUT_SECTIONS[state.campaignWave - 1] ?? BREAKOUT_SECTIONS[2];
      state.introText = section;
      state.introTimer = 1.2;
      state.sectorBanner = 1.2;
      return;
    }
    state.campaignStage = 'boss';
    state.breakoutBoss = true;
    state.campaignBriefed = false;
    state.introText = 'Hangar doors';
    state.introTimer = 1.1;
    state.sectorBanner = 1.1;
    return;
  }
  if (state.campaignWave < 5) {
    state.campaignWave += 1;
    state.waveSpawned = 0;
    state.spawnCooldown = 0.7;
    state.introText = `${STORY_SECTORS[state.campaignSector].name} · wave ${state.campaignWave}`;
    state.introTimer = 0.8;
    return;
  }
  state.campaignStage = 'miniboss';
  state.campaignBriefed = false;
  state.waveSpawned = 0;
}

function tuneFinale(state: GameState): void {
  const boss = state.boss;
  if (!boss) return;
  const ratio = boss.hp / boss.maxHp;
  state.finaleDark = ratio <= 0.33;
  if (state.finaleDark && state.laserTimer <= 0) state.laserTimer = 8;
  boss.pattern = ratio > 0.66 ? 0 : ratio > 0.33 ? 2 : 1;
  const marks = [0.85, 0.72, 0.58, 0.45, 0.32, 0.2, 0.1];
  let gifts = 0;
  for (const mark of marks) if (ratio <= mark) gifts += 1;
  while (state.finaleGifts < gifts && state.finaleGifts < ALLY_RETURNS.length) {
    const ally = ALLY_RETURNS[state.finaleGifts];
    state.finaleGifts += 1;
    if (state.finaleGifts === 1) state.modFire = true;
    if (state.finaleGifts === 2) {
      state.modShield = true;
      state.shieldHits = 1;
    }
    if (state.finaleGifts === 3) state.modTorpedo = true;
    if (state.finaleGifts === 4) {
      state.modSides = true;
      state.sideStreams = true;
    }
    if (state.finaleGifts === 5) {
      state.modLaser = true;
      if (!state.inventory.includes('laser') && state.inventory.length < 3) state.inventory.push('laser');
    }
    say(state, ally.faction, ally.line);
    presentComms(state);
  }
}

function grantPrism(state: GameState): void {
  const index = state.campaignSector;
  const place = STORY_SECTORS[index];
  if (index === 0) state.modFire = true;
  if (index === 1) {
    state.modShield = true;
    state.shieldHits = 1;
  }
  if (index === 2) state.modTorpedo = true;
  if (index === 3) {
    state.modSides = true;
    state.sideStreams = true;
  }
  if (index === 4) state.modLaser = true;
  applyMods(state);
  if (index === 4) say(state, STORY.vera, SOCKET_LINE);
  else if (index < 5) say(state, STORY.vera, prismSocketLine(place.upgrade));
  presentComms(state);
}

/** After the sector boss falls. Returns true when the whole story is over. */
export function onCampaignBossDown(state: GameState): boolean {
  if (state.breakoutBoss) {
    state.breakoutBoss = false;
    state.breakoutCleared = true;
    state.vera = true;
    state.veraLeaving = false;
    state.veraX = state.shipX + 72;
    state.veraY = state.shipY - 36;
    state.veraVx = 0;
    state.veraVy = 0;
    state.veraCooldown = 0.6;
    state.campaignStage = 'breakout';
    state.enemies = [];
    state.enemyBullets = [];
    state.boss = null;
    say(state, STORY.vera, BREAKOUT_CLEAR);
    presentComms(state);
    return false;
  }
  if (state.campaignStage === 'shatter') {
    state.enemies = [];
    state.enemyBullets = [];
    state.beltCleared = true;
    state.shatterPhase = 'off';
    say(state, STORY.vera, SHATTER_LINES.done);
    presentComms(state);
    if (state.campaignSector < 3) {
      state.campaignSector = 3;
      state.sector = 3;
    }
    state.campaignStage = 'waves';
    state.campaignWave = 1;
    state.waveSpawned = 0;
    state.waveNoted = false;
    state.introText = CAMPAIGN_SECTORS[state.campaignSector].intro;
    state.introTimer = 1.6;
    state.sectorBanner = 1.6;
    markCheckpoint(state, 'sector', state.campaignSector);
    return false;
  }
  if (state.campaignStage === 'miniboss') {
    state.campaignStage = 'boss';
    state.waveSpawned = 0;
    state.introTimer = 0.3;
    state.enemies = [];
    state.enemyBullets = [];
    return false;
  }
  if (state.campaignStage === 'boss') {
    state.enemies = [];
    state.enemyBullets = [];
    grantPrism(state);
    if (state.campaignSector === 2 && !state.beltCleared) {
      state.campaignStage = 'shatter';
      state.shatterPhase = 'transit';
      state.shatterWarn = 0;
      state.campaignWave = 1;
      state.waveSpawned = 0;
      state.waveNoted = false;
      state.campaignBriefed = false;
      state.introText = `${SHATTER.name}. A quiet transit.`;
      state.introTimer = 1.2;
      state.sectorBanner = 1.2;
      state.spawnCooldown = 0.45;
      say(state, STORY.vera, SHATTER_LINES.open);
      return false;
    }
    if (state.campaignSector < STORY_SECTORS.length - 1) {
      state.campaignSector += 1;
      state.sector = state.campaignSector;
      state.campaignStage = 'waves';
      state.campaignWave = 1;
      state.waveSpawned = 0;
      state.introText = CAMPAIGN_SECTORS[state.campaignSector].intro;
      state.introTimer = 1.6;
      state.sectorBanner = 1.6;
      const open = sectorOpen(state.campaignSector);
      if (open && state.campaignSector !== 0) {
        say(state, STORY.vera, open);
        presentComms(state);
      }
      markCheckpoint(state, 'sector', state.campaignSector);
      return false;
    }
    markCheckpoint(state, 'finale', state.campaignSector);
    stripMods(state);
    state.vera = false;
    state.campaignStage = 'finale';
    state.introText = `${STORY.vera} takes the prisms.`;
    state.introTimer = 0.3;
    for (const line of BETRAYAL_LINES) say(state, line.name, { text: line.text, mood: line.mood });
    presentComms(state);
    return false;
  }
  if (state.campaignStage === 'finale') {
    state.campaignCleared = true;
    state.finaleDark = false;
    state.mode = 'over';
    state.introText = ENDING_LINES.join(' ');
    state.introTimer = 0;
    clearComms(state);
    return true;
  }
  return false;
}

export function campaignField(state: GameState, dt: number): void {
  if (state.runKind !== 'campaign' || state.mode !== 'playing') return;
  if (state.campaignStage === 'breakout' || state.campaignStage === 'finale' || state.campaignStage === 'shatter') return;
  if (state.campaignSector === 2) {
    state.shipX += Math.sin(state.time * 0.8) * 36 * dt;
  }
}

/** Death restart keeps the sector and puts the earned prisms back on the ship. */
export function resumeCampaign(state: GameState): void {
  state.commsName = '';
  state.commsText = '';
  state.commsMood = '';
  state.commsQueue = [];
  state.hold = false;
  state.finaleDark = false;
  state.rigSplit = false;
  state.waveSpawned = 0;
  state.shatterWarn = 0;
  if (state.campaignStage === 'shatter') {
    state.shatterPhase = 'transit';
    state.waveNoted = false;
    state.campaignBriefed = false;
    state.boss = null;
  }
  if (state.campaignStage === 'finale') {
    state.finaleGifts = 0;
    state.vera = false;
    stripMods(state);
    return;
  }
  if (!state.vera) {
    stripMods(state);
    return;
  }
  applyMods(state);
}

export function clearCampaignRun(state: GameState): void {
  state.vera = false;
  state.veraLeaving = false;
  state.breakoutBoss = false;
  state.campaignStage = 'waves';
  state.campaignWave = 1;
  state.finaleDark = false;
  state.finaleGifts = 0;
  state.rigSplit = false;
  state.shatterPhase = 'off';
  state.shatterWarn = 0;
  state.beltCleared = false;
  state.commsName = '';
  state.commsText = '';
  state.commsMood = '';
  state.commsQueue = [];
  state.hold = false;
  state.tripwires = [];
  state.robotTimer = 2.2;
  stripMods(state);
}

/** Start the saved sector, belt, or finale, then put the checkpoint stats back. */
export function resumeCheckpoint(state: GameState, saved: CampaignCheckpoint): void {
  if (saved.kind === 'finale') beginFinale(state);
  else if (saved.kind === 'breakout') beginBreakout(state);
  else if (saved.kind === 'shatter') beginShatter(state, saved.sector);
  else beginCampaign(state, saved.sector);
  state.score = saved.score;
  state.ammo = saved.ammo;
  state.lives = saved.lives;
  state.shieldHits = saved.shieldHits;
  if (saved.shieldHits > 0) state.modShield = true;
  state.checkpoint = {
    kind: saved.kind,
    sector: saved.sector,
    score: saved.score,
    ammo: saved.ammo,
    lives: saved.lives,
    shieldHits: saved.shieldHits,
  };
}

export async function loadCampaign(store: Kv): Promise<CampaignProgress> {
  return parseCampaign(await store.getItem(CAMPAIGN_KEY));
}

export async function saveCampaign(store: Kv, progress: CampaignProgress): Promise<void> {
  await store.setItem(CAMPAIGN_KEY, JSON.stringify(progress));
}

export function progressFromState(state: GameState): CampaignProgress {
  return {
    sector: state.campaignSector,
    cleared: state.campaignCleared,
    breakout: state.breakoutCleared || (state.campaignStage !== 'breakout' && !state.breakoutBoss),
    finale: state.campaignStage === 'finale' || state.campaignCleared,
    belt: state.beltCleared || state.campaignStage === 'shatter' || state.campaignSector > 2,
  };
}
