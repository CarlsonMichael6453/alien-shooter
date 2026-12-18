import { SECTOR_BANNER } from './constants';
import { bossPool, spawnBoss, spawnGrunt, shapesFor } from './campaign';
import { dailySeed, dateLabel, isDateKey, mixSeed, streamRng } from './daily';
import { dailyRun, dailyTagline } from './dailyCalendar';
import { explode } from './particles';
import { perkShipId, perkStartShield } from './perks';
import { createRng } from './rng';
import { PLAIN_RULES, mixShape, themedDrop, type RunRules } from './runRules';
import { extraSlots, offerUpgrades, upgradeDef, type UpgradeId } from './runUpgrades';
import { STORY_SECTORS } from './story';
import { streakAfterHit, streakMultiplier } from './streak';
import { loopScoreBonus, twistForLoop, stateTwistScale } from './twists';
import type { EndlessRun, GameState, PowerKind, Rng } from './types';
import { MAX_INVENTORY } from './constants';
import { WAVE_BREAK, waveQuota } from './waves';

/**
 * Endless runs through the campaign's six painted worlds, Cinder Reach to
 * Umbral Deep, with each world's own ships, mini-boss, boss and music.
 *
 * A world is six waves: two waves, the mini-boss, two waves, the boss. That
 * keeps the old rhythm of a boss every third wave. Six worlds make a loop
 * (36 waves). Every new loop adds a twist.
 */
export const WORLD_WAVES = 6;
export const WORLD_COUNT = STORY_SECTORS.length;
export const LOOP_WAVES = WORLD_WAVES * WORLD_COUNT;
/** Seconds the loop and daily banners stay up. */
export const RUN_BANNER = 3.2;

/** Which campaign wave's enemy mix each endless wave borrows (the second half of a world uses the campaign's remix). */
const CAMPAIGN_WAVE_FOR = [1, 1, 3, 5, 6, 8, 10] as const;

export function freshRun(seed = 1): EndlessRun {
  return {
    practice: false,
    daily: false,
    dateKey: '',
    seed,
    startWorld: 0,
    rules: PLAIN_RULES,
    picksLeft: 0,
    loop: 0,
    upgrades: {},
    bosses: 0,
    offer: null,
    offerPending: false,
    streak: 0,
    bestMultiplier: 1,
    banner: 0,
    bannerKicker: '',
    bannerTitle: '',
    bannerText: '',
    spawnRng: streamRng(seed, 'spawn'),
    dropRng: streamRng(seed, 'drops'),
    wideTick: false,
  };
}

/** 1..6: where this wave sits inside its world. 3 is the mini-boss, 6 the boss. */
export function worldWave(wave: number): number {
  return ((Math.max(1, Math.floor(wave)) - 1) % WORLD_WAVES) + 1;
}

export function endlessLoop(wave: number): number {
  return Math.floor((Math.max(1, Math.floor(wave)) - 1) / LOOP_WAVES);
}

/** How a run moves through the worlds: on to the next, back to the one before, or not at all. */
export type WorldOrder = 'forward' | 'reverse' | 'stay';

export function worldOrder(rules: Pick<RunRules, 'homeTurf' | 'reverse'>): WorldOrder {
  return rules.homeTurf ? 'stay' : rules.reverse ? 'reverse' : 'forward';
}

export function endlessWorld(startWorld: number, wave: number, order: WorldOrder = 'forward'): number {
  const passed = order === 'stay' ? 0 : Math.floor((Math.max(1, Math.floor(wave)) - 1) / WORLD_WAVES);
  const at = order === 'reverse' ? startWorld - passed : startWorld + passed;
  return ((at % WORLD_COUNT) + WORLD_COUNT) % WORLD_COUNT;
}

/** Boss rush counts in boss waves: 3, 6, 9 and so on, so every wave is a mini-boss or a boss. */
export const RUSH_STEP = WORLD_WAVES / 2;

export function isBossWave(wave: unknown): wave is number {
  return typeof wave === 'number' && Number.isSafeInteger(wave) && wave > 0 && endlessStage(wave) !== 'waves';
}

