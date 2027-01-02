import type { RunRules } from './runRules';
import type { UpgradeId, UpgradeLevels } from './runUpgrades';

export type Mode = 'ready' | 'playing' | 'over';

export type EnemyKind = 'alien' | 'asteroid';

export type EnemyShape = 'saucer' | 'dart' | 'rock' | 'cruiser' | 'battleship' | 'carrier' | 'weaver' | 'mine' | 'lance' | 'robot' | 'turret';

/** A solid red escape beam. It covers one half of the screen, drifts up, then leaves. */
export interface Tripwire {
  y: number;
  /** 0 starts at the left wall. 1 starts at the right wall. */
  side: 0 | 1;
  /** Pixels of upward travel left before the beam is removed. */
  rise: number;
}

export type PickupKind = 'ammo' | 'rapid' | 'bomb' | 'laser' | 'shield' | 'wingman' | 'warp' | 'missiles';

export type PowerKind = 'rapid' | 'bomb' | 'laser' | 'shield' | 'wingman' | 'warp' | 'missiles';
export const POWER_KINDS: readonly PowerKind[] = ['rapid', 'bomb', 'laser', 'shield', 'wingman', 'warp', 'missiles'];
/** True for kinds that can sit in a power-up slot ('ammo' is applied on pickup, never stored). */
export function isPowerKind(kind: unknown): kind is PowerKind {
  return typeof kind === 'string' && (POWER_KINDS as readonly string[]).includes(kind);
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  shape: EnemyShape;
  x: number;
  y: number;
  baseX: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  rotSpeed: number;
  phase: number;
  /** First tutorial target only. Its normal weave fades in after the aiming lesson. */
  aimUntil?: number;
  wobbleAmp: number;
  wobbleFreq: number;
  tint: number;
  score: number;
  hp: number;
  maxHp: number;
  /** Seconds until this ship fires or launches a scout. A large value means it never does. */
  gun: number;
  /** Wall turrets: shots left in the current burst. */
  burst?: number;
  /** A big ship that rammed the player and is still touching it. One pass is one hit. */
  rammed?: boolean;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Ships this shot can still pass through (Piercing Rounds). */
  pierce?: number;
  /** The last ship this shot passed through, so it is not hit twice. */
  passed?: number;
  /** Colour for ally gifts such as Marshal Nox's Red Nova. Absent = the ship's own shot. */
  tint?: string;
  /** Cinder Reach companion tracer; strictly distinct from the player and returning allies. */
  veraAssist?: boolean;
}

export interface Pickup {
  id: number;
  kind: PickupKind;
  amount: number;
  x: number;
  y: number;
  vy: number;
  r: number;
  spin: number;
}

export interface Bomb {
  x: number;
  y: number;
  vy: number;
  age: number;
  pulse: number;
  /** Fuse ticks so far (0 to 3). Each one pulses the bomb and plays a rising tick. */
  ticks: number;
}

/**
 * Running counts of the moments the sound layer plays. The simulation only counts;
 * syncAudio (in the UI) compares them frame to frame and plays one sound per change,
 * so the game logic never touches audio. Counts may drop when a run restarts.
 */
export interface SoundCues {
  /** A bullet hit an enemy or a boss without killing it. */
  chip: number;
  /** A small enemy destroyed. */
  pop: number;
  /** A cruiser, battleship or carrier destroyed. */
  boom: number;
  /** A life lost. */
  shipHit: number;
  /** The shield soaked a hit. */
  shieldHit: number;
  bombLaunch: number;
  /** Bomb fuse ticks. The bomb's own `ticks` says which of the three. */
  bombTick: number;
  bombBurst: number;
  /** An ammo box collected. */
  ammoPickup: number;
  /** A power-up collected into a slot. */
  powerPickup: number;
  /** Fire held with no ammo, at most four a second. */
  dryFire: number;
  waveClear: number;
  /** The last life lost. */
  gameOver: number;
}

export function freshCues(): SoundCues {
  return {
    chip: 0,
    pop: 0,
    boom: 0,
    shipHit: 0,
    shieldHit: 0,
    bombLaunch: 0,
    bombTick: 0,
    bombBurst: 0,
    ammoPickup: 0,
    powerPickup: 0,
    dryFire: 0,
    waveClear: 0,
    gameOver: 0,
  };
}

export interface Missile {
  x: number;
  y: number;
  /** Heading in radians. Straight up the screen is -PI/2. */
  angle: number;
  /** Locked enemy id. Null when the lock is the boss or the missile is flying free. */
  targetId: number | null;
  boss: boolean;
  smoke: number;
  /** Seconds since launch. A missile that never hits or leaves is dropped so it cannot block the next power. */
  age: number;
  /** Fired by the earned Tidehollow torpedo upgrade, not a power-up. It never blocks a power-up from starting. */
  earned?: boolean;
}

