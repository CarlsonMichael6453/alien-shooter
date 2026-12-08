/**
 * Writes src/game/dailyCalendarData.ts: one daily run for each of the 366 dates of the year.
 *
 *   npx tsx scripts/build-daily-calendar.ts
 *
 * Three layers, the later ones overriding the earlier:
 *   1. Ordinary days. Each gets a start world from its season, one signature rule (what the
 *      day is about), and usually one enemy twist. No two days share a world and rule set.
 *   2. Season events: a week of themed runs in one world (EVENTS).
 *   3. Fixed dates: leap day, April Fools and the like (SPECIALS).
 *
 * To change a day, edit the tables here and run the script again. The game only reads the
 * generated file.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeRules, rulesKey, type RunRules } from '../src/game/runRules';
import type { TwistId } from '../src/game/twists';
import type { PowerKind } from '../src/game/types';

type Rules = Partial<RunRules>;

interface Entry {
  day: string;
  name: string;
  world: number;
  rules: Rules;
  event?: string;
  note?: string;
}

const CINDER = 0;
const ROSE = 1;
const TIDE = 2;
const DRIFT = 3;
const RIME = 4;
const UMBRAL = 5;

// ---------------------------------------------------------------- fixed dates

const SPECIAL = 'Special';

const SPECIALS: Entry[] = [
  { day: '02-02', name: 'Same Day Again', world: RIME, rules: { homeTurf: true, picks: 2 }, note: 'The same world, over and over.' },
  { day: '02-14', name: 'Two Hearts', world: ROSE, rules: { lives: 2, drops: 'wingman', kit: ['wingman'] }, note: 'Nobody flies alone today.' },
  { day: '02-22', name: 'Twos Day', world: ROSE, rules: { lives: 2, picks: 2, score: 2 }, note: 'Two of everything.' },
  { day: '02-29', name: 'Leap Day', world: RIME, rules: { score: 4, drops: 'warp', kit: ['warp'], picks: 2 }, note: 'Comes around once every four years.' },
  { day: '03-03', name: 'Triple Threat', world: UMBRAL, rules: { twists: ['hulls', 'bullets', 'fuse'], score: 3 }, note: 'Three twists from the first wave.' },
  { day: '03-14', name: 'Pi Day', world: DRIFT, rules: { score: 3.14, mix: 'saucers', noUpgrades: true }, note: 'Circles, all the way down.' },
  { day: '03-17', name: 'Lucky Day', world: TIDE, rules: { boons: ['lucky', 'lucky'], dropRate: 2 }, note: 'Everything falls your way.' },
  { day: '04-01', name: "Fools' Parade", world: UMBRAL, rules: { reverse: true, mix: 'saucers', ammo: 'free' }, note: 'Nothing today is the right way around.' },
  { day: '04-12', name: 'First Flight', world: CINDER, rules: { noUpgrades: true, score: 2, kit: ['shield'] }, note: 'One ship, as it left the hangar.' },
  { day: '04-22', name: 'Home World', world: TIDE, rules: { homeTurf: true, fortress: true }, note: 'One world, well defended.' },
  { day: '05-05', name: 'High Five', world: CINDER, rules: { twists: ['hulls', 'bullets', 'swarm', 'fuse', 'tide'], score: 2.5, picks: 2 }, note: 'Five for five.' },
  { day: '06-30', name: 'Asteroid Day', world: DRIFT, rules: { drops: 'bomb', kit: ['bomb', 'bomb', 'bomb'], twists: ['hulls'] }, note: 'Bring something that breaks rock.' },
  { day: '07-04', name: 'Fireworks', world: CINDER, rules: { drops: 'bomb', dropRate: 2, ammo: 'free' }, note: 'Light up the sky.' },
  { day: '07-07', name: 'Lucky Sevens', world: ROSE, rules: { boons: ['lucky', 'lucky'], picks: 2 }, note: 'Seven, seven.' },
  { day: '07-20', name: 'Moonshot', world: RIME, rules: { lives: 1, score: 2, kit: ['shield', 'laser', 'missiles'] }, note: 'One shot at it.' },
  { day: '08-08', name: 'Infinity Day', world: TIDE, rules: { ammo: 'free', fortress: true, twists: ['hulls', 'swarm'] }, note: 'Eight, on its side.' },
  { day: '09-19', name: "Pirate's Plunder", world: TIDE, rules: { picks: 2, ammo: 'lean', score: 1.5 }, note: 'Take what you can carry.' },
  { day: '10-04', name: 'First Satellite', world: UMBRAL, rules: { drops: 'wingman', dropRate: 2, kit: ['wingman'] }, note: 'Something small, in orbit beside you.' },
  { day: '10-10', name: 'Perfect Ten', world: DRIFT, rules: { rush: true, picks: 2 }, note: 'Ten out of ten bosses agree.' },
  { day: '11-05', name: 'Bonfire Night', world: CINDER, rules: { drops: 'rapid', twists: ['fuse'], fire: 1.5 }, note: 'Sparks in every direction.' },
  { day: '12-14', name: 'Winter Meteors', world: RIME, rules: { twists: ['swarm', 'tide'], dropRate: 2, picks: 2, ammo: 'rich' }, note: 'The sky is falling, and it is generous.' },
];

// ---------------------------------------------------------------- season events

interface EventDef {
  name: string;
  days: Entry[];
}

const EVENTS: EventDef[] = [
  {
    name: 'New Year',
    days: [
      { day: '12-31', name: 'Countdown', world: UMBRAL, rules: { rush: true, drops: 'bomb' }, note: 'Midnight is coming.' },
      { day: '01-01', name: 'First Light', world: CINDER, rules: { picks: 2, dropRate: 2, kit: ['shield'] }, note: 'A generous start to the year.' },
    ],
  },
  {
    name: 'Frostfall',
    days: [
      { day: '12-20', name: 'First Snow', world: RIME, rules: { fortress: true } },
      { day: '12-21', name: 'Longest Night', world: UMBRAL, rules: { homeTurf: true, twists: ['hulls', 'tide'] }, note: 'The winter solstice.' },
      { day: '12-22', name: 'Snowball', world: RIME, rules: { picks: 2, boons: ['lucky'] } },
      { day: '12-23', name: 'Sleigh Run', world: RIME, rules: { fire: 1.5, twists: ['tide'] } },
      { day: '12-24', name: 'Silent Night', world: RIME, rules: { homeTurf: true, fortress: true, kit: ['shield'] }, note: 'All is calm.' },
      { day: '12-25', name: 'Gift Day', world: RIME, rules: { picks: 2, dropRate: 2, kit: ['rapid', 'laser', 'missiles'], boons: ['lucky'] }, note: 'Presents for everyone.' },
      { day: '12-26', name: 'Boxing Day', world: RIME, rules: { ammo: 'rich', boons: ['magazine', 'magnet'] }, note: 'Every box is a big one.' },
    ],
  },
  {
    name: 'Spring Bloom',
    days: [
      { day: '03-20', name: 'Equinox', world: ROSE, rules: { fire: 1.5, twists: ['fuse'] }, note: 'Both sides fire faster.' },
      { day: '03-21', name: 'First Bloom', world: ROSE, rules: { kit: ['shield', 'shield'], dropRate: 2 } },
      { day: '03-22', name: 'Pollen Drift', world: ROSE, rules: { mix: 'saucers', twists: ['swarm'] } },
      { day: '03-23', name: 'Thorn Season', world: ROSE, rules: { mix: 'darts', kit: ['shield'] } },
      { day: '03-24', name: 'Rose Guard', world: ROSE, rules: { fortress: true, twists: ['bullets'] } },
      { day: '03-25', name: 'Full Bloom', world: ROSE, rules: { picks: 2, twists: ['swarm', 'hulls'] } },
      { day: '03-26', name: "Matriarch's Garden", world: ROSE, rules: { homeTurf: true, bossHp: 2, bossScore: 2 } },
    ],
  },
  {
    name: 'Tide Week',
    days: [
      { day: '06-05', name: 'Low Tide', world: TIDE, rules: { ammo: 'lean', score: 1.5, kit: ['laser'] } },
      { day: '06-06', name: 'Riptide', world: TIDE, rules: { fire: 1.5, twists: ['tide', 'bullets'] } },
      { day: '06-07', name: 'Pearl Dive', world: TIDE, rules: { boons: ['magnet', 'lucky'], dropRate: 2 } },
      { day: '06-08', name: 'Deep Blue', world: TIDE, rules: { homeTurf: true, drops: 'missiles' }, note: 'World Oceans Day.' },
      { day: '06-09', name: 'Undertow', world: TIDE, rules: { reverse: true, twists: ['tide'] } },
      { day: '06-10', name: 'Needlefin Shoal', world: TIDE, rules: { mix: 'darts', twists: ['swarm'], kit: ['shield', 'shield'] } },
      { day: '06-11', name: 'High Tide', world: TIDE, rules: { picks: 2, twists: ['swarm', 'tide'] } },
    ],
  },
  {
    name: 'Midsummer',
    days: [
      { day: '06-21', name: 'Longest Day', world: CINDER, rules: { fortress: true, ammo: 'free' }, note: 'The summer solstice.' },
      { day: '06-22', name: 'Heat Wave', world: CINDER, rules: { fire: 1.5, twists: ['fuse', 'tide'] } },
      { day: '06-23', name: 'Bonfire', world: CINDER, rules: { drops: 'bomb', dropRate: 2 } },
      { day: '06-24', name: 'Forge Day', world: CINDER, rules: { boons: ['overclock', 'overclock'], twists: ['hulls'] } },
      { day: '06-25', name: 'Ember Brutes', world: CINDER, rules: { mix: 'cruisers', drops: 'laser' } },
      { day: '06-26', name: 'Sun Dogs', world: CINDER, rules: { drops: 'wingman', kit: ['wingman'], twists: ['swarm'] } },
      { day: '06-27', name: 'Scorcher', world: CINDER, rules: { lives: 1, score: 2, fire: 1.5 } },
    ],
  },
  {
    name: 'Meteor Week',
    days: [
      { day: '08-09', name: 'First Streaks', world: DRIFT, rules: { dropRate: 2, twists: ['swarm'] } },
      { day: '08-10', name: 'Star Shower', world: RIME, rules: { ammo: 'free', twists: ['swarm', 'tide'] } },
      { day: '08-11', name: 'Fireball', world: CINDER, rules: { drops: 'bomb', twists: ['hulls'] } },
      { day: '08-12', name: 'Meteor Peak', world: DRIFT, rules: { twists: ['swarm', 'bullets', 'tide'], dropRate: 2, picks: 2 }, note: 'The busiest night of the shower.' },
      { day: '08-13', name: 'Wish List', world: UMBRAL, rules: { picks: 2, boons: ['lucky', 'lucky'], twists: ['fuse'] } },
      { day: '08-14', name: 'Stardust', world: TIDE, rules: { ammo: 'free', drops: 'rapid' } },
      { day: '08-15', name: 'Afterglow', world: ROSE, rules: { fortress: true, drops: 'laser' } },
    ],
  },
  {
    name: 'Harvest Haul',
    days: [
      { day: '09-22', name: 'Equal Night', world: DRIFT, rules: { bossHp: 2, bossScore: 2, picks: 2 }, note: 'The autumn equinox.' },
      { day: '09-23', name: 'Ore Rush', world: DRIFT, rules: { rush: true, kit: ['shield', 'laser', 'missiles'] } },
      { day: '09-24', name: 'Motherlode', world: DRIFT, rules: { score: 1.5, twists: ['hulls', 'swarm'] } },
      { day: '09-25', name: 'Haulers', world: DRIFT, rules: { mix: 'cruisers', ammo: 'rich', twists: ['hulls'] } },
      { day: '09-26', name: 'Stockpile', world: DRIFT, rules: { ammo: 'rich', boons: ['magazine', 'magazine'], twists: ['fuse'] } },
      { day: '09-27', name: 'Claim Jumper', world: DRIFT, rules: { reverse: true, dropRate: 2 } },
      { day: '09-28', name: 'Last Cart', world: DRIFT, rules: { lives: 2, score: 2, twists: ['tide'] } },
    ],
  },
  {
    name: 'Fright Week',
    days: [
      { day: '10-25', name: 'Dusk', world: UMBRAL, rules: { twists: ['bullets'], kit: ['shield'] } },
      { day: '10-26', name: 'Bump in the Night', world: UMBRAL, rules: { mix: 'saucers', twists: ['fuse'] } },
      { day: '10-27', name: 'Graveyard Shift', world: UMBRAL, rules: { noUpgrades: true, score: 2, kit: ['shield', 'shield'] } },
      { day: '10-28', name: 'Swarm of Bats', world: UMBRAL, rules: { mix: 'darts', twists: ['swarm'], ammo: 'free' } },
      { day: '10-29', name: 'Witching Hour', world: UMBRAL, rules: { lives: 2, score: 1.5, twists: ['tide'] } },
      { day: '10-30', name: 'Monster Mash', world: UMBRAL, rules: { rush: true, bossHp: 2, bossScore: 2 } },
      { day: '10-31', name: 'Fright Night', world: UMBRAL, rules: { homeTurf: true, lives: 1, score: 3 }, note: 'Halloween. Do not look behind you.' },
    ],
  },
];

// ---------------------------------------------------------------- ordinary days

/**
 * Start worlds through each season, in a six-day turn. A season opens in its own world two
 * days in six and in four of the other five once each, so over a year every world opens
 * equally often.
 *
 * Hollow Drift, Rime Expanse and Umbral Deep are harder places to start: a run that opens
 * there meets the late worlds before it has any upgrades, and a bot lasted half as long.
 * Every season has exactly three of them in its six days. (Winter used to be all three and
 * spring none, which made a winter of runs that ended twice as fast as spring's.) The world
 * a season leaves out is the one that keeps that count: winter and autumn each drop a hard
 * one, spring and summer a gentle one.
 */