/** Only ordinary Endless encounters can become a rematch. A daily can start on a different world. */
export function regularEndless(state: GameState): boolean {
  return state.runKind === 'endless' && !state.run.daily && !state.run.practice;
}

export function practiceBossName(wave: number): string {
  const sector = STORY_SECTORS[endlessWorld(0, wave)];
  return endlessStage(wave) === 'miniboss' ? sector.mini : sector.boss;
}

export type EndlessStage = 'waves' | 'miniboss' | 'boss';

export function endlessStage(wave: number): EndlessStage {
  const at = worldWave(wave);
  if (at === 3) return 'miniboss';
  if (at === 6) return 'boss';
  return 'waves';
}

/**
 * Set up the next endless run before it starts. The daily challenge needs the
 * local date from the caller so the simulation itself never reads the clock.
 */
export function prepareEndless(state: GameState, options: { daily: boolean; dateKey?: string }): void {
  state.runKind = 'endless';
  state.run.practice = false;
  state.run.daily = options.daily && isDateKey(options.dateKey);
  state.run.dateKey = state.run.daily ? (options.dateKey as string) : '';
}

/** Start (or restart) an endless run from wave 1 with a fresh seed, or today's daily seed. */
export function startEndlessRun(state: GameState): void {
  const daily = state.run.daily && isDateKey(state.run.dateKey);
  const dateKey = daily ? state.run.dateKey : '';
  let seed: number;
  let startWorld = 0;
  let rules: RunRules = PLAIN_RULES;
  const today = daily ? dailyRun(dateKey) : null;
  if (today) {
    seed = dailySeed(dateKey);
    startWorld = today.world;
    rules = today.rules;
    // Boss patterns and other combat rolls also start from the day's seed.
    state.rng = createRng(mixSeed(seed, 'combat'));
  } else {
    seed = Math.floor(state.rng.next() * 0x100000000) >>> 0;
  }
  state.run = { ...freshRun(seed), daily, dateKey, startWorld, rules };
  state.wave = rules.rush ? RUSH_STEP : 1;
  state.waveSpawned = 0;
  state.waveBreak = 0;
  state.rigSplit = false;
  state.introText = '';
  state.introTimer = 0;
  syncWorld(state);
  const reserve = perkStartShield(perkShipId(state));
  if (reserve > 0) state.shieldHits = Math.max(state.shieldHits, reserve);
  // The day's rules: fewer lives, power-ups already in the slots, upgrades already fitted.
  state.lives = Math.min(state.lives, rules.lives);
  for (const id of rules.boons) applyUpgrade(state, id);
  if (rules.kit.length > 0) state.inventory = rules.kit.slice(0, inventoryCap(state));
  if (today) {
    showBanner(state, `${(today.event || 'Daily').toUpperCase()} · ${dateLabel(dateKey).toUpperCase()}`, today.name, dailyTagline(today));
  }
}

/** Point the campaign art, music and enemy tables at the world this wave is in. */
export function syncWorld(state: GameState): void {
  const world = endlessWorld(state.run.startWorld, state.wave, worldOrder(state.run.rules));
  state.campaignSector = world;
  state.sector = world;
  state.campaignStage = endlessStage(state.wave);
  state.campaignWave = CAMPAIGN_WAVE_FOR[worldWave(state.wave)];
  state.run.loop = endlessLoop(state.wave);
}

function showBanner(state: GameState, kicker: string, title: string, text: string): void {
  state.run.banner = RUN_BANNER;
  state.run.bannerKicker = kicker;
  state.run.bannerTitle = title;
  state.run.bannerText = text;
}

export function worldName(state: Pick<GameState, 'campaignSector'>): string {
  return STORY_SECTORS[state.campaignSector]?.name ?? STORY_SECTORS[0].name;
}

/** Regular ships per wave, after the Swarm Tide twist. */
export function endlessQuota(state: GameState): number {
  return Math.min(30, Math.round(waveQuota(state.wave) * stateTwistScale(state).density));
}

/** Seconds between spawns. Quicker as the run goes on and under Swarm Tide. */
export function endlessSpawnGap(state: GameState): number {
  const t = Math.min(1, Math.max(0, (state.wave - 1) / 24));
  return (0.95 - 0.4 * t) / stateTwistScale(state).density;
}