export interface EnemyBullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Aurelith colour for Vera's finale attacks. Absent = the default enemy shot. */
  color?: string;
  /** Seconds of homing left (Tide torpedoes in Vera's finale cycle). */
  homing?: number;
  /** How a sector boss shot is drawn. Absent = a plain round shot. */
  style?: ShotStyle;
  /** Mines and slag stop at this height and sit there. */
  stopY?: number;
  /** Seconds a stopped mine or slag patch stays. Counted only once it has stopped. */
  life?: number;
  /** Shots thrown out in a ring when a mine's life runs out. */
  burst?: number;
}

export type ShotStyle =
  | 'fireball'
  | 'wave'
  | 'slag'
  | 'arrow'
  | 'petal'
  | 'seed'
  | 'thorn'
  | 'torpedo'
  | 'ink'
  | 'shard'
  | 'spark'
  | 'claw'
  | 'mine'
  | 'ring'
  | 'icicle'
  | 'shuriken'
  | 'bolt'
  | 'missile'
  | 'piston';

export interface Boss {
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  dir: number;
  age: number;
  pattern: number;
  patternTime: number;
  cooldown: number;
  beam: number;
  beamDir: number;
  burned: boolean;
  /** Seconds of wind-up before a sector boss's next attack. The attack pose shows and nothing fires. */
  tell?: number;
  /** Seconds the attack pose stays up after a volley. */
  pose?: number;
  /** Hangar door piston lane (y) and wall (0 left, 1 right) during its wind-up. */
  aimY?: number;
  side?: 0 | 1;
}

export interface Blast {
  x: number;
  y: number;
  age: number;
  maxRadius: number;
  hit: number[];
}

/** A boss that just went down: its body burns out in chained blasts, then a shockwave. */
export interface BossFx {
  x: number;
  y: number;
  /** Seconds since the kill. */
  t: number;
  /** Painted frame that burns out, or '' for shape bosses. */
  key: string;
  w: number;
  h: number;
  /** Blast colour. */
  color: string;
  /** The hangar door: blasts run along the door band instead of one body. */
  wide: boolean;
  /** Chained blasts already set off. */
  booms: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
}

export interface Star {
  /** Horizontal position as a fraction of the playfield width. */
  x: number;
  /** Vertical position as a fraction of the playfield height. */
  y: number;
  /** Fraction of the screen height traveled per second. */
  speed: number;
  size: number;
  alpha: number;
  warm: boolean;
}

/** Resume point stored in local storage for a campaign run. */
export interface CampaignCheckpoint {
  kind: 'breakout' | 'sector' | 'shatter' | 'finale';
  sector: number;
  score: number;
  ammo: number;
  lives: number;
  shieldHits: number;
  /** Set once the run's second fire-rate increase lands. Ammo drops stay doubled. */
  ammoDoubled?: boolean;
  /** Sector wave to resume. 1 is the start. 6 is the half after the mini-boss. 11 is the sector boss. */
  wave?: number;
  /**
   * Runs lost in a row at this sector boss or finale stage. Each one eases the fight. It is
   * counted when the run is lost and saved with the checkpoint, so Retry and Continue both
   * find the fight as it was left.
   */
  losses?: number;
}

/** Endless and daily-challenge run state. Reset with every endless run. */
export interface EndlessRun {
  /** One unranked rematch. No scores, unlocks, tutorial, streaks or review prompts. */
  practice: boolean;
  /** The daily challenge: seeded from the local calendar date, the same run for everyone on that date. */
  daily: boolean;
  /** Local day of the daily run, "2026-12-05". Empty for regular endless. */
  dateKey: string;
  seed: number;
  /** Story world the run opens in. Regular endless opens in Cinder Reach. */
  startWorld: number;
  /** What this run changes. Regular endless plays by the plain rules; a daily run takes its calendar day's. */
  rules: RunRules;
  /** Upgrade cards still to take from the open offer. */
  picksLeft: number;
  /** Full passes through all six worlds so far. */
  loop: number;
  upgrades: UpgradeLevels;
  /** Bosses and mini-bosses downed this run. Picks the next upgrade offer. */
  bosses: number;
  /** Three upgrade cards on screen. The fight is frozen until one is picked. */
  offer: UpgradeId[] | null;
  /** A boss just fell. The offer opens once its explosion is done. */
  offerPending: boolean;
  /** Kills since the last hit. */
  streak: number;
  /** Highest multiplier reached this run. */
  bestMultiplier: number;
  /** Seconds left on the loop or daily banner. */
  banner: number;
  bannerKicker: string;
  bannerTitle: string;
  bannerText: string;
  /** Enemy spawns. Kept apart from combat noise so the daily order is the same for everyone. */
  spawnRng: Rng;
  /** Ammo and power-up drops. */
  dropRng: Rng;
  /** Wide Shot fires its pair on every other shot. */
  wideTick: boolean;
}

