import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dailySeed } from './daily';
import { calendarEntries, dailyLines, dailyRun, dailySetup, dailySummary, dailyTagline, dailyWorldName } from './dailyCalendar';
import { PLAIN_RULES, describeRules, makeRules, rulesKey } from './runRules';
import { UPGRADES } from './runUpgrades';
import { TWISTS } from './twists';
import { POWER_KINDS } from './types';

const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function everyDay(): string[] {
  const days: string[] = [];
  MONTH_DAYS.forEach((count, month) => {
    for (let d = 1; d <= count; d += 1) days.push(`${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  });
  return days;
}

describe('daily calendar', () => {
  const entries = calendarEntries();

  it('has a run for each of the 366 dates of the year, in order, leap day included', () => {
    assert.equal(entries.length, 366);
    assert.deepEqual(entries.map((entry) => entry.day), everyDay());
    assert.ok(entries.some((entry) => entry.day === '02-29'));
  });

  it('gives every date its own name and its own way of playing', () => {
    const names = new Set(entries.map((entry) => entry.name));
    assert.equal(names.size, 366, 'every run has a name of its own');
    const plays = new Set(entries.map((entry) => `${entry.world}|${rulesKey(makeRules(entry.rules))}`));
    assert.equal(plays.size, 366, 'no two days share a start world and rule set');
    // Every day changes something: none is plain Endless under a new name.
    for (const entry of entries) {
      assert.notEqual(rulesKey(makeRules(entry.rules)), rulesKey(PLAIN_RULES), `${entry.day} ${entry.name}`);
    }
  });

  it('uses only worlds, twists, power-ups and upgrades the game has', () => {
    const twists = new Set(TWISTS.map((twist) => twist.id));
    const upgrades = new Set(UPGRADES.filter((def) => def.cap < 99).map((def) => def.id));
    for (const entry of entries) {
      const label = `${entry.day} ${entry.name}`;
      assert.ok(Number.isInteger(entry.world) && entry.world >= 0 && entry.world <= 5, label);
      const rules = makeRules(entry.rules);
      for (const twist of rules.twists) assert.ok(twists.has(twist), `${label}: twist ${twist}`);
      assert.equal(new Set(rules.twists).size, rules.twists.length, `${label}: a twist listed twice`);
      for (const kind of rules.kit) assert.ok(POWER_KINDS.includes(kind), `${label}: kit ${kind}`);
      assert.ok(rules.kit.length <= 3, `${label}: the kit fits the three slots`);
      for (const boon of rules.boons) {
        assert.ok(upgrades.has(boon), `${label}: boon ${boon}`);
        const cap = UPGRADES.find((def) => def.id === boon)!.cap;
        assert.ok(rules.boons.filter((id) => id === boon).length <= cap, `${label}: ${boon} past its cap`);
      }
      if (rules.drops) assert.ok(POWER_KINDS.includes(rules.drops), label);
      assert.ok(rules.lives >= 1 && rules.lives <= 3, label);
      assert.ok(rules.score >= 1 && rules.score <= 4, label);
      assert.ok(rules.picks === 1 || rules.picks === 2, label);
      // A day with no upgrade cards cannot also ask for two of them.
      assert.ok(!(rules.noUpgrades && rules.picks > 1), label);
      // The worlds either move forward, move back, or stay: never two at once.
      assert.ok(!(rules.reverse && rules.homeTurf), label);
    }
  });

  it('describes every run in a few short lines that fit the menu and the banner', () => {
    for (const entry of entries) {
      const run = dailyRun(`2028-${entry.day}`);
      const lines = dailyLines(run);
      const label = `${entry.day} ${entry.name}`;
      assert.ok(lines.length >= 1 && lines.length <= 6, `${label}: ${lines.length} lines`);
      for (const line of lines) {
        assert.ok(line.length > 3 && line.length <= 64, `${label}: "${line}"`);
        assert.ok(!/undefined|NaN|null/.test(line), `${label}: "${line}"`);
      }
      assert.ok(entry.name.length <= 20, `${label}: name too long for one line of the daily card`);
      const tagline = dailyTagline(run);
      assert.ok(tagline.length > 3 && tagline.length <= 64, `${label}: tagline "${tagline}"`);
      const summary = dailySummary(run);
      assert.ok(summary.includes(dailyWorldName(run)), `${label}: the summary names the world`);
      assert.equal((summary.match(new RegExp(dailyWorldName(run), 'g')) ?? []).length, 1, `${label}: and names it once`);
    }
  });

  it('keeps the fixed dates: leap day, April Fools, Halloween, Christmas and the rest', () => {
    const leap = dailyRun('2028-02-29');
    assert.equal(leap.name, 'Leap Day');
    assert.equal(leap.rules.score, 4);
    assert.deepEqual(leap.rules.kit, ['warp']);
    assert.equal(leap.rules.drops, 'warp');
    assert.equal(leap.event, 'Special');
    assert.match(leap.note, /four years/);

    const fools = dailyRun('2027-04-01');
    assert.equal(fools.name, "Fools' Parade");
    assert.equal(fools.rules.reverse, true);
    assert.equal(fools.world, 5, 'the last world comes first');

    const fright = dailyRun('2027-10-31');
    assert.equal(fright.name, 'Fright Night');
    assert.equal(fright.event, 'Fright Week');
    assert.equal(fright.rules.lives, 1);
    assert.equal(fright.rules.homeTurf, true);
    assert.equal(dailyWorldName(fright), 'Umbral Deep');

    const gift = dailyRun('2026-12-25');
    assert.equal(gift.name, 'Gift Day');
    assert.equal(gift.event, 'Frostfall');
    assert.equal(gift.rules.picks, 2);
    assert.equal(gift.rules.dropRate, 2);
    assert.equal(gift.rules.kit.length, 3);

    for (const [day, name] of [
      ['01-01', 'First Light'],
      ['02-14', 'Two Hearts'],
      ['03-14', 'Pi Day'],
      ['07-04', 'Fireworks'],
      ['07-20', 'Moonshot'],
      ['12-31', 'Countdown'],
    ]) {
      assert.equal(dailyRun(`2027-${day}`).name, name);
    }
    assert.equal(dailyRun('2027-03-14').rules.score, 3.14);
  });

  it('runs each season event as a week of its own in its own world', () => {
    const events = new Map<string, typeof entries[number][]>();
    for (const entry of entries) {
      if (!entry.event || entry.event === 'Special') continue;
      events.set(entry.event, [...(events.get(entry.event) ?? []), entry]);
    }
    assert.deepEqual([...events.keys()].sort(), ['Fright Week', 'Frostfall', 'Harvest Haul', 'Meteor Week', 'Midsummer', 'New Year', 'Spring Bloom', 'Tide Week']);
    for (const [name, days] of events) {
      assert.equal(days.length, name === 'New Year' ? 2 : 7, name);
    }
    const worldOf = (name: string) => new Set(events.get(name)!.map((entry) => entry.world));
    assert.deepEqual([...worldOf('Spring Bloom')], [1]);
    assert.deepEqual([...worldOf('Tide Week')], [2]);
    assert.deepEqual([...worldOf('Midsummer')], [0]);
    assert.deepEqual([...worldOf('Harvest Haul')], [3]);
    assert.deepEqual([...worldOf('Fright Week')], [5]);
    assert.ok(worldOf('Frostfall').has(4));
  });

  it('leans each season on its own world without piling the hard starts into one season', () => {
    const ordinary = (from: string, to: string) => entries.filter((entry) => !entry.event && entry.day >= from && entry.day <= to);
    const tally = (from: string, to: string) => {
      const count = new Map<number, number>();
      for (const entry of ordinary(from, to)) count.set(entry.world, (count.get(entry.world) ?? 0) + 1);
      return count;
    };
    // Hollow Drift, Rime Expanse and Umbral Deep are the harder worlds to open in.
    const HARD = [3, 4, 5];
    const seasons: Array<[string, string, string, number, number]> = [
      ['winter', '01-02', '03-19', 4, 3],
      ['spring', '03-27', '06-04', 1, 0],
      ['summer', '06-28', '09-21', 0, 1],
      ['autumn', '09-29', '12-19', 3, 4],
    ];
    for (const [name, from, to, home, leftOut] of seasons) {
      const count = tally(from, to);
      const days = ordinary(from, to).length;
      const most = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
      assert.equal(most, home, `${name} opens in its own world most often`);
      assert.ok(!count.has(leftOut), `${name} leaves world ${leftOut} out`);
      assert.equal(count.size, 5, `${name} visits five worlds`);
      const hard = HARD.reduce((sum, world) => sum + (count.get(world) ?? 0), 0) / days;
      assert.ok(hard > 0.4 && hard < 0.6, `${name}: ${Math.round(hard * 100)}% of its days open in a hard world`);
    }
    // Over the year no world opens much more often than another.
    const year = new Map<number, number>();
    for (const entry of entries) year.set(entry.world, (year.get(entry.world) ?? 0) + 1);
    const counts = [...year.values()];
    assert.equal(counts.length, 6);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 16, `worlds open ${counts.join(', ')} times`);
  });

  it('has no day of nothing but shields, which a run cannot lose', () => {
    for (const entry of entries) assert.notEqual(entry.rules.drops, 'shield', `${entry.day} ${entry.name}`);
  });

  it('brings the same run round every year, with new ships and drops', () => {
    assert.equal(dailyRun('2027-03-14').name, dailyRun('2031-03-14').name);
    assert.deepEqual(dailyRun('2027-08-12').rules, dailyRun('2040-08-12').rules);
    assert.notEqual(dailySeed('2027-03-14'), dailySeed('2031-03-14'));
    const setup = dailySetup('2027-03-14');
    assert.equal(setup.seed, dailySeed('2027-03-14'));
    assert.equal(setup.startWorld, setup.run.world);
    assert.deepEqual(dailySetup('2027-03-14'), dailySetup('2027-03-14'));
  });

  it('falls back to a plain run for a date it cannot read', () => {
    const odd = dailyRun('not a date');
    assert.equal(odd.world, 0);
    assert.deepEqual(odd.rules, makeRules());
    assert.equal(dailyRun('2027-02-30').name, odd.name, 'a date that is on no calendar');
  });
});

describe('run rules text', () => {
  it('says nothing about a plain run', () => {
    assert.deepEqual(describeRules(PLAIN_RULES, 'Cinder Reach'), []);
  });

  it('puts each rule in plain words', () => {
    const lines = (partial: Parameters<typeof makeRules>[0]) => describeRules(makeRules(partial), 'Rime Expanse');
    assert.deepEqual(lines({ rush: true }), ['Every wave is a boss']);
    assert.deepEqual(lines({ homeTurf: true }), ['The run never leaves Rime Expanse']);
    assert.deepEqual(lines({ reverse: true }), ['The worlds run backwards']);
    assert.deepEqual(lines({ mix: 'darts' }), ['Every wave is darts']);
    assert.deepEqual(lines({ drops: 'laser' }), ['Power-ups are only lasers and shields']);
    assert.deepEqual(lines({ lives: 1, score: 2 }), ['One life', 'Double score']);
    assert.deepEqual(lines({ lives: 2, score: 1.5 }), ['Two lives', 'Score x1.5']);
    assert.deepEqual(lines({ score: 3.14 }), ['Score x3.14']);
    assert.deepEqual(lines({ score: 4 }), ['Four times the score']);
    assert.deepEqual(lines({ noUpgrades: true }), ['No upgrade cards']);
    assert.deepEqual(lines({ picks: 2 }), ['Pick two upgrades after every boss']);
    assert.deepEqual(lines({ ammo: 'free' }), ['Guns never run dry']);
    assert.deepEqual(lines({ ammo: 'lean' }), ['Ammo boxes hold half']);
    assert.deepEqual(lines({ ammo: 'rich' }), ['Ammo boxes hold double']);
    assert.deepEqual(lines({ fire: 1.5 }), ['Guns fire 50% faster']);
    assert.deepEqual(lines({ dropRate: 2 }), ['Power-ups drop twice as often']);
    assert.deepEqual(lines({ fortress: true }), ['Your shield comes back every wave']);
    assert.deepEqual(lines({ bossHp: 2, bossScore: 2 }), ['Bosses have double health and pay double points']);
    assert.deepEqual(lines({ kit: ['shield', 'laser', 'missiles'] }), ['Starts with a shield, a laser and a missile swarm']);
    assert.deepEqual(lines({ drops: 'bomb' }), ['Power-ups are only bombs and shields']);
    assert.deepEqual(lines({ drops: 'wingman' }), ['Power-ups are only wingmen and shields']);
    assert.deepEqual(lines({ drops: 'rapid' }), ['Power-ups are only rapid fire and shields']);
    assert.deepEqual(lines({ drops: 'shield' }), ['Every power-up is a shield']);
    assert.deepEqual(lines({ kit: ['shield', 'shield'] }), ['Starts with two shields']);
    assert.deepEqual(lines({ kit: ['bomb', 'bomb', 'bomb'] }), ['Starts with three bombs']);
    assert.deepEqual(lines({ boons: ['wide'] }), ['Wide Shot already fitted']);
    assert.deepEqual(lines({ boons: ['overclock', 'overclock'] }), ['Overclock II already fitted']);
    assert.deepEqual(lines({ boons: ['magazine', 'magnet'] }), ['Deep Magazine and Ammo Magnet already fitted']);
    assert.deepEqual(lines({ twists: ['bullets'] }), ['Enemy shots fly 18% faster']);
  });

  it('clamps lives and picks to what the game can show', () => {
    assert.equal(makeRules({ lives: 9 }).lives, 3);
    assert.equal(makeRules({ lives: 0 }).lives, 1);
    assert.equal(makeRules({ picks: 5 }).picks, 2);
  });
});