export function endlessMaxAlive(state: GameState): number {
  return Math.min(14, Math.round((6 + Math.min(4, state.wave / 6)) * stateTwistScale(state).density));
}

/** Endless score for each ship, by role, like the old endless table. */
const SHAPE_SCORE: Partial<Record<string, number>> = {
  dart: 50,
  weaver: 50,
  rock: 50,
  mine: 50,
  saucer: 100,
  lance: 100,
  robot: 100,
  cruiser: 200,
  carrier: 200,
};

function withRng(state: GameState, rng: Rng, run: () => void): void {
  const keep = state.rng;
  state.rng = rng;
  try {
    run();
  } finally {
    state.rng = keep;
  }
}

/** Endless spawning. Called from the simulation step in place of the campaign director. */
export function tickEndless(state: GameState, dt: number): void {
  if (state.mode !== 'playing' || state.runKind !== 'endless') return;
  const run = state.run;
  if (run.offer) return;
  run.banner = Math.max(0, run.banner - dt);
  if (state.introTimer > 0) state.introTimer = Math.max(0, state.introTimer - dt);
  if (run.offerPending) {
    if (!state.bossFx && state.hitStop <= 0) openOffer(state);
    return;
  }
  if (state.waveBreak > 0) {
    state.waveBreak = Math.max(0, state.waveBreak - dt);
    if (state.waveBreak === 0) beginEndlessWave(state);
    return;
  }
  const stage = endlessStage(state.wave);
  if (stage !== 'waves') {
    if (!state.boss && state.waveSpawned === 0 && state.enemies.length === 0) spawnEndlessBoss(state);
    else if (state.boss && stage === 'boss' && state.campaignSector === 3 && !state.rigSplit && state.boss.hp < state.boss.maxHp * 0.5) {
      // The Hollow Rig splits off two ore haulers at half health, as in the campaign.
      state.rigSplit = true;
      withRng(state, run.spawnRng, () => {
        spawnEndlessGrunt(state, 'cruiser');
        spawnEndlessGrunt(state, 'cruiser');
      });
    }
    return;
  }
  if (state.boss) return;
  if (state.waveSpawned >= endlessQuota(state)) {
    if (state.enemies.length === 0) {
      state.cues.waveClear += 1;
      state.waveBreak = WAVE_BREAK;
      state.sectorBanner = Math.max(state.sectorBanner, WAVE_BREAK);
    }
    return;
  }
  state.spawnCooldown -= dt;
  if (state.spawnCooldown > 0) return;
  state.spawnCooldown = endlessSpawnGap(state);
  if (state.enemies.length >= endlessMaxAlive(state)) return;
  withRng(state, run.spawnRng, () => {
    spawnEndlessGrunt(state, mixShape(run.rules) ?? shapesFor(state.campaignSector, state.waveSpawned, state.campaignWave));
  });
}

function spawnEndlessGrunt(state: GameState, shape: Parameters<typeof spawnGrunt>[1]): void {
  spawnGrunt(state, shape);
  const enemy = state.enemies[state.enemies.length - 1];
  if (enemy) enemy.score = (SHAPE_SCORE[enemy.shape] ?? 50) + state.campaignSector * 10;
}

export function spawnEndlessBoss(state: GameState): void {
  const world = state.campaignSector;
  const place = STORY_SECTORS[world] ?? STORY_SECTORS[0];
  const mini = endlessStage(state.wave) === 'miniboss';
  state.rigSplit = false;
  state.vortex = 0;
  // Same base pools as the campaign. scaledHp adds the endless threat curve and the loop twists.
  spawnBoss(state, mini ? place.mini : place.boss, Math.round(bossPool(world, mini) * state.run.rules.bossHp));
  state.waveSpawned = 1;
}

export function beginEndlessWave(state: GameState): void {
  const loopBefore = state.run.loop;
  const rules = state.run.rules;
  state.wave += rules.rush ? RUSH_STEP : 1;
  state.waveSpawned = 0;
  state.spawnCooldown = 0.45;
  state.sectorBanner = SECTOR_BANNER;
  syncWorld(state);
  if (rules.fortress && state.shieldHits < 1) state.shieldHits = 1;
  if (state.run.loop > loopBefore) {
    const twist = twistForLoop(state.run.loop);
    if (twist) showBanner(state, `LOOP ${state.run.loop + 1}`, twist.name, twist.text);
  }
}