const SEASONS: Array<{ name: string; from: string; worlds: number[] }> = [
  { name: 'winter', from: '12-21', worlds: [RIME, TIDE, UMBRAL, ROSE, RIME, CINDER] },
  { name: 'spring', from: '03-20', worlds: [ROSE, DRIFT, TIDE, UMBRAL, ROSE, RIME] },
  { name: 'summer', from: '06-21', worlds: [CINDER, UMBRAL, TIDE, DRIFT, CINDER, RIME] },
  { name: 'autumn', from: '09-22', worlds: [DRIFT, ROSE, UMBRAL, CINDER, DRIFT, TIDE] },
];

/** Six short words for each world, so a signature can open there six times a year under six names. */
const WORLD_WORDS: string[][] = [
  ['Ember', 'Ashen', 'Molten', 'Charred', 'Kindled', 'Smoky'],
  ['Rose', 'Thorned', 'Petal', 'Crimson', 'Velvet', 'Bloom'],
  ['Tidal', 'Brine', 'Pearl', 'Sunken', 'Coral', 'Abyssal'],
  ['Hollow', 'Drift', 'Iron', 'Rusted', 'Dusty', 'Quarry'],
  ['Frost', 'Rime', 'Glacial', 'Pale', 'Hail', 'Snowy'],
  ['Umbral', 'Night', 'Shadow', 'Gloom', 'Eclipse', 'Void'],
];

