import type { TwistId } from './twists';
import { TWISTS } from './twists';
import type { UpgradeId } from './runUpgrades';
import { toRoman, upgradeDef } from './runUpgrades';
import type { EnemyShape, PowerKind } from './types';

/**
 * Rules a daily run can change. Regular Endless plays with PLAIN_RULES, so every
 * hook that reads a rule is a no-op there. Each calendar day (dailyCalendar.ts)
 * sets a few of these.
 */

/** Every grunt wave is made of one shape. Only shapes every world can draw. */
export type MixId = 'darts' | 'saucers' | 'cruisers';

export type AmmoRule = 'normal' | 'free' | 'lean' | 'rich';

export interface RunRules {
  /** Enemy-side twists that are on from the first wave. Loop twists stack on top. */
  twists: readonly TwistId[];
  /** Power-ups waiting in the slots when the run starts. */
  kit: readonly PowerKind[];
  /** Run upgrades the ship starts with, one level each time it is listed. */
  boons: readonly UpgradeId[];
  /** Every power-up that drops is this kind. A rolled shield stays a shield: see themedDrop. */
  drops: PowerKind | null;
  /** Every grunt is this shape. */
  mix: MixId | null;
  /** Lives at the start, and the most Hull Repair can restore. 1 to 3. */
  lives: number;
  /** Multiplier on every kill's points. */
  score: number;
  ammo: AmmoRule;
  /** Every wave is a mini-boss or a boss. */
  rush: boolean;
  /** The worlds run in reverse order from the start world. */
  reverse: boolean;
  /** The run never leaves its start world. */
  homeTurf: boolean;
  /** Upgrade cards taken after each boss. */
  picks: number;
  /** Multiplier on how often power-ups drop. */
  dropRate: number;
  /** A spent shield comes back at the start of every wave. */
  fortress: boolean;
  /** Multiplier on boss and mini-boss health. */
  bossHp: number;
  /** Multiplier on boss and mini-boss points. */
  bossScore: number;
  /** Multiplier on the ship's fire rate. */
  fire: number;
  /** Bosses hand out no upgrade cards. */
  noUpgrades: boolean;
}

export const PLAIN_RULES: RunRules = {
  twists: [],
  kit: [],
  boons: [],
  drops: null,
  mix: null,
  lives: 3,
  score: 1,
  ammo: 'normal',
  rush: false,
  reverse: false,
  homeTurf: false,
  picks: 1,
  dropRate: 1,
  fortress: false,
  bossHp: 1,
  bossScore: 1,
  fire: 1,
  noUpgrades: false,
};

export function makeRules(partial: Partial<RunRules> = {}): RunRules {
  const rules = { ...PLAIN_RULES, ...partial };
  return {
    ...rules,
    twists: [...rules.twists],
    kit: [...rules.kit],
    boons: [...rules.boons],
    lives: Math.min(3, Math.max(1, Math.round(rules.lives))),
    picks: Math.min(2, Math.max(1, Math.round(rules.picks))),
  };
}

const MIX_SHAPE: Record<MixId, EnemyShape> = { darts: 'dart', saucers: 'saucer', cruisers: 'cruiser' };
const MIX_NAME: Record<MixId, string> = { darts: 'darts', saucers: 'saucers', cruisers: 'cruisers' };

/** The shape every grunt takes under a mix rule, or null to use the world's own waves. */
export function mixShape(rules: RunRules): EnemyShape | null {
  return rules.mix ? MIX_SHAPE[rules.mix] : null;
}

/**
 * The power-up a day with one kind of drop sends in place of a rolled one. A rolled shield
 * stays a shield: about one drop in seven is a shield and they are most of what keeps a run
 * alive, so a themed day swaps the weapons and leaves the cover. (A bot that lasts seven
 * minutes on a plain day lasted two when the theme took the shields as well.)
 */
export function themedDrop(rules: RunRules | null | undefined, rolled: PowerKind): PowerKind {
  if (!rules?.drops || rolled === 'shield') return rolled;
  return rules.drops;
}

/** Ammo box size multiplier. Free ammo drops no boxes at all. */
export function ammoBoxScale(rules: RunRules): number {
  if (rules.ammo === 'lean') return 0.5;
  if (rules.ammo === 'rich') return 2;
  return 1;
}

const POWER_NAME: Record<PowerKind, string> = {
  rapid: 'rapid fire',
  bomb: 'a bomb',
  laser: 'a laser',
  shield: 'a shield',
  wingman: 'wingmen',
  warp: 'a time warp',
  missiles: 'a missile swarm',
};

const POWER_PLURAL: Record<PowerKind, string> = {
  rapid: 'rounds of rapid fire',
  bomb: 'bombs',
  laser: 'lasers',
  shield: 'shields',
  wingman: 'wingman calls',
  warp: 'time warps',
  missiles: 'missile swarms',
};

