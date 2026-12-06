import { mixSeed, streamRng } from './daily';

/**
 * Endless upgrades. After each boss and mini-boss the run offers three, the
 * player keeps one. They stack up to their cap and reset with the run.
 */
export type UpgradeId =
  | 'wide'
  | 'slot'
  | 'magnet'
  | 'magazine'
  | 'overclock'
  | 'pierce'
  | 'extend'
  | 'lucky'
  | 'battery'
  | 'repair'
  | 'cache';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  /** One line, what the next level does. */
  text: string;
  /** Highest level. Repair and the score cache can be taken any number of times. */
  cap: number;
  /** Badge colours: highlight, mid, edge, rim, mark. */
  colors: readonly [string, string, string, string, string];
}

export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'wide', name: 'Wide Shot', text: 'Every other shot adds an angled pair. No extra ammo.', cap: 2, colors: ['#FFF1C8', '#FFB347', '#B4511A', '#FFE2A0', '#5A2208'] },
  { id: 'slot', name: 'Extra Slot', text: 'Carry one more power-up.', cap: 2, colors: ['#E8F7FF', '#7EC8FF', '#1F4E96', '#CFEAFF', '#0C2246'] },
  { id: 'magnet', name: 'Ammo Magnet', text: 'Ammo boxes drift to you from farther away.', cap: 2, colors: ['#E4FFF4', '#5FE3B0', '#167158', '#C2FFE6', '#073A2C'] },
  { id: 'magazine', name: 'Deep Magazine', text: 'Ammo boxes hold 25% more.', cap: 3, colors: ['#F0FBFF', '#9FD8E8', '#2F6478', '#DDF6FF', '#12303C'] },
  { id: 'overclock', name: 'Overclock', text: 'Guns fire 12% faster.', cap: 3, colors: ['#FFE9E2', '#FF7A5A', '#9A2414', '#FFD0C2', '#4A0C04'] },
  { id: 'pierce', name: 'Piercing Rounds', text: 'Main shots pass through one ship.', cap: 1, colors: ['#F4ECFF', '#B98AFF', '#4E2496', '#E6D6FF', '#220A48'] },
  { id: 'extend', name: 'Long Charge', text: 'Power-ups last 25% longer. Swarms fire 4 more missiles.', cap: 2, colors: ['#FFF8DC', '#FFD45A', '#9A6A0C', '#FFF0B0', '#4A3002'] },
  { id: 'lucky', name: 'Lucky Finds', text: 'Power-ups drop 20% more often.', cap: 2, colors: ['#FFF0FA', '#FF8AD0', '#9A1F68', '#FFD6F0', '#4A0430'] },
  { id: 'battery', name: 'Shield Battery', text: 'A shield charge now and after every boss.', cap: 1, colors: ['#ECFFF0', '#7CF29A', '#1E7A3A', '#D2FFDC', '#063A16'] },
  { id: 'repair', name: 'Hull Repair', text: 'Get one life back.', cap: 99, colors: ['#FFF4EC', '#FFB08A', '#9A3E1A', '#FFE0CC', '#4A1A06'] },
  { id: 'cache', name: 'Score Cache', text: 'Bank 2,000 points for each loop you have reached.', cap: 99, colors: ['#FFFBEA', '#F2D27A', '#8A6A1C', '#FFF2C4', '#3E2C04'] },
];

export type UpgradeLevels = Partial<Record<UpgradeId, number>>;

export function upgradeDef(id: UpgradeId): UpgradeDef {
  return UPGRADES.find((upgrade) => upgrade.id === id) ?? UPGRADES[0];
}

export function level(levels: UpgradeLevels, id: UpgradeId): number {
  return levels[id] ?? 0;
}

/** The regular pool. Repair joins only when a life is missing; the cache only fills empty cards. */
const POOL: readonly UpgradeId[] = ['wide', 'slot', 'magnet', 'magazine', 'overclock', 'pierce', 'extend', 'lucky', 'battery'];

export function upgradeAvailable(id: UpgradeId, levels: UpgradeLevels, lives: number): boolean {
  if (id === 'repair') return lives < 3;
  return level(levels, id) < upgradeDef(id).cap;
}

/**
 * The three cards for the `bossIndex`-th boss of a run (0 = the first). The
 * order comes only from the run seed and the boss number, so in the daily
 * challenge everyone sees the same cards at the same boss (minus anything they
 * already maxed out).
 */
export function offerUpgrades(seed: number, bossIndex: number, levels: UpgradeLevels, lives: number): UpgradeId[] {
  const rng = streamRng(mixSeed(seed, bossIndex + 1), 'offer');
  const order: UpgradeId[] = [...POOL, 'repair'];
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const picks = order.filter((id) => upgradeAvailable(id, levels, lives)).slice(0, 3);
  while (picks.length < 3) picks.push('cache');
  return picks;
}

export function levelLabel(levels: UpgradeLevels, id: UpgradeId): string {
  const def = upgradeDef(id);
  if (def.cap >= 99) return '';
  const next = level(levels, id) + 1;
  return def.cap === 1 ? '' : `${toRoman(next)} of ${toRoman(def.cap)}`;
}

export function toRoman(n: number): string {
  return ['', 'I', 'II', 'III', 'IV', 'V'][n] ?? String(n);
}

/** "Wide Shot II", for the pause card and the game-over card. */
export function ownedLabels(levels: UpgradeLevels): string[] {
  return UPGRADES.filter((def) => def.cap < 99 && level(levels, def.id) > 0).map((def) =>
    def.cap === 1 ? def.name : `${def.name} ${toRoman(level(levels, def.id))}`,
  );
}

// Effects. Each is a plain number so logic.ts and combat.ts stay readable.

export function extraSlots(levels: UpgradeLevels): number {
  return level(levels, 'slot');
}

export function fireRateBonus(levels: UpgradeLevels): number {
  return 1 + level(levels, 'overclock') * 0.12;
}

export function ammoBonus(levels: UpgradeLevels): number {
  return 1 + level(levels, 'magazine') * 0.25;
}

export function powerDurationBonus(levels: UpgradeLevels): number {
  return 1 + level(levels, 'extend') * 0.25;
}

export function extraMissiles(levels: UpgradeLevels): number {
  return level(levels, 'extend') * 4;
}

export function dropRateBonus(levels: UpgradeLevels): number {
  return 1 + level(levels, 'lucky') * 0.2;
}

/** Ammo magnet reach in pixels (0 = none). */
export function magnetReach(levels: UpgradeLevels): number {
  const lv = level(levels, 'magnet');
  return lv <= 0 ? 0 : 150 + (lv - 1) * 90;
}

export function widePairs(levels: UpgradeLevels): number {
  return level(levels, 'wide');
}

export function pierceCount(levels: UpgradeLevels): number {
  return level(levels, 'pierce');
}