/**
 * What else a signature day carries, so the same signature never plays the same way twice
 * in one world:
 *   hard     the rule is the challenge: no twist, and a turn through "nothing" and one
 *            power-up in the first slot.
 *   even     a turn through "no twist" and each single twist.
 *   generous the rule helps the pilot a little: one twist.
 *   lavish   the rule helps the pilot a lot: two twists.
 *
 * The weights come from a bot playing all 366 days, not from how a rule sounds. It lasted
 * about as long on a generous day with one twist as on a plain day, and half as long with
 * two, so only the rules it could not lose with (a shield every wave, two upgrade picks,
 * faster guns) carry a pair. Dart waves sounded hard and played even.
 */
type Weight = 'hard' | 'even' | 'generous' | 'lavish';

interface Signature {
  noun: string;
  weight: Weight;
  rules: Rules | ((turn: number) => Rules);
}

const RACKS: PowerKind[][] = [
  ['rapid', 'laser', 'missiles'],
  ['shield', 'bomb', 'wingman'],
  ['laser', 'warp', 'shield'],
  ['missiles', 'bomb', 'rapid'],
  ['wingman', 'laser', 'warp'],
  ['shield', 'rapid', 'missiles'],
  ['bomb', 'warp', 'wingman'],
  ['laser', 'shield', 'bomb'],
  ['warp', 'missiles', 'wingman'],
  ['rapid', 'shield', 'laser'],
  ['bomb', 'missiles', 'warp'],
  ['wingman', 'rapid', 'bomb'],
];