export interface GameState {
  mode: Mode;
  run: EndlessRun;
  /** Endless is the default run. Campaign is a separate five-sector trip. */
  runKind: 'endless' | 'campaign';
  campaignSector: number;
  campaignCleared: boolean;
  introText: string;
  introTimer: number;
  campaignStage: 'breakout' | 'waves' | 'miniboss' | 'boss' | 'finale' | 'shatter';
  shatterPhase: 'off' | 'transit' | 'warn' | 'shower' | 'giant';
  shatterWarn: number;
  /** Seconds of empty space after Vera's quiet line, before the belt warning. */
  shatterQuiet: number;
  /** Tidehollow is beaten, so The Shatter Belt can be selected. */
  beltCleared: boolean;
  /** The hangar door is the end of Breakout. */
  breakoutBoss: boolean;
  breakoutCleared: boolean;
  tripwires: Tripwire[];
  /** Seconds until the next half-width escape beam. */
  tripwireTimer: number;
  /** Side of the next escape beam. */
  tripwireSide: 0 | 1;
  /** Seconds until the next corridor robot. */
  robotTimer: number;
  campaignWave: number;
  vera: boolean;
  veraLeaving: boolean;
  veraX: number;
  veraY: number;
  veraVx: number;
  veraVy: number;
  veraCooldown: number;
  modFire: boolean;
  modShield: boolean;
  modTorpedo: boolean;
  modSides: boolean;
  modLaser: boolean;
  torpedoCooldown: number;
  finaleDark: boolean;
  /** Vera's lights-out line has played this fight. */
  finaleDarkNoted: boolean;
  finaleGifts: number;
  /** Finale stage, 1 to 7. Stage 1 is bare; each later stage brings one returning pilot. 0 = not in the finale. */
  finaleStage: number;
  /** Gems taken out of Vera's ship so far, in hand-back order (Ember first). Picks the Prism Engine frame. */
  finaleTaken: number;
  /** The gem whose light is flying from her ship to yours, or -1. */
  finaleTransferGem: number;
  /** Seconds into that flight. */
  finaleTransfer: number;
  /** Marshal Nox's Red Nova, returned in the last stage. */
  modNova: boolean;
  novaTimer: number;
  /** Seconds left on the Red Nova ring drawn around the ship. */
  novaFlash: number;
  /** Finale phase: 1 Wingman, 2 Six Lights (aurelith cycle), 3 Full Charge. 0 = not in the finale. */
  finalePhase: number;
  /** Index into FINALE_POWERS for the aurelith Vera is channelling, or -1. */
  finalePower: number;
  /** Seconds the current finale power has been channelling (telegraph first). */
  finalePowerTime: number;
  /** Cooldown until Vera's current finale power fires again. */
  finalePowerCooldown: number;
  rigSplit: boolean;
  /** Seconds left on Deepmaw's whirlpool pull. */
  vortex: number;
  vortexX: number;
  vortexY: number;
  /** How far the whirlpool has dragged the ship off the finger. Eases back to 0 after. */
  pullX: number;
  pullY: number;
  /** The boss taunt for this stage has been queued. */
  campaignBriefed: boolean;
  /** The between-wave Vera line has been used this sector. */
  waveNoted: boolean;
  commsName: string;
  commsText: string;
  commsMood: '' | 'neutral' | 'smiling' | 'worried';
  commsQueue: { name: string; text: string; hold: boolean; mood: '' | 'neutral' | 'smiling' | 'worried'; portrait?: string; form?: number }[];
  /** The line on screen stops the fight. False for a bark, which plays over live action. */
  commsHold: boolean;
  /** Vera's portrait form for the line on screen, or -1 for the default. */
  commsForm: number;
  /** Boss or mini-boss portrait for the line on screen, '' for none. */
  commsPortrait: string;
  /** Seconds left in the quiet break after a level ends. No waves and no comms while it runs. */
  levelBreak: number;
  /** "<Level> complete", shown during the break. */
  levelDone: string;
  /** What starts once the break ends. */
  levelNext: '' | 'sector' | 'shatter' | 'finale' | 'stage' | 'ending';
  /** Latest campaign checkpoint. Null until a sector, the belt, or the finale starts. */
  checkpoint: CampaignCheckpoint | null;
  /** Runs lost in a row at the current sector boss or finale stage (from its checkpoint). Each one eases the fight. */
  bossLosses: number;
  width: number;
  height: number;
  time: number;
  score: number;
  best: number;
  lives: number;
  shipX: number;
  shipY: number;
  firing: boolean;
  invuln: number;
  hitFlash: number;
  /** Presentation only: suppress camera shake and high-intensity flashes. */
  reducedEffects?: boolean;
  shake: number;
  muzzle: number;
  fireCooldown: number;
  /** Endless only. Set the first time this run reaches 10,000 points. */
  weaponsUpgrade: boolean;
  /** Ammo boxes pay double after the run's second fire-rate increase. */
  ammoDoubled: boolean;
  /** Endless only. Set the first time this run reaches 20,000 points. */
  sideStreams: boolean;
  /** Cooldown for the alternating side streams. */
  sideCooldown: number;
  /** Next side shot comes from the left when true. */
  sideLeft: boolean;
  /** Dev hook from `?startScore=`. Applied when an endless run begins. Not cleared by restart. */
  devStartScore: number;
  /** Seconds left in the weapons-upgrade pause. */
  upgradeFlash: number;
  spawnCooldown: number;
  shotsFired: number;
  /** Sound moments for syncAudio. See SoundCues. */
  cues: SoundCues;
  /** Seconds until fire held on an empty magazine clicks again. */
  dryClock: number;
  /** The campaign wave on screen has already played its clear sound. */
  waveClearCued: boolean;
  /** Seconds spent on the game-over card. Restarts are ignored until this passes a short lock. */
  overTimer: number;
  ammo: number;
  inventory: PowerKind[];
  rapidTimer: number;
  laserTimer: number;
  laserAngle: number;
  shieldHits: number;
  wingmanTimer: number;
  wingmanCooldown: number;
  warpTimer: number;
  /** Missiles still waiting to launch. */
  missileLeft: number;
  missileCooldown: number;
  sector: number;
  /** Score at which the next boss arrives. */
  bossScore: number;
  sectorBanner: number;
  /** 1-based endless wave. A boss arrives every third wave. */
  wave: number;
  waveSpawned: number;
  /** Seconds left before the next wave. */
  waveBreak: number;
  /** Visual only. Hit size and weapons stay the same for every ship. */
  shipId: string;
  /** Streak trail painted behind the ship. Looks only; null for none. */
  trailId: 'ember' | 'comet' | 'ribbon' | 'void' | 'nova' | null;
  spark: number;
  /** When true the simulation is frozen so a frame can be inspected. */
  hold: boolean;
  /**
   * The guns of ordinary enemy ships are held. Set by the screen while a pilot on a first run has
   * not yet both moved and fired, so the opening volley cannot hit someone still reading "Drag to
   * move". Ships still fly, ram and leave, and a boss still attacks. Gun timers wait while it is
   * set, so nothing fires all at once when it lifts.
   */
  ceasefire?: boolean;
  /** Seconds of freeze-frame left after a boss kill. Nothing moves. */
  hitStop: number;
  /** White screen flash, 0..1. */
  flash: number;
  /** The last boss kill, while its explosion plays. */
  bossFx: BossFx | null;
  nextId: number;
  bullets: Bullet[];
  missiles: Missile[];
  enemyBullets: EnemyBullet[];
  enemies: Enemy[];
  pickups: Pickup[];
  boss: Boss | null;
  bomb: Bomb | null;
  blast: Blast | null;
  particles: Particle[];
  stars: Star[];
  ammoCooldown: number;
  powerCooldown: number;
  rng: Rng;
}

export interface Rng {
  next(): number;
}

/** What the simulation should do this frame. Pointer math lives outside the sim. */
export interface Intent {
  moveActive: boolean;
  targetX: number;
  targetY: number;
  firing: boolean;
  keyX: number;
  keyY: number;
  start: boolean;
  restart: boolean;
  /** A deliberate press on Restart, distinct from a tap on the playfield. */
  restartButton?: boolean;
  restartDateKey?: string;
  activateSlot: number | null;
  fireDragX: number;
  fireDragY: number;
  stickX: number;
  stickY: number;
  hoverActive: boolean;
  hoverX: number;
  hoverY: number;
  /** Finger offset from the laser stick center. Ignored unless laserAimActive. */
  laserAimActive: boolean;
  laserAimX: number;
  laserAimY: number;
}
