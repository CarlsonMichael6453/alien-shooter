import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { memoryStore } from '../ui/kv';
import {
  DailyStreakStore,
  EMPTY_STREAK,
  MEDALS,
  STREAK_KEY,
  TIERS,
  activeStreak,
  dayGap,
  medalFor,
  nextMedal,
  nextTier,
  parseStreak,
  recordStreakRun,
  selectedTrail,
  setTrailChoice,
  streakAtRisk,
  streakView,
  tierCount,
  tierFor,
  weekKey,
  type StreakState,
} from './dailyStreak';

function play(days: string[], score = 1000, from: StreakState = EMPTY_STREAK): StreakState {
  return days.reduce((state, day) => recordStreakRun(state, day, score), from);
}

describe('daily streak counting', () => {
  it('counts consecutive UTC days and keeps the best', () => {
    const s = play(['2026-12-01', '2026-12-02', '2026-12-03']);
    assert.equal(s.current, 3);
    assert.equal(s.best, 3);
    assert.equal(s.lastDay, '2026-12-03');
  });

  it('counts many runs on one day as a single streak day', () => {
    const s = play(['2026-12-01', '2026-12-01', '2026-12-01', '2026-12-02', '2026-12-02']);
    assert.equal(s.current, 2);
  });

  it('resets to one after a gap but keeps the best streak', () => {
    const s = play(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05']);
    assert.equal(s.current, 1);
    assert.equal(s.best, 3);
    assert.equal(dayGap('2026-12-03', '2026-12-05'), 2);
  });

  it('crosses month, year and leap-day boundaries by UTC calendar day', () => {
    assert.equal(play(['2026-12-31', '2027-01-01']).current, 2);
    assert.equal(play(['2027-02-28', '2027-03-01']).current, 2);
    assert.equal(play(['2028-02-28', '2028-02-29', '2028-03-01']).current, 3);
    assert.equal(play(['2028-02-28', '2028-03-01']).current, 1);
  });

  it('judges days by the UTC key, so 23:59 and 00:01 UTC are different days', () => {
    const lateOne = new Date('2026-12-05T23:59:59Z').toISOString().slice(0, 10);
    const earlyNext = new Date('2026-12-06T00:00:01Z').toISOString().slice(0, 10);
    assert.equal(play([lateOne, earlyNext]).current, 2);
    // 40 hours apart can still be two days in a row, or a miss, depending on the UTC dates.
    assert.equal(play(['2026-12-05', '2026-12-07']).current, 1);
  });

  it('shows zero once a day has been missed, and flags a streak at risk', () => {
    const s = play(['2026-12-01', '2026-12-02']);
    assert.equal(activeStreak(s, '2026-12-02'), 2);
    assert.equal(streakAtRisk(s, '2026-12-02'), false);
    assert.equal(activeStreak(s, '2026-12-03'), 2);
    assert.equal(streakAtRisk(s, '2026-12-03'), true);
    assert.equal(activeStreak(s, '2026-12-04'), 0);
    assert.equal(activeStreak(EMPTY_STREAK, '2026-12-04'), 0);
  });

  it('never lowers or breaks a streak when a run carries an older date', () => {
    const s = play(['2026-12-01', '2026-12-02', '2026-12-03']);
    const back = recordStreakRun(s, '2026-11-20', 500);
    assert.equal(back.current, 3);
    assert.equal(back.lastDay, '2026-12-03');
  });

  it('ignores a malformed date key', () => {
    assert.equal(recordStreakRun(EMPTY_STREAK, 'nope', 10), EMPTY_STREAK);
  });
});

describe('streak tiers and trails', () => {
  it('lists five tiers at 3, 7, 14, 30 and 60 days', () => {
    assert.deepEqual(TIERS.map((t) => t.days), [3, 7, 14, 30, 60]);
    assert.deepEqual(TIERS.map((t) => t.id), ['ember', 'comet', 'ribbon', 'void', 'nova']);
  });

  it('unlocks a tier exactly on its day', () => {
    assert.equal(tierCount(2), 0);
    assert.equal(tierCount(3), 1);
    assert.equal(tierCount(6), 1);
    assert.equal(tierCount(7), 2);
    assert.equal(tierCount(13), 2);
    assert.equal(tierCount(14), 3);
    assert.equal(tierCount(29), 3);
    assert.equal(tierCount(30), 4);
    assert.equal(tierCount(59), 4);
    assert.equal(tierCount(60), 5);
    assert.equal(tierCount(400), 5);
    assert.equal(tierFor(2), null);
    assert.equal(tierFor(30)?.name, 'Void Fire');
    assert.deepEqual(nextTier(5) && { id: nextTier(5)!.tier.id, left: nextTier(5)!.daysLeft }, { id: 'comet', left: 2 });
    assert.equal(nextTier(60), null);
  });

  it('keeps unlocked tiers after the streak resets', () => {
    const days: string[] = [];
    for (let i = 1; i <= 7; i += 1) days.push(`2026-12-${String(i).padStart(2, '0')}`);
    const built = play(days);
    assert.equal(built.unlocked, 2);
    const broken = recordStreakRun(built, '2026-12-20', 100);
    assert.equal(broken.current, 1);
    assert.equal(broken.unlocked, 2);
    assert.equal(broken.best, 7);
    assert.equal(selectedTrail(broken), 'comet');
  });

  it('defaults to the best unlocked trail, and honours none or a lower pick', () => {
    const s: StreakState = { ...EMPTY_STREAK, unlocked: 4, best: 30, current: 30, lastDay: '2026-12-01' };
    assert.equal(selectedTrail(s), 'void');
    assert.equal(selectedTrail(setTrailChoice(s, 'none')), null);
    assert.equal(selectedTrail(setTrailChoice(s, 'ribbon')), 'ribbon');
    // A tier that is still locked falls back to the best unlocked one.
    assert.equal(selectedTrail(setTrailChoice(s, 'nova')), 'void');
    assert.equal(selectedTrail(EMPTY_STREAK), null);
  });
});

describe('weeks and medals', () => {
  it('starts each UTC week on Monday', () => {
    assert.equal(weekKey('2026-12-07'), '2026-12-07'); // Monday
    assert.equal(weekKey('2026-12-06'), '2026-11-30'); // Sunday belongs to the week before
    assert.equal(weekKey('2026-12-13'), '2026-12-07'); // next Sunday
    assert.equal(weekKey('2026-12-14'), '2026-12-14');
    assert.equal(weekKey('2027-01-01'), '2026-12-28');
  });

  it('puts the medal lines at 15k, 75k and 250k', () => {
    assert.deepEqual(MEDALS.map((m) => m.target), [15_000, 75_000, 250_000]);
    assert.equal(medalFor(14_999), null);
    assert.equal(medalFor(15_000), 'bronze');
    assert.equal(medalFor(74_999), 'bronze');
    assert.equal(medalFor(75_000), 'silver');
    assert.equal(medalFor(249_999), 'silver');
    assert.equal(medalFor(250_000), 'gold');
    assert.equal(nextMedal(20_000)?.medal.id, 'silver');
    assert.equal(nextMedal(20_000)?.remaining, 55_000);
    assert.equal(nextMedal(250_000), null);
  });

  it('totals the best score of each day in the week, not every run', () => {
    let s = EMPTY_STREAK;
    s = recordStreakRun(s, '2026-12-07', 6000);
    s = recordStreakRun(s, '2026-12-07', 4000); // worse run, same day
    s = recordStreakRun(s, '2026-12-07', 9000); // better run replaces
    s = recordStreakRun(s, '2026-12-08', 7000);
    const view = streakView(s, '2026-12-08');
    assert.equal(view.weekTotal, 16_000);
    assert.equal(view.weekMedal, 'bronze');
    assert.equal(view.next?.medal.id, 'silver');
  });

  it('keeps a medal earned in a past week and lists it, newest first', () => {
    let s = EMPTY_STREAK;
    s = recordStreakRun(s, '2026-11-30', 80_000); // silver week of Nov 30
    s = recordStreakRun(s, '2026-12-07', 20_000); // bronze week of Dec 7
    s = recordStreakRun(s, '2026-12-14', 1000); // new week, nothing yet
    const view = streakView(s, '2026-12-14');
    assert.equal(view.weekMedal, null);
    assert.deepEqual(view.pastMedals.map((m) => [m.weekStart, m.medal]), [
      ['2026-12-07', 'bronze'],
      ['2026-11-30', 'silver'],
    ]);
  });

  it('never takes a medal back', () => {
    let s = recordStreakRun(EMPTY_STREAK, '2026-12-07', 260_000);
    assert.equal(s.weeks['2026-12-07'].medal, 'gold');
    s = recordStreakRun(s, '2026-12-08', 0);
    assert.equal(s.weeks['2026-12-07'].medal, 'gold');
  });
});

describe('streak storage', () => {
  it('round-trips through the store and survives bad data', async () => {
    const store = memoryStore();
    const a = new DailyStreakStore(store);
    await a.recordRun('2026-12-01', 5000);
    await a.recordRun('2026-12-02', 6000);
    await a.setTrail('none');
    const b = new DailyStreakStore(store);
    const loaded = await b.load();
    assert.equal(loaded.current, 2);
    assert.equal(loaded.trail, 'none');
    assert.equal(loaded.reached['2026-12-02'], 2);
    assert.equal(parseStreak('{not json').current, 0);
    assert.equal(parseStreak(null).best, 0);
    const hostile = parseStreak(JSON.stringify({ current: -4, best: 'x', unlocked: 99, trail: 'rainbow', weeks: { bad: 1 }, reached: { '2026-12-01': 'a' } }));
    assert.equal(hostile.current, 0);
    assert.equal(hostile.unlocked, 5);
    assert.equal(hostile.trail, 'auto');
    assert.deepEqual(hostile.weeks, {});
    assert.ok(await store.getItem(STREAK_KEY));
  });

  it('keeps the unlocked tiers even if the saved number is lower than the best streak', () => {
    const s = parseStreak(JSON.stringify({ current: 0, best: 14, unlocked: 0, lastDay: '2026-12-01' }));
    assert.equal(s.unlocked, 3);
  });
});
