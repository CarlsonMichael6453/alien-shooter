import { nextWaveClearLine } from './waveClear';
import { MAX_BOSS_LOSSES, markCheckpoint } from './checkpoint';
import { START_LIVES } from './constants';
import { noteAmmoDouble, scaledHp, scaledSpeed } from './threat';
import type { CampaignCheckpoint, GameState, Tripwire } from './types';
import type { Speaker } from './story';
import type { Kv } from '../ui/kv';
import type { EnemyShape } from './types';
import {
  ALLY_RETURNS,
  AURELITH_LESSON,
  BETRAYAL_LINES,
  BREAKOUT_CLEAR,
  BREAKOUT_DIRECTIONS,
  BREAKOUT_SECTIONS,
  BREAKOUT_WIRES,
  DEEPMAW_PULL,
  DRIFT_OPEN,
  FINALE_DARK,
  HANGAR_TAUNT,
  HANGAR_VOICE,
  RIME_OPEN,
  TIDE_OPEN,
  ENDING_LINES,
  DARK_OPEN,
  ROSE_OPEN,
  prismSocketLine,
  SHATTER,
  SHATTER_LINES,
  SOCKET_LINE,
  STORY,
  STORY_SECTORS,
  VERA_JOIN,
  VERA_LEAVES,
  VERA_STAGE_FALLS,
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
  /** Only after the betrayal revelation has been read, not merely when finale is unlocked. */
  veraRevealed?: true;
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

/**
 * The story is the hook, so Campaign is open from the first launch. The old 5,000-point
 * gate is kept as CAMPAIGN_UNLOCK_SCORE for the label helpers below; nothing locks on it.
 */
export function campaignUnlocked(_bestScore = 0, _dev = false): boolean {
  return true;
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
export function devSectorFromLocation(search: string): number | 'breakout' | 'finale' | 'asteroids' | 'ending' | 'credits' | null {
  const raw = new URLSearchParams(search).get('sector');
  if (raw == null) return null;
  const text = raw.trim().toLowerCase();
  if (text === 'finale') return 'finale';
  if (text === 'breakout') return 'breakout';
  if (text === 'asteroids') return 'asteroids';
  // ?sector=ending and ?sector=credits both jump to the end of the campaign, which rolls the credits.
  if (text === 'ending') return 'ending';
  if (text === 'credits') return 'credits';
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
      ...(value.veraRevealed === true || value.cleared === true ? { veraRevealed: true as const } : {}),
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
  state.commsPortrait = '';
  state.commsQueue = [];
  state.commsHold = false;
  state.commsForm = -1;
  state.hold = false;
}

function lineParts(line: string | VeraLine): { text: string; mood: VeraMood | ''; form?: number } {
  if (typeof line === 'string') return { text: line, mood: '' };
  return { text: line.text, mood: line.mood, form: line.form };
}

/**
 * Queue a line. It stays hidden until a break calls presentComms. A held line stops the
 * fight while it is up; a bark (hold false) plays over live action at a calm moment.
 */
function say(state: GameState, name: string, line: string | VeraLine, portrait = '', hold = true): void {
  const parts = lineParts(line);
  const mood = name === STORY.vera ? parts.mood || 'neutral' : '';
  state.commsQueue.push({ name, text: parts.text, hold, mood, portrait, ...(parts.form != null ? { form: parts.form } : {}) });
}

/** A boss or mini-boss pilot speaks, with their portrait. */
function sayAs(state: GameState, voice: Speaker, text: string, hold = true): void {
  say(state, voice.name, text, voice.portrait, hold);
}

/** A short line that does not stop the action. Only for calm moments: a cleared screen or a won fight. */
function bark(state: GameState, name: string, line: string | VeraLine, portrait = ''): void {
  say(state, name, line, portrait, false);
}

type QueuedLine = GameState['commsQueue'][number];

function showLine(state: GameState, next: QueuedLine): void {
  state.commsName = next.name;
  state.commsText = next.text;
  state.commsMood = next.mood;
  state.commsPortrait = next.portrait ?? '';
  state.commsHold = next.hold;
  state.commsForm = next.form ?? -1;
}

/** Seconds a boss death plays out before any line can cover it. */
export const BOSS_FX_COMMS = 0.9;

function killPlaying(state: GameState): boolean {
  return state.bossFx != null && state.bossFx.t < BOSS_FX_COMMS;
}

/**
 * Show the next queued line. A held line freezes the sim so nothing is firing.
 * Returns true when a held line is on screen. A bark on screen returns false.
 */
function presentComms(state: GameState): boolean {
  // A held line waiting behind a bark cuts the bark short.
  if (state.commsText && !state.commsHold) {
    const waiting = state.commsQueue.findIndex((line) => line.hold);
    if (waiting >= 0) {
      state.commsQueue.splice(0, waiting);
      state.commsText = '';
    }
  }
  if (!state.commsText) {
    // A boss going down gets its moment before anyone talks over it.
    if (killPlaying(state)) return false;
    const next = state.commsQueue.shift();
    if (!next) return false;
    showLine(state, next);
  }
  if (!state.commsHold) return false;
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
    state.commsPortrait = '';
    state.commsHold = false;
    state.commsForm = -1;
    state.hold = false;
    return;
  }
  showLine(state, next);
  state.hold = next.hold;
  if (next.hold) state.enemyBullets = [];
}

function resetEncounter(state: GameState): void {
  state.bossLosses = 0;
  state.boss = null;
  state.enemies = [];
  state.enemyBullets = [];
  state.waveSpawned = 0;
  state.campaignWave = 1;
  state.rigSplit = false;
  state.finaleDark = false;
  state.finaleGifts = 0;
  state.finalePhase = 0;
  state.finalePower = -1;
  state.finalePowerTime = 0;
  state.finaleTaken = 0;
  state.finaleTransferGem = -1;
  state.finaleTransfer = 0;
  state.finalePowerCooldown = 0;
  state.campaignBriefed = false;
  state.waveNoted = false;
  state.shatterPhase = 'off';
  state.shatterWarn = 0;
  state.shatterQuiet = 0;
  state.levelBreak = 0;
  state.levelDone = '';
  state.levelNext = '';
  state.finaleDarkNoted = false;
  state.finaleStage = 0;
  state.novaFlash = 0;
}

/** Quiet time after a level ends, before the next level's opening lines. */
export const LEVEL_BREAK = 2;

/**
 * End a level: the "<name> complete" banner and two quiet seconds start once the
 * end-of-level lines (and Vera's exit) are done. Then `next` opens.
 */
function startLevelBreak(state: GameState, name: string, next: GameState['levelNext']): void {
  state.levelBreak = LEVEL_BREAK;
  state.levelDone = `${name} complete`;
  state.levelNext = next;
  state.enemyBullets = [];
}

/** The break is over: show the next level's title and play its opening lines. */
function openNextLevel(state: GameState): void {
  const next = state.levelNext;
  state.levelNext = '';
  state.levelDone = '';
  state.levelBreak = 0;
  if (next === 'shatter') {
    state.introText = `${SHATTER.name}. A quiet transit.`;
    state.introTimer = 1.6;
    state.sectorBanner = 1.6;
    state.spawnCooldown = 0.45;
    say(state, STORY.vera, SHATTER_LINES.open);
    presentComms(state);
    return;
  }
  if (next === 'stage') {
    // The next finale stage: one returning pilot joins and hands back their upgrade.
    setFinaleStage(state, state.finaleStage + 1, true);
    return;
  }
  if (next === 'ending') {
    finishFinale(state);
    return;
  }
  if (next === 'finale') {
    state.introText = `${STORY.vera} takes the Aureliths.`;
    state.introTimer = 0.3;
    for (const line of BETRAYAL_LINES) say(state, line.name, { text: line.text, mood: line.mood, form: line.form });
    presentComms(state);
    return;
  }
  state.introText = CAMPAIGN_SECTORS[state.campaignSector].intro;
  state.introTimer = 1.6;
  state.sectorBanner = 1.6;
  state.spawnCooldown = 0.5;
  if (queueSectorOpen(state, state.campaignSector)) presentComms(state);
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
  noteAmmoDouble(state);
}

function stripMods(state: GameState): void {
  state.modFire = false;
  state.modShield = false;
  state.modTorpedo = false;
  state.modSides = false;
  state.modLaser = false;
  state.modNova = false;
  state.novaTimer = 0;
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
  state.ammoDoubled = false;
  state.tripwireSide = 0;
  state.tripwireTimer = 0;
  spawnTripwire(state);
  markCheckpoint(state, 'breakout', 0);
  say(state, STORY.vera, BREAKOUT_WIRES);
  presentComms(state);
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
    hp: scaledHp(5, state),
    maxHp: scaledHp(5, state),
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
  // Vera flies the pilot's wing through Cinder Reach, until the first Aurelith is taken.
  if (index === 0) placeVera(state);
  else {
    state.vera = false;
    state.veraLeaving = false;
  }
  state.breakoutBoss = false;
  state.time = 0;
  state.score = 0;
  state.lives = state.lives > 0 ? state.lives : 3;
  state.ammoDoubled = false;
  grantPrior(state, index);
  const place = STORY_SECTORS[index];
  state.introText = CAMPAIGN_SECTORS[index].intro;
  state.introTimer = 1.8;
  state.sectorBanner = 1.8;
  state.spawnCooldown = 0.5;
  if (queueSectorOpen(state, index)) presentComms(state);
  markCheckpoint(state, 'sector', index);
}

/** Queue Vera's opening lines for a sector. Returns true when any were queued. */
function queueSectorOpen(state: GameState, index: number): boolean {
  const lines = sectorOpenLines(index);
  for (const line of lines) say(state, STORY.vera, line);
  return lines.length > 0;
}

function sectorOpenLines(index: number): VeraLine[] {
  // Sector 1 is where Vera teaches "Aurelith" and points at the Ember one.
  if (index === 0) return [...AURELITH_LESSON];
  if (index === 1) return [ROSE_OPEN];
  if (index === 2) return [TIDE_OPEN];
  if (index === 3) return [DRIFT_OPEN];
  if (index === 4) return [RIME_OPEN];
  if (index === 5) return [DARK_OPEN];
  return [];
}

/** The finale is seven stages against the Prism Engine. */
export const FINALE_STAGES = 7;
/** Prism Engine HP per stage as first shipped (before threat scaling): the floor a stage eases down to. */
export const FINALE_STAGE_FLOOR = [54, 58, 62, 66, 70, 74, 96] as const;
/**
 * Prism Engine HP per stage (before threat scaling). Stage 1 is a bare ship, so it is the
 * softest; every stage after it hands back an upgrade and a wingmate, so the pilot hits
 * harder each time and the Engine has to grow faster than that for the fight to build.
 */
export const FINALE_STAGE_HP = [60, 180, 235, 340, 500, 645, 870] as const;

/** Share of a finale stage's health each retry in a row takes off, down to the first-shipped pool. */
export const FINALE_MERCY_STEP = 0.4;

/** Health of a finale stage after `losses` retries in a row at it. */
export function finaleStageHp(stage: number, losses = 0): number {
  const at = Math.max(1, Math.min(FINALE_STAGES, Math.floor(stage))) - 1;
  const eased = Math.round(FINALE_STAGE_HP[at] * (1 - FINALE_MERCY_STEP * Math.max(0, Math.floor(losses))));
  return Math.max(Math.min(FINALE_STAGE_FLOOR[at], FINALE_STAGE_HP[at]), eased);
}

/**
 * How much faster the Engine fires its stolen power in each stage: the same patterns,
 * closer together. 1 is the first-shipped pace.
 */
export const FINALE_STAGE_TEMPO = [1, 1, 1, 1, 1, 1, 1.25] as const;

export function finaleTempo(stage: number): number {
  return FINALE_STAGE_TEMPO[Math.max(1, Math.min(FINALE_STAGES, Math.floor(stage))) - 1];
}
/**
 * Rounds a finale started from the world list opens with, at least. Pilots who fly in through
 * the worlds bring thousands; the first-run stock would run dry against the later stages.
 */
export const FINALE_LIST_AMMO = 1000;
/** Short quiet beat between finale stages, after Vera's line and the pilot's exit. */
export const FINALE_STAGE_BREAK = 1.2;
/** Seconds between Red Nova bursts. */
export const NOVA_WAIT = 5.5;

/** The Aurelith power the Engine leans on in a stage. Stage 1 is Vera's own spread; stage 7 cycles all six. */
export function finaleStagePower(stage: number): number {
  if (stage <= 1) return -1;
  return Math.min(FINALE_POWERS.length - 1, stage - 2);
}

/**
 * Enter a finale stage. Every stage keeps the upgrades handed back before it, and stage n
 * (2 to 7) brings the pilot of sector n-1 onto your wing with that sector's upgrade.
 */
function setFinaleStage(state: GameState, stage: number, join: boolean): void {
  const at = Math.max(1, Math.min(FINALE_STAGES, Math.floor(stage)));
  state.finaleStage = at;
  state.campaignWave = at;
  // A stage starts at full health. A retry counts its losses after this (resumeCheckpoint).
  state.bossLosses = 0;
  // Prism Engine frames: calm in stage 1, attack poses in 2 to 6, cracked in the last stage.
  state.finalePhase = at <= 1 ? 1 : at >= FINALE_STAGES ? 3 : 2;
  state.finalePower = finaleStagePower(at);
  state.finalePowerTime = 0;
  state.finalePowerCooldown = 0;
  state.finaleGifts = at - 1;
  state.finaleDark = false;
  // One gem leaves her ship for each pilot who has handed a power back. A pilot who joins now
  // still has theirs in her ship until it arrives (tickGemTransfer); a restart finds it gone.
  state.finaleTaken = Math.max(0, at - (join ? 2 : 1));
  state.finaleTransferGem = -1;
  state.finaleTransfer = 0;
  state.boss = null;
  state.enemies = [];
  state.enemyBullets = [];
  grantPrior(state, Math.min(5, at - 1));
  state.modNova = at >= FINALE_STAGES;
  state.novaTimer = 2.5;
  state.veraLeaving = false;
  if (at >= 2) {
    placeVera(state);
    if (join) {
      const ally = ALLY_RETURNS[at - 2];
      sayAs(state, STORY_SECTORS[at - 2].bossVoice, ally.line);
      presentComms(state);
    }
    markCheckpoint(state, 'finale', state.campaignSector);
  } else state.vera = false;
}

/** The returning pilot on your wing this stage, as a sector index, or -1. */
export function finaleAlly(state: GameState): number {
  if (state.campaignStage !== 'finale' || !state.vera || state.finaleStage < 2) return -1;
  return state.finaleStage - 2;
}

function finishFinale(state: GameState): void {
  state.campaignCleared = true;
  state.finaleDark = false;
  state.vera = false;
  state.veraLeaving = false;
  state.mode = 'over';
  state.introText = ENDING_LINES.join(' ');
  state.introTimer = 0;
  clearComms(state);
}

/** Dev jump: the campaign as it stands the moment the Prism Engine falls. */
export function beginEnding(state: GameState): void {
  beginFinale(state);
  finishFinale(state);
}

export function beginFinale(state: GameState, stage = 1): void {
  resetEncounter(state);
  clearComms(state);
  stripMods(state);
  state.ammoDoubled = false;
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
  // A retry or Continue sets the saved count after this (resumeCheckpoint).
  state.ammo = Math.max(state.ammo, FINALE_LIST_AMMO);
  state.introText = `${STORY.vera} and the ${STORY.engine}.`;
  state.introTimer = 0.4;
  state.sectorBanner = 0.4;
  state.spawnCooldown = 0.4;
  state.finaleStage = 1;
  state.campaignWave = 1;
  if (stage <= 1) {
    for (const line of BETRAYAL_LINES) say(state, line.name, { text: line.text, mood: line.mood, form: line.form });
    presentComms(state);
    markCheckpoint(state, 'finale', state.campaignSector);
    return;
  }
  // Resuming mid-fight: skip the betrayal and rejoin the saved stage with its pilot.
  setFinaleStage(state, stage, true);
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
  state.ammoDoubled = false;
  grantPrior(state, Math.max(3, keep));
  enterShatter(state);
  markCheckpoint(state, 'shatter', state.campaignSector);
}

function enterShatter(state: GameState): void {
  state.campaignStage = 'shatter';
  state.shatterPhase = 'transit';
  state.shatterWarn = 0;
  state.shatterQuiet = 0;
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

/** Rosefall ships' first shot. Was 0.85; eased with the dart gun so the second world is a step up, not a wall. */
export const ROSE_OPENING_GUN = 1.1;

/**
 * Seconds until a fresh grunt's first shot. Every ship fires. Rocks are asteroids and stay silent,
 * except Tidehollow's urchin pods and Hollow Drift's vein chunks, which spit. Rosefall and Umbral
 * ships open fire a little sooner.
 */
export function openingGun(sector: number, shape: EnemyShape): number {
  if (shape === 'rock') return sector === 2 || sector === 3 ? 1.6 : 999;
  if (sector === 1 && (shape === 'saucer' || shape === 'dart' || shape === 'cruiser')) return ROSE_OPENING_GUN;
  if (sector === 5 && (shape === 'cruiser' || shape === 'carrier')) return 1.05;
  if (shape === 'weaver') return 0.7;
  if (shape === 'mine') return 1;
  if (shape === 'robot') return 0.45;
  if (shape === 'dart') return 1.1;
  if (shape === 'lance') return 1.3;
  return 1.4;
}

export function spawnGrunt(state: GameState, shape: EnemyShape): void {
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
    hp: scaledHp(shape === 'cruiser' ? 8 : shape === 'lance' || shape === 'robot' ? 4 : shape === 'mine' ? 2 : 3, state),
    maxHp: scaledHp(shape === 'cruiser' ? 8 : shape === 'lance' || shape === 'robot' ? 4 : shape === 'mine' ? 2 : 3, state),
    gun: openingGun(state.campaignSector, shape),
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
  } else if (spawned.shape === 'robot') {
    // A walker's phase is its muzzle beam, lit for a moment after each shot. It walks in dark.
    spawned.phase = 0;
  }
  spawned.vy = scaledSpeed(spawned.vy, state);
  state.waveSpawned += 1;
}

const HANGAR_DOOR_HP = 160;

/** Wall turrets that guard the hangar door. Each takes this many hits. */
export const TURRET_HP = 6;

function spawnHangarDoor(state: GameState): void {
  state.enemies = state.enemies.filter((enemy) => enemy.shape !== 'robot');
  state.tripwires = [];
  // Two Azhurel wall turrets, one per wall, firing short aimed bursts in turn.
  const rows = [state.height * 0.46, state.height * 0.58];
  for (const side of [0, 1] as const) {
    const x = side === 0 ? 16 : state.width - 16;
    state.enemies.push({
      id: state.nextId++,
      kind: 'alien',
      shape: 'turret',
      x,
      y: rows[side],
      baseX: x,
      vx: 0,
      vy: 0,
      r: 15,
      rot: side === 0 ? 0 : Math.PI,
      rotSpeed: 0,
      phase: 0,
      wobbleAmp: 0,
      wobbleFreq: 1,
      tint: 0.3,
      score: 60,
      hp: TURRET_HP,
      maxHp: TURRET_HP,
      // Staggered so the walls take turns.
      gun: side === 0 ? 2.4 : 4.2,
    });
  }
  state.boss = {
    hp: scaledHp(HANGAR_DOOR_HP, state),
    maxHp: scaledHp(HANGAR_DOOR_HP, state),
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

/**
 * Base hit points for a sector's boss or mini-boss, before threat scaling. Endless uses the
 * same table without the campaign scale.
 */
export function bossPool(sector: number, mini: boolean): number {
  if (mini) return 42 + sector * 6;
  return sector === 2 ? 90 : 64 + sector * 12;
}

/**
 * Campaign bosses carry more health than the shared pool: at the pool they fell in 2 to 11
 * seconds of fighting, before most of their attacks had been seen. Mini-bosses get less of a
 * raise, since losing to one still sends the pilot back to the sector's first wave.
 */
export const CAMPAIGN_BOSS_SCALE = 2.5;
export const CAMPAIGN_MINI_SCALE = 1.5;
/**
 * Each retry in a row at a sector boss takes this share off its health, down to the floor,
 * which is the old pool. The longer fight is for pilots who can take it; nobody is walled by it.
 */
export const BOSS_MERCY_STEP = 0.15;
export const BOSS_MERCY_FLOOR = 0.4;

/** Share of a sector boss's health left after `losses` retries in a row. */
export function bossMercy(losses: number): number {
  return Math.max(BOSS_MERCY_FLOOR, 1 - BOSS_MERCY_STEP * Math.max(0, Math.floor(losses)));
}

export function campaignBossHp(sector: number, mini: boolean, losses = 0): number {
  if (mini) return Math.round(bossPool(sector, true) * CAMPAIGN_MINI_SCALE);
  return Math.round(bossPool(sector, false) * CAMPAIGN_BOSS_SCALE * bossMercy(losses));
}

export function spawnBoss(state: GameState, name: string, hp: number): void {
  state.enemies = [];
  const scaled = scaledHp(hp, state);
  state.boss = {
    hp: scaled,
    maxHp: scaled,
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
    // Painted sector bosses open in their attack pose: a wind-up before the first volley.
    tell: 0.55,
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

/** Warning flash that already followed the quiet line. */
export const SHATTER_QUIET_WARN = 0.7;
/** Extra empty time after that line, before any rocks or hazards. */
export const SHATTER_QUIET_EXTRA = 3;

function tickShatter(state: GameState, dt: number): void {
  if (state.shatterPhase === 'transit') {
    if (state.waveSpawned < SHATTER_TRANSIT_GOAL) {
      state.spawnCooldown -= dt;
      if (state.spawnCooldown > 0) return;
      state.spawnCooldown = 0.55;
      spawnGrunt(state, state.waveSpawned % 2 === 0 ? 'dart' : 'saucer');
      return;
    }
    if (state.enemies.length > 0) return;
    if (!state.waveNoted) {
      state.waveNoted = true;
      state.shatterQuiet = SHATTER_QUIET_EXTRA;
      bark(state, STORY.vera, SHATTER_LINES.before);
    }
    if (presentComms(state)) return;
    if (state.shatterQuiet > 0) {
      state.shatterQuiet = Math.max(0, state.shatterQuiet - dt);
      if (state.shatterQuiet > 0) return;
    }
    state.shatterPhase = 'warn';
    state.shatterWarn = SHATTER_QUIET_WARN;
    state.shake = 1;
    say(state, STORY.vera, SHATTER_LINES.warn);
    presentComms(state);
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

/** Waves in one story sector. The mini-boss sits after the fifth, then five more, then the boss. */
export const SECTOR_WAVE_COUNT = 10;
export const SECTOR_MINIBOSS_WAVE = 5;
/** Checkpoint wave that means "at the sector boss": one past the last wave. */
export const SECTOR_BOSS_CHECKPOINT = SECTOR_WAVE_COUNT + 1;
/** Grunts in the Shatter Belt transit before Vera's quiet line. Was 12. */
export const SHATTER_TRANSIT_GOAL = 24;

/** Enemy count for a sector wave. The second half reshuffles the first half's counts. */
export function campaignWaveGoal(wave: number): number {
  if (wave <= SECTOR_MINIBOSS_WAVE) return 6 + wave;
  const remix = [8, 11, 7, 10, 9];
  return remix[wave - SECTOR_MINIBOSS_WAVE - 1] ?? 9;
}

function waveGoal(state: GameState): number {
  // Breakout is the teacher: fewer, slower first waves than any sector.
  if (state.campaignStage === 'breakout') return state.campaignWave === 1 ? 8 : 12;
  return campaignWaveGoal(state.campaignWave);
}

export function shapesFor(sector: number, index: number, wave = 1): EnemyShape {
  // The second half leads with the next shape in the mix so it is not a copy of the first half.
  const n = wave > SECTOR_MINIBOSS_WAVE ? index + 1 : index;
  // Cinder Reach brings in an Ember Brute from wave 2 on, so the first wave stays gentle.
  if (sector === 0) return wave >= 2 && n % 4 === 3 ? 'cruiser' : n % 3 === 0 ? 'weaver' : n % 3 === 1 ? 'dart' : 'saucer';
  if (sector === 1) return n % 3 === 0 ? 'saucer' : n % 3 === 1 ? 'dart' : 'cruiser';
  if (sector === 2) return n % 4 === 0 ? 'lance' : n % 3 === 0 ? 'rock' : n % 3 === 1 ? 'dart' : 'saucer';
  if (sector === 3) return n % 3 === 0 ? 'mine' : n % 2 === 0 ? 'rock' : 'cruiser';
  if (sector === 4) return n % 3 === 0 ? 'lance' : n % 2 === 0 ? 'cruiser' : 'dart';
  // Umbral Deep sends a Gloom Lancer diver among the walkers from wave 2 on.
  if (sector === 5) return wave >= 2 && n % 4 === 3 ? 'lance' : n % 3 === 0 ? 'robot' : n % 3 === 1 ? 'cruiser' : 'carrier';
  return n % 2 === 0 ? 'dart' : 'saucer';
}

/** Vera joins the pilot's wing: beside the ship, quiet for a moment before she fires. */
function placeVera(state: GameState): void {
  state.vera = true;
  state.veraLeaving = false;
  state.veraX = state.shipX + 72;
  state.veraY = state.shipY - 36;
  state.veraVx = 0;
  state.veraVy = 0;
  state.veraCooldown = 0.6;
}

/** Vera is on the pilot's wing from the escape until the first Aurelith. */
function veraFliesWith(state: GameState): boolean {
  return state.runKind === 'campaign' && state.campaignSector === 0 && (state.campaignStage === 'waves' || state.campaignStage === 'miniboss' || state.campaignStage === 'boss');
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
  const ally = finaleAlly(state);
  const cinderWing = veraFliesWith(state) && !state.levelNext && !state.veraLeaving && !(state.commsText && state.commsHold);
  if (cinderWing) {
    // Two bolts together, instead of one every 0.7 s. Same long-run shot budget,
    // unchanged hit circles/damage, no interception or broad boss-wave clears.
    if (state.bullets.length >= 70) return;
    state.veraCooldown = 1.4;
    for (const side of [-1, 1]) {
      const sx = state.veraX + Math.cos(angle) * 18 - Math.sin(angle) * side * 7;
      const sy = state.veraY + Math.sin(angle) * 18 + Math.cos(angle) * side * 7;
      const aim = Math.atan2(targetY - sy, targetX - sx);
      state.bullets.push({ id: state.nextId++, x: sx, y: sy, vx: Math.cos(aim) * 620,
        vy: Math.sin(aim) * 620, r: 5, tint: '#53E5CF', veraAssist: true });
    }
    return;
  }
  state.veraCooldown = ally >= 0 ? 0.95 : 0.7;
  state.bullets.push({
    ...(ally >= 0 ? { tint: ALLY_COLORS[ally] } : {}),
    id: state.nextId++,
    x: state.veraX + Math.cos(angle) * 18,
    y: state.veraY + Math.sin(angle) * 18,
    vx: Math.cos(angle) * 620,
    vy: Math.sin(angle) * 620,
    r: 5,
  });
}

/** Shot colours for the returning pilots, in sector order. */
export const ALLY_COLORS = ['#FF8A3D', '#FF6FB5', '#3FD0EE', '#4FE3A8', '#DDF4FF', '#FF2A2A'] as const;

/** Marshal Nox's Red Nova: a ring of red shots from the ship that also wipes nearby enemy fire. */
function tickNova(state: GameState, dt: number): void {
  state.novaFlash = Math.max(0, state.novaFlash - dt);
  if (!state.modNova || !state.boss) return;
  state.novaTimer -= dt;
  if (state.novaTimer > 0) return;
  state.novaTimer = NOVA_WAIT;
  state.novaFlash = 0.5;
  const count = 12;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
    state.bullets.push({ id: state.nextId++, x: state.shipX, y: state.shipY, vx: Math.cos(angle) * 520, vy: Math.sin(angle) * 520, r: 5, tint: ALLY_COLORS[5] });
  }
  state.enemyBullets = state.enemyBullets.filter((shot) => Math.hypot(shot.x - state.shipX, shot.y - state.shipY) > 110);
}

/** Vera's exit after the first Aurelith: she climbs off the top of the screen, then the next sector's briefing plays. */
function flyVeraOut(state: GameState, dt: number): void {
  state.veraVy = Math.max(-460, state.veraVy - 900 * dt);
  state.veraVx *= 0.9;
  state.veraX += state.veraVx * dt;
  state.veraY += state.veraVy * dt;
  if (state.veraY > -36) return;
  state.vera = false;
  state.veraLeaving = false;
  // The level-complete break and the next sector's briefing follow.
}

export function tickCampaign(state: GameState, dt: number): void {
  if (state.mode !== 'playing' || state.runKind !== 'campaign') return;
  // A boss just went down: let the explosion play before the story moves on.
  if (killPlaying(state)) return;
  if (state.commsText && state.commsHold) {
    state.hold = true;
    state.enemyBullets = [];
    return;
  }
  // Lines held back while a boss blew up show now.
  if (state.bossFx && !state.commsText && state.commsQueue.length > 0 && presentComms(state)) return;
  if (state.veraLeaving) {
    flyVeraOut(state, dt);
    return;
  }
  if (state.levelNext) {
    // Level complete: a quiet beat with no waves and no comms.
    if (state.vera) tickVera(state, dt);
    state.enemyBullets = [];
    state.levelBreak = Math.max(0, state.levelBreak - dt);
    if (state.levelBreak > 0) return;
    openNextLevel(state);
    return;
  }
  if (state.breakoutCleared && state.campaignStage === 'breakout') {
    // Vera stays: she flies the pilot's wing through Cinder Reach.
    state.campaignStage = 'waves';
    state.campaignSector = 0;
    state.sector = 0;
    state.campaignWave = 1;
    state.waveSpawned = 0;
    state.waveNoted = false;
    markCheckpoint(state, 'sector', 0);
    startLevelBreak(state, 'Breakout', 'sector');
    return;
  }
  if (state.vera) tickVera(state, dt);
  if (state.campaignStage === 'finale') tickNova(state, dt);
  if (state.modTorpedo && (state.campaignStage !== 'finale' || state.boss)) {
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
        earned: true,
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
    if (state.campaignStage === 'finale') tuneFinale(state, dt);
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
    if (!state.campaignBriefed) {
      state.campaignBriefed = true;
      if (hangar) sayAs(state, HANGAR_VOICE, HANGAR_TAUNT);
      else if (state.campaignStage === 'miniboss') sayAs(state, place.miniVoice, place.miniLine);
      else {
        sayAs(state, place.bossVoice, place.taunt);
        if (state.campaignSector === 2) say(state, STORY.vera, DEEPMAW_PULL);
      }
    }
    if (presentComms(state)) return;
    // Mini-bosses use the sector's `mini` name and a smaller pool. Swap the painted sprite later without changing this handoff.
    if (state.campaignStage === 'miniboss') spawnBoss(state, place.mini, campaignBossHp(state.campaignSector, true));
    else if (hangar) spawnHangarDoor(state);
    else spawnBoss(state, place.boss, campaignBossHp(state.campaignSector, false, state.bossLosses));
    if (state.campaignStage === 'boss') state.campaignBriefed = false;
    return;
  }
  if (state.campaignStage === 'finale') {
    if (presentComms(state)) return;
    const stage = Math.max(1, state.finaleStage);
    spawnBoss(state, STORY.vera, finaleStageHp(stage, state.bossLosses));
    state.introText = `${STORY.engine} · stage ${stage} of ${FINALE_STAGES}`;
    // The newest pilot's gem is still in her ship as it arrives. Its light now flies to yours.
    if (stage >= 2 && state.finaleTaken < stage - 1) {
      state.finaleTransferGem = stage - 2;
      state.finaleTransfer = 0;
    }
    return;
  }
  if (state.campaignStage === 'breakout') tickRobots(state, dt);
  const goal = waveGoal(state);
  if (state.waveSpawned < goal) {
    state.spawnCooldown -= dt;
    if (state.spawnCooldown > 0) return;
    state.spawnCooldown = state.campaignStage === 'breakout' ? 0.75 : 0.62;
    spawnGrunt(state, shapesFor(state.campaignSector, state.waveSpawned, state.campaignWave));
    state.waveClearCued = false;
    return;
  }
  if (state.enemies.length > 0) return;
  if (!state.waveClearCued) {
    state.waveClearCued = true;
    state.cues.waveClear += 1;
  }
  if (state.campaignStage === 'waves' && state.campaignWave === 1 && !state.waveNoted) {
    state.waveNoted = true;
    const clear = nextWaveClearLine(() => state.rng.next());
    if (clear) bark(state, STORY.vera, clear);
  }
  if (presentComms(state)) return;
  if (state.campaignStage === 'breakout') {
    const cue = BREAKOUT_DIRECTIONS[state.campaignWave - 1];
    if (cue) {
      // The last direction leads straight into the hangar doors, so it holds like a boss intro.
      if (state.campaignWave < BREAKOUT_SECTIONS.length) bark(state, STORY.vera, cue);
      else say(state, STORY.vera, cue);
      presentComms(state);
    }
    if (state.campaignWave < BREAKOUT_SECTIONS.length) {
      state.campaignWave += 1;
      state.waveSpawned = 0;
      state.spawnCooldown = 0.4;
      if (state.campaignWave === 2) {
        // The plan's guaranteed shield orb: wave 2 teaches dodging under fire.
        state.pickups.push({
          id: state.nextId++,
          kind: 'shield',
          amount: 0,
          x: state.width / 2,
          y: -26,
          vy: 72,
          r: 22,
          spin: 0,
        });
      }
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
  if (state.campaignWave === SECTOR_MINIBOSS_WAVE) {
    state.campaignStage = 'miniboss';
    state.campaignBriefed = false;
    state.waveSpawned = 0;
    return;
  }
  if (state.campaignWave < SECTOR_WAVE_COUNT) {
    state.campaignWave += 1;
    state.waveSpawned = 0;
    state.spawnCooldown = 0.7;
    state.introText = `${STORY_SECTORS[state.campaignSector].name} · wave ${state.campaignWave}`;
    state.introTimer = 0.8;
    return;
  }
  state.campaignStage = 'boss';
  state.campaignBriefed = false;
  state.waveSpawned = 0;
  // The boss has its own checkpoint: losing to it retries the fight, not the five waves before it.
  state.bossLosses = 0;
  markCheckpoint(state, 'sector', state.campaignSector);
  if (state.checkpoint) state.checkpoint.wave = SECTOR_BOSS_CHECKPOINT;
}

/**
 * Vera's six stolen powers, in the order she cycles them in Phase 2.
 * Each attack is rendered entirely in its Aurelith's colour — the colour is
 * the telegraph's first layer, so the player reads the power before it fires.
 */
export const FINALE_POWERS = [
  { name: 'Ember', color: '#E25822' },
  { name: 'Bloom', color: '#FF4FA3' },
  { name: 'Tide', color: '#1E9BB5' },
  { name: 'Drift', color: '#3FD9A0' },
  { name: 'Rime', color: '#E7F7FF' },
  { name: 'Umbral', color: '#E10600' },
] as const;

/**
 * A pilot takes their power back: the gem glows in Vera's ship (until GEM_LIFT), its light flies
 * to the player's ship (GEM_FLIGHT), and lands as a ring (until GEM_TRANSFER). The socket is
 * empty from the moment the light leaves it.
 */
export const GEM_LIFT = 0.5;
export const GEM_FLIGHT = 0.8;
export const GEM_TRANSFER = 1.7;

function tickGemTransfer(state: GameState, dt: number): void {
  const gem = state.finaleTransferGem;
  if (gem < 0) return;
  state.finaleTransfer += dt;
  if (state.finaleTransfer >= GEM_LIFT && state.finaleTaken < gem + 1) {
    state.finaleTaken = gem + 1;
    state.cues.powerPickup += 1;
  }
  if (state.finaleTransfer >= GEM_TRANSFER) {
    state.finaleTransferGem = -1;
    state.finaleTransfer = 0;
  }
}

/** Wind-up before a channelled power fires. Vera only glows in its colour. */
export const FINALE_TELEGRAPH = 0.9;
/** Seconds Vera channels each power before cycling to the next. */
export const FINALE_POWER_SPAN = 4.2;

function fireFinaleBullet(
  state: GameState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string,
  r = 5,
  homing?: number,
): void {
  if (state.enemyBullets.length > 48) return;
  state.enemyBullets.push({ id: state.nextId++, x, y, vx, vy, r, color, ...(homing != null ? { homing } : {}) });
}

function fireFinaleSpread(state: GameState, x: number, y: number, count: number, width: number, speed: number, color: string): void {
  const start = -width / 2;
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const angle = Math.PI / 2 + start + t * width;
    fireFinaleBullet(state, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, color);
  }
}

function dropFinaleAid(state: GameState, kind: 'shield' | 'ammo'): void {
  state.pickups.push({
    id: state.nextId++,
    kind,
    amount: kind === 'ammo' ? 100 : 0,
    x: state.width / 2,
    y: 90,
    vy: 72,
    r: 22,
    spin: 0,
  });
}

/** One channelled power's attack, fired from Vera in its Aurelith colour. */
function tickFinalePower(state: GameState, dt: number): void {
  const boss = state.boss;
  if (!boss) return;
  state.finalePowerTime += dt;
  if (state.finalePowerTime >= FINALE_POWER_SPAN) {
    state.finalePowerTime = 0;
    // Each stage leans on one power; the last stage cycles all six.
    state.finalePower = state.finaleStage >= FINALE_STAGES ? (state.finalePower + 1) % FINALE_POWERS.length : finaleStagePower(state.finaleStage);
    state.finalePowerCooldown = 0;
    return;
  }
  if (state.finalePowerTime < FINALE_TELEGRAPH) return;
  state.finalePowerCooldown -= dt;
  if (state.finalePowerCooldown > 0) return;
  const power = FINALE_POWERS[state.finalePower];
  const tempo = finaleTempo(state.finaleStage);
  const cx = boss.x;
  const cy = boss.y + 36;
  if (state.finalePower === 0) {
    // Ember: orange fire barrage, wide fans of ember shots.
    state.finalePowerCooldown = 0.55;
    fireFinaleSpread(state, cx, cy, 5, 0.9, 175, power.color);
  } else if (state.finalePower === 1) {
    // Bloom: pink petal shots swinging in pairs.
    state.finalePowerCooldown = 0.28;
    const swing = Math.sin(state.finalePowerTime * 3.2) * 0.7;
    for (const sign of [1, -1]) {
      const angle = Math.PI / 2 + swing * sign;
      fireFinaleBullet(state, cx, cy, Math.cos(angle) * 165, Math.sin(angle) * 165, power.color);
    }
  } else if (state.finalePower === 2) {
    // Tide: teal aimed bursts, with a homing torpedo every other volley.
    state.finalePowerCooldown = 0.85;
    const dx = state.shipX - cx;
    const dy = state.shipY - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const base = Math.atan2(dy, dx);
    for (const off of [-0.16, 0, 0.16]) {
      fireFinaleBullet(state, cx, cy, Math.cos(base + off) * 190, Math.sin(base + off) * 190, power.color);
    }
    if (Math.floor((state.finalePowerTime * tempo) / 0.85) % 2 === 0) {
      fireFinaleBullet(state, cx, cy, (dx / dist) * 150, (dy / dist) * 150, power.color, 6, 1.6);
    }
  } else if (state.finalePower === 3) {
    // Drift: turquoise-green crystal rocks hurled from the Engine.
    state.finalePowerCooldown = 1.0;
    for (const off of [-26, 26]) {
      state.enemies.push({
        id: state.nextId++,
        kind: 'asteroid',
        shape: 'rock',
        x: cx + off,
        y: cy,
        baseX: cx + off,
        vx: off * 1.6,
        vy: 120,
        r: 14,
        rot: 0,
        rotSpeed: 1.4,
        phase: 0,
        wobbleAmp: 0,
        wobbleFreq: 1,
        tint: 0.85,
        score: 15,
        hp: 2,
        maxHp: 2,
        gun: 999,
      });
    }
    // Rocks can be shot down, so on their own they never pressed the pilot: every second
    // throw also sends a burst of crystal shards at the ship.
    if (Math.floor((state.finalePowerTime * tempo) / 1.0) % 2 === 1) {
      const base = Math.atan2(state.shipY - cy, state.shipX - cx);
      for (const off of [-0.14, 0, 0.14]) {
        fireFinaleBullet(state, cx, cy, Math.cos(base + off) * 180, Math.sin(base + off) * 180, power.color);
      }
    }
  } else if (state.finalePower === 4) {
    // Rime: ice-white columns, always leaving the column nearest the ship open.
    state.finalePowerCooldown = 1.15;
    const columns = [0.12, 0.3, 0.48, 0.66, 0.84];
    let gap = 0;
    let best = Infinity;
    columns.forEach((frac, index) => {
      const d = Math.abs(state.width * frac - state.shipX);
      if (d < best) {
        best = d;
        gap = index;
      }
    });
    columns.forEach((frac, index) => {
      if (index === gap) return;
      fireFinaleBullet(state, state.width * frac, cy, 0, 200, power.color);
    });
  } else {
    // Umbral: heavy red shots in a tight group, under the darkness pulse.
    state.finalePowerCooldown = 1.25;
    const dx = state.shipX - cx;
    const dy = state.shipY - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const base = Math.atan2(dy, dx);
    for (const off of [-0.08, 0, 0.08]) {
      fireFinaleBullet(state, cx, cy, Math.cos(base + off) * 150, Math.sin(base + off) * 150, power.color, 7);
    }
  }
  state.finalePowerCooldown /= tempo;
}

function tuneFinale(state: GameState, dt: number): void {
  const boss = state.boss;
  if (!boss) return;
  tickGemTransfer(state, dt);
  const stage = Math.max(1, state.finaleStage);
  state.finalePhase = stage <= 1 ? 1 : stage >= FINALE_STAGES ? 3 : 2;
  // The last stage is fought in the dark. The pilot keeps their own guns: the laser is in
  // the item slots like any other stage, to fire when they choose.
  state.finaleDark = stage >= FINALE_STAGES;
  if (state.finaleDark && !state.finaleDarkNoted) {
    state.finaleDarkNoted = true;
    say(state, STORY.vera, FINALE_DARK);
    presentComms(state);
  }
  if (stage <= 1) {
    // Stage 1, the Wingman: her own spread, the moves she flew beside you.
    boss.pattern = 0;
    return;
  }
  // Stages 2 to 7: she channels a stolen power; campaign code fires it.
  boss.pattern = 3;
  tickFinalePower(state, dt);
}

function grantPrism(state: GameState): void {
  const index = state.campaignSector;
  const place = STORY_SECTORS[index];
  if (index === 0) state.modFire = true;
  if (index === 1) {
    state.modShield = true;
    // Never wipe a power-up shield the pilot is already holding.
    state.shieldHits = Math.max(1, state.shieldHits);
  }
  if (index === 2) state.modTorpedo = true;
  if (index === 3) {
    state.modSides = true;
    state.sideStreams = true;
  }
  if (index === 4) state.modLaser = true;
  applyMods(state);
  noteAmmoDouble(state);
  if (index === 0 && state.vera) {
    // The first Aurelith: Vera heads back to base. She flies off once the line is read.
    say(state, STORY.vera, VERA_LEAVES);
    state.veraLeaving = true;
  } else if (index === 4) say(state, STORY.vera, SOCKET_LINE);
  else if (index < 5) say(state, STORY.vera, prismSocketLine(place.upgrade));
  presentComms(state);
}

/** After the sector boss falls. Returns true when the whole story is over. */
export function onCampaignBossDown(state: GameState): boolean {
  if (state.breakoutBoss) {
    state.breakoutBoss = false;
    state.breakoutCleared = true;
    placeVera(state);
    state.campaignStage = 'breakout';
    state.enemies = [];
    state.enemyBullets = [];
    state.boss = null;
    say(state, STORY.vera, BREAKOUT_CLEAR);
    say(state, STORY.vera, VERA_JOIN);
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
    state.boss = null;
    markCheckpoint(state, 'sector', state.campaignSector);
    startLevelBreak(state, SHATTER.name, 'sector');
    return false;
  }
  if (state.campaignStage === 'miniboss') {
    state.enemies = [];
    state.enemyBullets = [];
    state.boss = null;
    const place = STORY_SECTORS[state.campaignSector];
    sayAs(state, place.miniVoice, place.miniDefeat, false);
    presentComms(state);
    state.campaignStage = 'waves';
    state.campaignWave = SECTOR_MINIBOSS_WAVE + 1;
    state.waveSpawned = 0;
    state.waveNoted = true;
    state.introText = `${STORY_SECTORS[state.campaignSector].name} · wave ${state.campaignWave}`;
    state.introTimer = 1.2;
    state.sectorBanner = 1.2;
    markCheckpoint(state, 'sector', state.campaignSector);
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
      state.shatterQuiet = 0;
      state.campaignWave = 1;
      state.waveSpawned = 0;
      state.waveNoted = false;
      state.campaignBriefed = false;
      // Advance Continue before the level break, just as for the other sector transitions.
      markCheckpoint(state, 'shatter', state.campaignSector);
      startLevelBreak(state, STORY_SECTORS[2].name, 'shatter');
      return false;
    }
    const finished = STORY_SECTORS[state.campaignSector].name;
    if (state.campaignSector < STORY_SECTORS.length - 1) {
      state.campaignSector += 1;
      state.sector = state.campaignSector;
      state.campaignStage = 'waves';
      state.campaignWave = 1;
      state.waveSpawned = 0;
      state.waveNoted = false;
      markCheckpoint(state, 'sector', state.campaignSector);
      startLevelBreak(state, finished, 'sector');
      return false;
    }
    state.campaignWave = 1;
    markCheckpoint(state, 'finale', state.campaignSector);
    stripMods(state);
    state.vera = false;
    state.campaignStage = 'finale';
    state.finaleStage = 1;
    startLevelBreak(state, finished, 'finale');
    return false;
  }
  if (state.campaignStage === 'finale') {
    const stage = Math.max(1, state.finaleStage);
    state.enemies = [];
    state.enemyBullets = [];
    state.finaleDark = false;
    state.finalePower = -1;
    say(state, STORY.vera, VERA_STAGE_FALLS[stage - 1]);
    presentComms(state);
    // This stage's pilot heads home once Vera's line is read.
    if (state.vera) state.veraLeaving = true;
    if (stage >= FINALE_STAGES) {
      state.campaignCleared = true;
      startLevelBreak(state, STORY.engine, 'ending');
      state.levelDone = `${STORY.engine} down`;
      state.levelBreak = FINALE_STAGE_BREAK;
      return true;
    }
    startLevelBreak(state, `Stage ${stage}`, 'stage');
    state.levelBreak = FINALE_STAGE_BREAK;
    return false;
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
  state.commsHold = false;
  state.commsForm = -1;
  state.hold = false;
  if (veraFliesWith(state)) placeVera(state);
  else if (state.campaignStage !== 'finale') {
    state.vera = false;
    state.veraLeaving = false;
  }
  state.finaleDark = false;
  state.rigSplit = false;
  state.waveSpawned = 0;
  state.shatterWarn = 0;
  state.shatterQuiet = 0;
  if (state.campaignStage === 'shatter') {
    state.shatterPhase = 'transit';
    state.waveNoted = false;
    state.campaignBriefed = false;
    state.boss = null;
  }
  if (state.campaignStage === 'finale') {
    // Death mid-finale: restart the current stage with its upgrades and its pilot.
    state.levelNext = '';
    state.levelDone = '';
    state.levelBreak = 0;
    state.finaleDarkNoted = false;
    stripMods(state);
    setFinaleStage(state, Math.max(1, state.finaleStage), false);
    return;
  }
  // Upgrades follow sector progress, never whether Vera is on the wing. Breakout has none, and the
  // Shatter Belt comes after the Tidehollow prism, so it keeps the first three.
  const earned = state.campaignStage === 'breakout' ? 0 : state.campaignStage === 'shatter' ? Math.max(3, state.campaignSector) : state.campaignSector;
  state.ammoDoubled = false;
  grantPrior(state, earned);
}

export function clearCampaignRun(state: GameState): void {
  state.vera = false;
  state.veraLeaving = false;
  state.breakoutBoss = false;
  state.campaignStage = 'waves';
  state.campaignWave = 1;
  state.finaleDark = false;
  state.finaleGifts = 0;
  state.finaleStage = 0;
  state.finalePhase = 0;
  state.finalePower = -1;
  state.finalePowerTime = 0;
  state.finaleTaken = 0;
  state.finaleTransferGem = -1;
  state.finaleTransfer = 0;
  state.finalePowerCooldown = 0;
  state.rigSplit = false;
  state.shatterPhase = 'off';
  state.shatterWarn = 0;
  state.shatterQuiet = 0;
  state.beltCleared = false;
  state.commsName = '';
  state.commsText = '';
  state.commsMood = '';
  state.commsQueue = [];
  state.commsHold = false;
  state.commsForm = -1;
  state.hold = false;
  state.tripwires = [];
  state.robotTimer = 2.2;
  stripMods(state);
}

/**
 * A campaign run was lost. At a sector boss or a finale stage the checkpoint counts it, so the
 * next try at that fight is eased one step, whether it comes from Retry now or Continue later.
 * Anywhere else a loss changes nothing.
 */
export function countBossLoss(state: GameState): void {
  const mark = state.checkpoint;
  if (!mark || state.runKind !== 'campaign' || state.campaignCleared) return;
  const atBoss = mark.kind === 'sector' && mark.wave != null && mark.wave >= SECTOR_BOSS_CHECKPOINT;
  if (!atBoss && mark.kind !== 'finale') return;
  // A new object, so the screen sees the change and saves it.
  state.checkpoint = { ...mark, losses: Math.min(MAX_BOSS_LOSSES, (mark.losses ?? 0) + 1) };
}

/**
 * Start the saved sector, belt, or finale, then put the checkpoint stats back.
 * Lives are the exception: a retry always starts with all of them. The checkpoint used to
 * hand back the lives it was reached with, so a pilot who arrived on the last life replayed
 * every attempt on one life.
 */
export function resumeCheckpoint(state: GameState, saved: CampaignCheckpoint): void {
  // Losses are counted when a run is lost (countBossLoss), not here: Retry and Continue both
  // find the fight eased by the losses so far, and quitting to the menu adds none.
  const losses = Math.max(0, Math.min(MAX_BOSS_LOSSES, Math.floor(saved.losses ?? 0)));
  const atStage = saved.kind === 'finale';
  if (saved.kind === 'finale') beginFinale(state, saved.wave ?? 1);
  else if (saved.kind === 'breakout') beginBreakout(state);
  else if (saved.kind === 'shatter') beginShatter(state, saved.sector);
  else beginCampaign(state, saved.sector);
  state.score = saved.score;
  state.ammo = saved.ammo;
  state.lives = START_LIVES;
  // The earned shield comes back with the sector's upgrades. A held power-up shield carries over
  // and is never turned into a permanent upgrade.
  if (saved.kind === 'finale') {
    // A held shield carries over. Only Mother Peony's stage and later make it an upgrade.
    state.shieldHits = Math.max(saved.shieldHits, state.modShield ? 1 : 0);
  } else {
    state.shieldHits = Math.min(state.modShield ? 2 : 1, Math.max(saved.shieldHits, state.modShield ? 1 : 0));
  }
  const atBoss = saved.kind === 'sector' && saved.wave != null && saved.wave >= SECTOR_BOSS_CHECKPOINT;
  if (atBoss) {
    // Straight to the boss: no sector opening lines, the last wave's threat, and the boss's own taunt.
    clearComms(state);
    state.campaignWave = SECTOR_WAVE_COUNT;
    state.campaignStage = 'boss';
    state.campaignBriefed = false;
    state.waveSpawned = 0;
    state.waveNoted = true;
    state.bossLosses = losses;
  } else if (atStage) {
    // Each finale stage is a boss with its own checkpoint: it eases after a loss the same way.
    state.bossLosses = losses;
  } else if (saved.kind === 'sector' && saved.wave != null && saved.wave > 1) state.campaignWave = saved.wave;
  state.ammoDoubled = saved.ammoDoubled === true || state.ammoDoubled;
  state.checkpoint = {
    kind: saved.kind,
    sector: saved.sector,
    score: saved.score,
    ammo: saved.ammo,
    lives: START_LIVES,
    shieldHits: saved.shieldHits,
    ammoDoubled: state.ammoDoubled,
    wave: atBoss ? SECTOR_BOSS_CHECKPOINT : state.campaignWave,
    ...((atBoss || atStage) && losses > 0 ? { losses } : {}),
  };
}

export async function loadCampaign(store: Kv): Promise<CampaignProgress> {
  return parseCampaign(await store.getItem(CAMPAIGN_KEY));
}

export async function saveCampaign(store: Kv, progress: CampaignProgress): Promise<void> {
  await store.setItem(CAMPAIGN_KEY, JSON.stringify(progress));
}

/**
 * Saved progress only ever grows. A run reports where it is now; what is saved is the
 * furthest the pilot has been. Replaying Cinder Reach from Umbral Deep, or the Breakout
 * after the ending, used to write the run's own position over the save and lock every
 * later world again. (Test builds unlock everything, which hid it.)
 */
export function mergeProgress(saved: CampaignProgress, now: CampaignProgress): CampaignProgress {
  return {
    sector: Math.max(saved.sector, now.sector),
    cleared: saved.cleared || now.cleared,
    breakout: saved.breakout || now.breakout,
    finale: saved.finale || now.finale,
    ...(saved.veraRevealed || now.veraRevealed || saved.cleared || now.cleared ? { veraRevealed: true as const } : {}),
    belt: saved.belt || now.belt,
  };
}

export function progressFromState(state: GameState): CampaignProgress {
  return {
    sector: state.campaignSector,
    cleared: state.campaignCleared,
    breakout: state.breakoutCleared || (state.campaignStage !== 'breakout' && !state.breakoutBoss),
    finale: state.campaignStage === 'finale' || state.campaignCleared,
    // The final betrayal message follows the explicit identity reveal; a later stage or
    // campaign completion is also proof. Merely unlocking/entering the finale is not.
    ...((state.campaignStage === 'finale' && (state.finaleStage > 1 || state.commsText === BETRAYAL_LINES[BETRAYAL_LINES.length - 1].text)) || state.campaignCleared ? { veraRevealed: true as const } : {}),
    belt: state.beltCleared || state.campaignStage === 'shatter' || state.campaignSector > 2,
  };
}
