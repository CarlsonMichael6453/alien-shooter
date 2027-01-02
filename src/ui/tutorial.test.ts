import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { memoryStore } from './kv';
import {
  CEASEFIRE_SECONDS,
  FRESH_TUTORIAL,
  POWER_HINT_SECONDS,
  TUTORIAL_POWER_DELAY,
  advanceTutorial,
  advanceFirstRunTutorial,
  migrateTutorial,
  replayTutorial,
  freshSession,
  holdsEnemyFire,
  loadTutorial,
  parseTutorial,
  saveTutorial,
  tutorialCue,
  type TutorialFrame,
  type TutorialProgress,
  type TutorialSession,
} from './tutorial';

const field = (overrides: Partial<TutorialFrame> = {}): TutorialFrame => ({
  mode: 'playing',
  dt: 0.05,
  shipX: 180,
  shipY: 640,
  moveInput: false,
  shotsFired: 0,
  shotsBefore: 0,
  ammo: 200,
  ammoBefore: 200,
  inventory: 0,
  inventoryBefore: 0,
  frozen: false,
  ...overrides,
});

describe('tutorial prompts', () => {
  it('leaves the tutorial untouched when a presentation suppresses hints', () => {
    const partial: TutorialProgress = { moved: true, fired: false, ammo: false, power: false };
    const session = freshSession();
    const campaign = advanceTutorial(
      partial,
      session,
      field({ skip: true, moveInput: true, shipX: 40, shotsFired: 4, shotsBefore: 0, ammo: 260, ammoBefore: 200, inventory: 1 }),
    );
    assert.equal(campaign.cue, null);
    assert.deepEqual(campaign.progress, partial);
    assert.equal(campaign.session, session);
    const endless = advanceTutorial(FRESH_TUTORIAL, freshSession(), field());
    assert.equal(endless.cue, 'move');
  });

  it('claims one shared first playable run, preserves it across pause, and never repeats after quit or death', () => {
    for (const blocked of [false, true]) {
      const start = advanceFirstRunTutorial(migrateTutorial(FRESH_TUTORIAL, false), freshSession(), field({ skip: blocked }));
      assert.equal(start.progress.runSeen, true);
      assert.equal(start.session.inRun, true);
      assert.equal(start.cue, blocked ? null : 'move');
      const resume = advanceFirstRunTutorial(start.progress, start.session, field());
      assert.equal(resume.cue, 'move');
      const paused = advanceFirstRunTutorial(resume.progress, resume.session, field({ frozen: true }));
      assert.equal(paused.cue, null);
      assert.equal(paused.session.inRun, true);
      for (const mode of ['over', 'ready'] as const) {
        const ended = advanceFirstRunTutorial(paused.progress, paused.session, field({ mode }));
        const again = advanceFirstRunTutorial(ended.progress, ended.session, field());
        assert.equal(again.cue, null);
        assert.equal(again.session.inRun, false);
      }
      const reload = advanceFirstRunTutorial(parseTutorial(JSON.stringify(start.progress)), freshSession(), field());
      assert.equal(reload.cue, null);
    }
  });

  it('migrates returning pilots, keeps explicit replay, and does not wait for free-ammo drops', () => {
    assert.equal(migrateTutorial(FRESH_TUTORIAL, true).runSeen, true);
    assert.equal(migrateTutorial({ ...FRESH_TUTORIAL, moved: true }, false).runSeen, true);
    assert.equal(migrateTutorial(FRESH_TUTORIAL, false).runSeen, false);
    assert.equal(migrateTutorial(replayTutorial(), true).runSeen, false);
    assert.equal(parseTutorial(JSON.stringify(replayTutorial())).runSeen, false);
    const replay = advanceFirstRunTutorial(replayTutorial(), freshSession(), field({ freeAmmo: true }));
    assert.equal(replay.progress.ammo, true);
    assert.equal(replay.cue, 'move');
  });

  it('starts a run on the move prompt and switches after the ship actually moves', () => {
    const started = advanceTutorial(FRESH_TUTORIAL, freshSession(), field());
    assert.equal(started.cue, 'move');
    assert.equal(started.session.inRun, true);
    assert.equal(started.progress.moved, false);

    const nudged = advanceTutorial(started.progress, started.session, field({ moveInput: true, shipX: 188, shipY: 640 }));
    assert.equal(nudged.cue, 'move');

    const moved = advanceTutorial(nudged.progress, nudged.session, field({ moveInput: true, shipX: 210, shipY: 620 }));
    assert.equal(moved.cue, 'shoot');
    assert.equal(moved.progress.moved, true);
  });

  it('dismisses the shoot prompt on the first shot and waits to explain a power-up', () => {
    const learned: TutorialProgress = { moved: true, fired: false, ammo: false, power: false };
    const session: TutorialSession = { ...freshSession(), inRun: true, shipMoved: true, anchorX: 180, anchorY: 640 };
    const shooting = advanceTutorial(learned, session, field({ shotsFired: 1, shotsBefore: 0 }));
    assert.equal(shooting.cue, 'ammo');
    assert.equal(shooting.progress.fired, true);

    const grabbed = advanceTutorial(shooting.progress, shooting.session, field({ ammo: 300, ammoBefore: 200, shotsFired: 1 }));
    assert.equal(grabbed.cue, 'pickup');
    assert.equal(grabbed.progress.ammo, true);

    const holding = advanceTutorial(grabbed.progress, grabbed.session, field({ inventory: 1, inventoryBefore: 0, shotsFired: 1, ammo: 300 }));
    assert.equal(holding.cue, 'power');
    assert.equal(holding.progress.power, false);
  });

  it('dismisses the power prompt when the icon is used or the hint times out', () => {
    const learned: TutorialProgress = { moved: true, fired: true, ammo: true, power: false };
    const session: TutorialSession = { ...freshSession(), inRun: true, anchorX: 180, anchorY: 640 };
    const used = advanceTutorial(learned, session, field({ inventory: 0, inventoryBefore: 1 }));
    assert.equal(used.cue, null);
    assert.equal(used.progress.power, true);

    const waiting = tutorialCue(learned, {
      playing: true,
      shipMoved: false,
      shot: false,
      ammoCollected: false,
      inventoryCount: 2,
      powerUsed: false,
      powerHintElapsed: POWER_HINT_SECONDS - 0.1,
    });
    assert.equal(waiting.cue, 'power');
    const timedOut = tutorialCue(learned, {
      playing: true,
      shipMoved: false,
      shot: false,
      ammoCollected: false,
      inventoryCount: 2,
      powerUsed: false,
      powerHintElapsed: POWER_HINT_SECONDS,
    });
    assert.equal(timedOut.cue, null);
    assert.equal(timedOut.progress.power, true);
  });

  it('does not repeat a completed step, including after the run ends', () => {
    const done: TutorialProgress = { moved: true, fired: true, ammo: true, power: true };
    const again = advanceTutorial(done, freshSession(), field({ inventory: 3 }));
    assert.equal(again.cue, null);
    assert.deepEqual(again.progress, done);

    const ended = advanceTutorial(done, again.session, field({ mode: 'over' }));
    assert.equal(ended.cue, null);
    assert.equal(ended.session.inRun, false);
  });

  it('does not complete a step or spend the power timeout while frozen', () => {
    const learned: TutorialProgress = { moved: false, fired: false, ammo: false, power: false };
    const frozen = advanceTutorial(learned, { ...freshSession(), inRun: true, anchorX: 10, anchorY: 10 }, field({ frozen: true, moveInput: true, shipX: 80 }));
    assert.equal(frozen.cue, 'move');
    assert.equal(frozen.progress.moved, false);
    assert.equal(frozen.session.powerElapsed, 0);
  });

  it('holds the power-up prompt until the forced drop is due', () => {
    let progress: TutorialProgress = { moved: true, fired: true, ammo: true, power: false };
    let session: TutorialSession = { ...freshSession(), inRun: true, anchorX: 180, anchorY: 640 };
    for (let elapsed = 0; elapsed < TUTORIAL_POWER_DELAY - 0.05; elapsed += 0.05) {
      const waiting = advanceTutorial(progress, session, field());
      progress = waiting.progress;
      session = waiting.session;
      assert.equal(waiting.cue, 'pickup');
      assert.ok(waiting.session.powerDropWait < TUTORIAL_POWER_DELAY);
    }
    const due = advanceTutorial(progress, session, field());
    assert.equal(due.cue, 'pickup');
    assert.ok(due.session.powerDropWait >= TUTORIAL_POWER_DELAY);
  });

  it('persists completion and can be replayed from a cleared save', async () => {
    const store = memoryStore();
    const done: TutorialProgress = { moved: true, fired: true, ammo: false, power: false };
    await saveTutorial(store, done);
    assert.deepEqual(await loadTutorial(store), done);
    await saveTutorial(store, FRESH_TUTORIAL);
    assert.deepEqual(await loadTutorial(store), FRESH_TUTORIAL);
    assert.deepEqual(parseTutorial('{"moved":true,"nope":1}'), { moved: true, fired: false, ammo: false, power: false });
    assert.deepEqual(parseTutorial('{"moved":true,"fired":true,"power":true}'), { moved: true, fired: true, ammo: true, power: true });
    assert.deepEqual(parseTutorial('not-json'), FRESH_TUTORIAL);
    assert.deepEqual(await loadTutorial(memoryStore()), FRESH_TUTORIAL);
  });
});