const SIGNATURES: Signature[] = [
  // Every power-up is one kind.
  { noun: 'Lances', weight: 'even', rules: { drops: 'laser' } },
  { noun: 'Rapid Fire', weight: 'even', rules: { drops: 'rapid' } },
  { noun: 'Bombardment', weight: 'even', rules: { drops: 'bomb' } },
  // Not "every power-up is a shield": a bot could not lose that day in 45 minutes. See the check below.
  { noun: 'Bulwark', weight: 'generous', rules: { kit: ['shield', 'shield', 'shield'] } },
  { noun: 'Squadron', weight: 'even', rules: { drops: 'wingman' } },
  { noun: 'Slipstream', weight: 'even', rules: { drops: 'warp' } },
  { noun: 'Salvo', weight: 'even', rules: { drops: 'missiles' } },
  // Every wave is one kind of ship.
  { noun: 'Dart Swarm', weight: 'even', rules: { mix: 'darts' } },
  { noun: 'Saucers', weight: 'even', rules: { mix: 'saucers' } },
  { noun: 'Ironclads', weight: 'even', rules: { mix: 'cruisers' } },
  // Higher stakes.
  { noun: 'Glass Cannon', weight: 'hard', rules: { lives: 1, score: 2 } },
  { noun: 'Thin Ice', weight: 'hard', rules: { lives: 2, score: 1.5 } },
  { noun: 'Purist', weight: 'hard', rules: { noUpgrades: true, score: 2 } },
  { noun: 'Rations', weight: 'hard', rules: { ammo: 'lean', score: 1.5 } },
  { noun: 'Titans', weight: 'hard', rules: { bossHp: 2, bossScore: 2 } },
  // A different shape of run.
  { noun: 'Boss Rush', weight: 'hard', rules: { rush: true } },
  { noun: 'Backtrack', weight: 'even', rules: { reverse: true } },
  { noun: 'Home Turf', weight: 'even', rules: { homeTurf: true } },
  // Help for the pilot.
  { noun: 'Double Deck', weight: 'lavish', rules: { picks: 2 } },
  { noun: 'Open Fire', weight: 'generous', rules: { ammo: 'free' } },
  { noun: 'Windfall', weight: 'generous', rules: { dropRate: 2 } },
  { noun: 'Fortress', weight: 'lavish', rules: { fortress: true } },
  { noun: 'Overdrive', weight: 'lavish', rules: { fire: 1.5 } },
  { noun: 'Bounty', weight: 'generous', rules: { ammo: 'rich' } },
  { noun: 'Full Rack', weight: 'generous', rules: (turn) => ({ kit: RACKS[turn % RACKS.length] }) },
  // A head start: one upgrade already fitted.
  { noun: 'Broadside', weight: 'generous', rules: { boons: ['wide'] } },
  { noun: 'Skewer', weight: 'generous', rules: { boons: ['pierce'] } },
  { noun: 'Hair Trigger', weight: 'generous', rules: { boons: ['overclock'] } },
  { noun: 'Magnet', weight: 'lavish', rules: { boons: ['magnet'] } },
  { noun: 'Battery', weight: 'lavish', rules: { boons: ['battery'] } },
  { noun: 'Lucky Break', weight: 'generous', rules: { boons: ['lucky'] } },
  { noun: 'Long Burn', weight: 'generous', rules: { boons: ['extend'] } },
  { noun: 'Hoard', weight: 'generous', rules: { boons: ['magazine'] } },
  { noun: 'Pack Mule', weight: 'generous', rules: { boons: ['slot'] } },
];