/** Boss or mini-boss down in endless: bonus points, a power-up drop, then the upgrade pick. */
export function onEndlessBossDown(state: GameState, x: number, y: number, drop: PowerKind): void {
  if (state.run.practice) {
    state.run.bosses = 1;
    state.firing = false;
    state.mode = 'over';
    state.overTimer = 0;
    explode(state, x, y, '#F4FBFF');
    return;
  }
  const world = state.campaignSector;
  const mini = state.campaignStage === 'miniboss';
  const rules = state.run.rules;
  state.score += scoreKill(state, (mini ? 400 + world * 100 : 1000 + world * 200) * rules.bossScore);
  state.sectorBanner = SECTOR_BANNER;
  state.waveBreak = WAVE_BREAK;
  state.run.bosses += 1;
  state.run.offerPending = !rules.noUpgrades;
  if ((state.run.upgrades.battery ?? 0) > 0) giveShield(state);
  explode(state, x, y, '#F4FBFF');
  state.pickups.push({ id: state.nextId++, kind: themedDrop(rules, drop), amount: 0, x, y: y + 40, vy: 70, r: 22, spin: 0 });
}

export function openOffer(state: GameState): void {
  const run = state.run;
  run.offerPending = false;
  // Hull Repair only shows while a life the day allows is missing.
  run.offer = offerUpgrades(run.seed, Math.max(0, run.bosses - 1), run.upgrades, state.lives + (3 - run.rules.lives));
  run.picksLeft = run.rules.picks;
  state.firing = false;
}

/** The player tapped card `index` (0..2). Returns the upgrade taken, or null. */
export function chooseUpgrade(state: GameState, index: number): UpgradeId | null {
  const offer = state.run.offer;
  if (!offer) return null;
  const id = offer[index];
  if (!id) return null;
  applyUpgrade(state, id);
  // A two-pick day keeps the other cards up for the second choice.
  const run = state.run;
  run.picksLeft = Math.max(0, run.picksLeft - 1);
  const rest = offer.filter((_, at) => at !== index);
  run.offer = run.picksLeft > 0 && rest.length > 0 ? rest : null;
  if (!run.offer) run.picksLeft = 0;
  return id;
}

export function applyUpgrade(state: GameState, id: UpgradeId): void {
  const run = state.run;
  if (id === 'repair') {
    state.lives = Math.min(run.rules.lives, state.lives + 1);
    return;
  }
  if (id === 'cache') {
    state.score += 2000 * (run.loop + 1);
    return;
  }
  const cap = upgradeDef(id).cap;
  run.upgrades = { ...run.upgrades, [id]: Math.min(cap, (run.upgrades[id] ?? 0) + 1) };
  if (id === 'battery') giveShield(state);
}

/** One shield charge, or a banked shield power-up when the shield is already up. */
function giveShield(state: GameState): void {
  if (state.shieldHits < 1) state.shieldHits = 1;
  else if (state.inventory.length < inventoryCap(state)) state.inventory.push('shield');
}

/** Points for a kill. Endless adds the streak multiplier and the loop bonus, then counts the kill. */
export function scoreKill(state: GameState, base: number): number {
  if (state.runKind !== 'endless') return base;
  const run = state.run;
  const points = Math.round(base * streakMultiplier(run.streak) * loopScoreBonus(run.loop) * run.rules.score);
  run.streak += 1;
  run.bestMultiplier = Math.max(run.bestMultiplier, streakMultiplier(run.streak));
  return points;
}

export function noteHit(state: GameState, shielded: boolean): void {
  if (state.runKind !== 'endless') return;
  state.run.streak = streakAfterHit(state.run.streak, shielded);
}

export function inventoryCap(state: GameState): number {
  return MAX_INVENTORY + (state.runKind === 'endless' ? extraSlots(state.run.upgrades) : 0);
}

/** The upgrade cards are up: the fight waits. */
export function offerOpen(state: GameState): boolean {
  return state.runKind === 'endless' && state.run.offer != null;
}