describe('holding enemy fire for a new pilot', () => {
  it('holds from the first frame of the first run until the pilot has moved and fired', () => {
    let progress: TutorialProgress = { ...FRESH_TUTORIAL };
    let session: TutorialSession = freshSession();
    const frame = (overrides: Partial<TutorialFrame> = {}) => {
      const next = advanceFirstRunTutorial(progress, session, field(overrides));
      progress = next.progress;
      session = next.session;
      return holdsEnemyFire(progress, session);
    };
    // On the menu nothing is held: there is no run.
    assert.equal(frame({ mode: 'ready' }), false);
    assert.equal(frame(), true, 'the run has begun and the pilot has done nothing');
    // Moving alone is not enough, and neither is firing alone.
    assert.equal(frame({ moveInput: true, shipX: 180 }), true);
    assert.equal(frame({ moveInput: true, shipX: 200 }), true, 'moved, not fired');
    assert.equal(progress.moved, true);
    assert.equal(frame({ shotsFired: 1, shotsBefore: 0 }), false, 'moved and fired: the guns are free');
    assert.equal(progress.fired, true);
    assert.equal(frame(), false);
  });

  it('holds for a pilot who fires first and only then moves', () => {
    let progress: TutorialProgress = { ...FRESH_TUTORIAL };
    let session: TutorialSession = freshSession();
    const frame = (overrides: Partial<TutorialFrame> = {}) => {
      const next = advanceFirstRunTutorial(progress, session, field(overrides));
      progress = next.progress;
      session = next.session;
      return holdsEnemyFire(progress, session);
    };
    assert.equal(frame(), true);
    assert.equal(frame({ shotsFired: 3, shotsBefore: 2 }), true, 'fired, not moved');
    assert.equal(frame({ moveInput: true, shipX: 180 }), true);
    assert.equal(frame({ moveInput: true, shipX: 150 }), false);
  });

  it('keeps holding through a pause or a story line, where nothing fires anyway', () => {
    let progress: TutorialProgress = { ...FRESH_TUTORIAL };
    let session: TutorialSession = freshSession();
    for (const overrides of [{}, { frozen: true }, { skip: true }, {}] as Partial<TutorialFrame>[]) {
      const next = advanceFirstRunTutorial(progress, session, field(overrides));
      progress = next.progress;
      session = next.session;
      assert.equal(holdsEnemyFire(progress, session), true);
    }
  });

  it('never holds on a later run, even for a pilot who died before learning both', () => {
    let progress: TutorialProgress = { ...FRESH_TUTORIAL };
    let session: TutorialSession = freshSession();
    const frame = (overrides: Partial<TutorialFrame> = {}) => {
      const next = advanceFirstRunTutorial(progress, session, field(overrides));
      progress = next.progress;
      session = next.session;
      return holdsEnemyFire(progress, session);
    };
    assert.equal(frame(), true);
    assert.equal(frame({ moveInput: true, shipX: 180 }), true);
    assert.equal(frame({ moveInput: true, shipX: 210 }), true);
    // Rammed before ever firing. The run is over, and the next one starts.
    assert.equal(frame({ mode: 'over' }), false);
    assert.equal(progress.fired, false);
    assert.equal(frame(), false, 'the second run has ordinary enemy fire');
    assert.equal(frame({ shipX: 90 }), false);
  });

  it('never holds for a returning pilot, and holds again after Replay tutorial', () => {
    const veteran = migrateTutorial({ ...FRESH_TUTORIAL }, true);
    const first = advanceFirstRunTutorial(veteran, freshSession(), field());
    assert.equal(holdsEnemyFire(first.progress, first.session), false);
    const replay = advanceFirstRunTutorial(replayTutorial(), freshSession(), field());
    assert.equal(holdsEnemyFire(replay.progress, replay.session), true);
  });

  it('ends by itself after half a minute of play, whatever the pilot does', () => {
    let progress: TutorialProgress = { ...FRESH_TUTORIAL };
    let session: TutorialSession = freshSession();
    const frame = (overrides: Partial<TutorialFrame> = {}) => {
      const next = advanceFirstRunTutorial(progress, session, field(overrides));
      progress = next.progress;
      session = next.session;
      return holdsEnemyFire(progress, session);
    };
    // Holding fire and steering in taps too short to count as a move: "moved" never becomes true.
    let held = 0;
    let x = 180;
    for (let i = 0; i < 2000 && frame({ moveInput: i % 2 === 0, shipX: (x += i % 2 === 0 ? 6 : 0), shotsFired: i + 1, shotsBefore: i }); i += 1) held += 0.05;
    assert.equal(progress.moved, false);
    assert.equal(progress.fired, true);
    assert.ok(Math.abs(held - CEASEFIRE_SECONDS) < 0.11, `held for ${held} seconds`);
    assert.equal(frame(), false, 'and it stays off');
  });

  it('does not count a pause or a story line toward that half minute', () => {
    let progress: TutorialProgress = { ...FRESH_TUTORIAL };
    let session: TutorialSession = freshSession();
    const frame = (overrides: Partial<TutorialFrame> = {}) => {
      const next = advanceFirstRunTutorial(progress, session, field(overrides));
      progress = next.progress;
      session = next.session;
      return holdsEnemyFire(progress, session);
    };
    for (let i = 0; i < 200; i += 1) frame();
    const played = session.elapsed;
    assert.ok(Math.abs(played - 10) < 0.11, `played ${played}`);
    for (let i = 0; i < 2000; i += 1) frame({ frozen: true });
    for (let i = 0; i < 2000; i += 1) frame({ skip: true });
    assert.equal(session.elapsed, played);
    assert.equal(frame(), true);
  });

  it('is off for a finished tutorial and outside a run', () => {
    const done: TutorialProgress = { moved: true, fired: true, ammo: true, power: true, runSeen: true };
    assert.equal(holdsEnemyFire(done, { ...freshSession(), inRun: true }), false);
    assert.equal(holdsEnemyFire({ ...FRESH_TUTORIAL }, freshSession()), false);
  });
});