const SINGLE: TwistId[][] = [['hulls'], ['bullets'], ['swarm'], ['fuse'], ['tide']];
// Hulls, swarm and fuse add to the fight; bullets and tide only speed it up. A pair is one of
// each: two of the first kind together (tougher ships, and more of them) halved the bot's run.
const PAIRS: TwistId[][] = [
  ['hulls', 'bullets'],
  ['swarm', 'tide'],
  ['fuse', 'bullets'],
  ['hulls', 'tide'],
  ['swarm', 'bullets'],
  ['fuse', 'tide'],
];
const STARTERS: PowerKind[] = ['shield', 'laser', 'missiles', 'rapid', 'wingman', 'bomb', 'warp'];
const EXTRAS: Record<Weight, Rules[]> = {
  hard: [{}, ...STARTERS.map((kind) => ({ kit: [kind] }))],
  even: [{}, ...SINGLE.map((twists) => ({ twists }))],
  generous: SINGLE.map((twists) => ({ twists })),
  lavish: PAIRS.map((twists) => ({ twists })),
};

// ---------------------------------------------------------------- build

const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const ALL_DAYS: string[] = [];
MONTH_DAYS.forEach((count, month) => {
  for (let d = 1; d <= count; d += 1) ALL_DAYS.push(`${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
});

function seasonOf(day: string): { name: string; worlds: number[]; index: number } {
  // Seasons ordered by start date; the one that started most recently owns the day.
  const order = [...SEASONS].sort((a, b) => (a.from < b.from ? -1 : 1));
  let current = order[order.length - 1];
  for (const season of order) if (season.from <= day) current = season;
  const start = ALL_DAYS.indexOf(current.from);
  const at = ALL_DAYS.indexOf(day);
  const index = (at - start + ALL_DAYS.length) % ALL_DAYS.length;
  return { name: current.name, worlds: current.worlds, index };
}

/** Small seeded generator, so the table comes out the same every time the script runs. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const fixed = new Map<string, Entry>();
for (const event of EVENTS) for (const entry of event.days) fixed.set(entry.day, { ...entry, event: event.name });
for (const entry of SPECIALS) {
  if (fixed.has(entry.day)) throw new Error(`${entry.day} is both an event day and a special`);
  fixed.set(entry.day, { ...entry, event: SPECIAL });
}

const usedKeys = new Set<string>();
const usedNames = new Set<string>();
const keyOf = (world: number, rules: Rules) => `${world}|${rulesKey(makeRules(rules))}`;
for (const entry of fixed.values()) {
  const key = keyOf(entry.world, entry.rules);
  if (usedKeys.has(key)) throw new Error(`${entry.day} ${entry.name} plays the same as another fixed day`);
  if (usedNames.has(entry.name)) throw new Error(`two fixed days are both named ${entry.name}`);
  usedKeys.add(key);
  usedNames.add(entry.name);
}

// Signatures come round in shuffled turns, so each shows up about nine times a year and
// never twice in the same week.
const next = rng(20261225);
const queue: number[] = [];
function nextSignature(recent: number[]): number {
  for (let guard = 0; guard < 400; guard += 1) {
    if (queue.length === 0) queue.push(...shuffled(SIGNATURES.map((_, i) => i), next));
    const at = queue.findIndex((id) => !recent.includes(id));
    if (at >= 0) return queue.splice(at, 1)[0];
    queue.push(...shuffled(SIGNATURES.map((_, i) => i), next));
  }
  throw new Error('could not place a signature');
}

// Each signature starts its turn through the extras and the world words at a different place,
// so a month is not all "Hardened Hulls" and every Rime run is not "Frost".
const turns = SIGNATURES.map((_, i) => i * 3);
const wordAt = new Map<string, number>();
const entries: Entry[] = [];
const recent: number[] = [];

for (const day of ALL_DAYS) {
  const set = fixed.get(day);
  if (set) {
    entries.push(set);
    continue;
  }
  const season = seasonOf(day);
  const world = season.worlds[season.index % season.worlds.length];
  const id = nextSignature(recent);
  recent.push(id);
  if (recent.length > 6) recent.shift();
  const signature = SIGNATURES[id];
  const options = EXTRAS[signature.weight];
  let placed: Entry | null = null;
  for (let attempt = 0; attempt < 60 && !placed; attempt += 1) {
    const turn = turns[id];
    turns[id] += 1;
    const base = typeof signature.rules === 'function' ? signature.rules(turn) : signature.rules;
    const rules: Rules = { ...base, ...options[turn % options.length] };
    const key = keyOf(world, rules);
    if (usedKeys.has(key)) continue;
    const slot = `${world}|${signature.noun}`;
    const used = wordAt.get(slot) ?? 0;
    if (used >= WORLD_WORDS[world].length) throw new Error(`${signature.noun} has opened in world ${world} too often to name`);
    const words = WORLD_WORDS[world];
    const name = `${words[(used + id) % words.length]} ${signature.noun}`;
    if (usedNames.has(name)) throw new Error(`${name} is already taken`);
    wordAt.set(slot, used + 1);
    usedKeys.add(key);
    usedNames.add(name);
    placed = { day, name, world, rules };
  }
  if (!placed) throw new Error(`no free rule set for ${day}`);
  entries.push(placed);
}

if (entries.length !== 366) throw new Error(`expected 366 days, built ${entries.length}`);
// A day of nothing but shields does not end: a mid-skill bot that lasts 16 minutes of regular
// Endless was still flying after 45 on seven of ten such days, two opening twists and all.
// A daily run has to be losable, so shields come as a kit or a rule, never as every drop.
for (const entry of entries) {
  if (entry.rules.drops === 'shield') throw new Error(`${entry.day} ${entry.name}: a day of only shields never ends`);
}

// ---------------------------------------------------------------- write

function literal(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(literal).join(', ')}]`;
  if (typeof value === 'string') return value.includes("'") ? JSON.stringify(value) : `'${value}'`;
  if (value && typeof value === 'object') {
    const parts = Object.entries(value).map(([key, inner]) => `${key}: ${literal(inner)}`);
    return parts.length > 0 ? `{ ${parts.join(', ')} }` : '{}';
  }
  return String(value);
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const lines: string[] = [];
let month = '';
for (const entry of entries) {
  const m = entry.day.slice(0, 2);
  if (m !== month) {
    month = m;
    lines.push(`  // ${MONTH_NAMES[Number(m) - 1]}`);
  }
  const fields = [`day: '${entry.day}'`, `name: ${literal(entry.name)}`, `world: ${entry.world}`, `rules: ${literal(entry.rules)}`];
  if (entry.event) fields.push(`event: ${literal(entry.event)}`);
  if (entry.note) fields.push(`note: ${literal(entry.note)}`);
  lines.push(`  { ${fields.join(', ')} },`);
}

const file = `/**
 * Generated by scripts/build-daily-calendar.ts. Do not edit by hand: change the tables in
 * that script and run \`npx tsx scripts/build-daily-calendar.ts\`.
 *
 * One daily run for each of the 366 dates of the year. Worlds: 0 Cinder Reach, 1 Rosefall,
 * 2 Tidehollow, 3 Hollow Drift, 4 Rime Expanse, 5 Umbral Deep.
 */
import type { CalendarEntry } from './dailyCalendar';

export const CALENDAR: readonly CalendarEntry[] = [
${lines.join('\n')}
];
`;

writeFileSync(join(__dirname, '..', 'src', 'game', 'dailyCalendarData.ts'), file);
const events = entries.filter((entry) => entry.event && entry.event !== SPECIAL).length;
const specials = entries.filter((entry) => entry.event === SPECIAL).length;
console.log(`Wrote ${entries.length} days: ${specials} fixed dates, ${events} event days, ${entries.length - events - specials} ordinary days.`);