/** The kinds as a themed day lists them: "Power-ups are only bombs and shields". */
const POWER_MANY: Record<PowerKind, string> = {
  rapid: 'rapid fire',
  bomb: 'bombs',
  laser: 'lasers',
  shield: 'shields',
  wingman: 'wingmen',
  warp: 'time warps',
  missiles: 'missile swarms',
};

const COUNT_WORD = ['', 'one', 'two', 'three', 'four', 'five'];

/** "a shield", "two shields": the kit with repeats counted. */
function kitNames(kit: readonly PowerKind[]): string[] {
  const counts = new Map<PowerKind, number>();
  for (const kind of kit) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts].map(([kind, count]) => (count > 1 ? `${COUNT_WORD[count] ?? count} ${POWER_PLURAL[kind]}` : POWER_NAME[kind]));
}

function list(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function times(value: number): string {
  if (value === 2) return 'Double';
  if (value === 3) return 'Triple';
  if (value === 4) return 'Four times the';
  return `x${Number.isInteger(value) ? value.toFixed(0) : String(value)}`;
}

function percent(value: number): string {
  const change = Math.round(Math.abs(value - 1) * 100);
  return `${change}% ${value >= 1 ? 'faster' : 'slower'}`;
}

/**
 * The rules as short lines, most distinctive first. `worldName` is the start world,
 * used by the one rule that names it.
 */
export function describeRules(rules: RunRules, worldName: string): string[] {
  const lines: string[] = [];
  if (rules.rush) lines.push('Every wave is a boss');
  if (rules.homeTurf) lines.push(`The run never leaves ${worldName}`);
  if (rules.reverse) lines.push('The worlds run backwards');
  if (rules.mix) lines.push(`Every wave is ${MIX_NAME[rules.mix]}`);
  if (rules.drops) lines.push(rules.drops === 'shield' ? 'Every power-up is a shield' : `Power-ups are only ${POWER_MANY[rules.drops]} and shields`);
  if (rules.lives === 1) lines.push('One life');
  else if (rules.lives === 2) lines.push('Two lives');
  if (rules.score !== 1) lines.push(rules.score === 2 || rules.score === 3 ? `${times(rules.score)} score` : rules.score === 4 ? 'Four times the score' : `Score ${times(rules.score)}`);
  if (rules.noUpgrades) lines.push('No upgrade cards');
  if (rules.picks > 1) lines.push('Pick two upgrades after every boss');
  if (rules.ammo === 'free') lines.push('Guns never run dry');
  else if (rules.ammo === 'lean') lines.push('Ammo boxes hold half');
  else if (rules.ammo === 'rich') lines.push('Ammo boxes hold double');
  if (rules.fire !== 1) lines.push(`Guns fire ${percent(rules.fire)}`);
  if (rules.dropRate !== 1) lines.push(rules.dropRate === 2 ? 'Power-ups drop twice as often' : rules.dropRate === 0.5 ? 'Power-ups drop half as often' : `Power-ups drop ${times(rules.dropRate)} as often`);
  if (rules.fortress) lines.push('Your shield comes back every wave');
  if (rules.bossHp !== 1 || rules.bossScore !== 1) {
    const hp = rules.bossHp !== 1 ? `${rules.bossHp === 2 ? 'double' : times(rules.bossHp)} health` : '';
    const pay = rules.bossScore !== 1 ? `${rules.bossScore === 2 ? 'double' : times(rules.bossScore)} points` : '';
    lines.push(hp && pay ? `Bosses have ${hp} and pay ${pay}` : hp ? `Bosses have ${hp}` : `Bosses pay ${pay}`);
  }
  if (rules.kit.length > 0) lines.push(`Starts with ${list(kitNames(rules.kit))}`);
  if (rules.boons.length > 0) {
    const counts = new Map<UpgradeId, number>();
    for (const id of rules.boons) counts.set(id, (counts.get(id) ?? 0) + 1);
    lines.push(`${list([...counts].map(([id, count]) => (count > 1 ? `${upgradeDef(id).name} ${toRoman(count)}` : upgradeDef(id).name)))} already fitted`);
  }
  if (TWISTS.every((twist) => rules.twists.includes(twist.id))) {
    lines.push('All five twists from the first wave');
  } else {
    for (const id of rules.twists) {
      const twist = TWISTS.find((entry) => entry.id === id);
      if (twist) lines.push(twist.text);
    }
  }
  return lines;
}

/** A stable fingerprint of the rules, for checking that no two days play alike. */
export function rulesKey(rules: RunRules): string {
  return JSON.stringify([
    [...rules.twists].sort(),
    [...rules.kit],
    [...rules.boons].sort(),
    rules.drops,
    rules.mix,
    rules.lives,
    rules.score,
    rules.ammo,
    rules.rush,
    rules.reverse,
    rules.homeTurf,
    rules.picks,
    rules.dropRate,
    rules.fortress,
    rules.bossHp,
    rules.bossScore,
    rules.fire,
    rules.noUpgrades,
  ]);
}
