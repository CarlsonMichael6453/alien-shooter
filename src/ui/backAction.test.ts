import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backAction, pausesOnLeave, type BackContext } from './backAction';

const base: BackContext = { ui: 'none', campaignScreen: null, mode: 'ready', returnTo: 'none', feedbackBack: 'settings' };

describe('Android back button', () => {
  it('leaves the app only from the main menu', () => {
    assert.deepEqual(backAction(base), { kind: 'exit' });
    assert.deepEqual(backAction({ ...base, mode: undefined }), { kind: 'exit' });
  });

  it('pauses a live fight instead of closing the game', () => {
    assert.deepEqual(backAction({ ...base, mode: 'playing' }), { kind: 'pause' });
  });

  it('resumes from the pause menu and steps back through panels the way their own buttons do', () => {
    assert.deepEqual(backAction({ ...base, mode: 'playing', ui: 'pause' }), { kind: 'ui', to: 'none' });
    assert.deepEqual(backAction({ ...base, mode: 'playing', ui: 'settings', returnTo: 'pause' }), { kind: 'ui', to: 'pause' });
    assert.deepEqual(backAction({ ...base, ui: 'ships' }), { kind: 'ui', to: 'none' });
    assert.deepEqual(backAction({ ...base, ui: 'scores', returnTo: 'pause' }), { kind: 'ui', to: 'pause' });
    assert.deepEqual(backAction({ ...base, ui: 'editor' }), { kind: 'ui', to: 'settings' });
    assert.deepEqual(backAction({ ...base, ui: 'buttons', returnTo: 'pause' }), { kind: 'ui', to: 'settings' });
    assert.deepEqual(backAction({ ...base, ui: 'feedback', feedbackBack: 'none' }), { kind: 'ui', to: 'none' });
    assert.deepEqual(backAction({ ...base, ui: 'feedback', feedbackBack: 'settings', returnTo: 'pause' }), { kind: 'ui', to: 'settings' });
  });

  it('backs out of the story screens and the sector list, and ends the credits', () => {
    for (const screen of ['intro', 'transmission', 'prologue', 'select'] as const) {
      assert.deepEqual(backAction({ ...base, campaignScreen: screen }), { kind: 'closeStory' }, screen);
    }
    assert.deepEqual(backAction({ ...base, mode: 'over', campaignScreen: 'credits' }), { kind: 'endCredits' });
  });

  it('goes from the game-over screen to the main menu', () => {
    assert.deepEqual(backAction({ ...base, mode: 'over' }), { kind: 'menu' });
  });
});

describe('leaving the app', () => {
  it('opens the pause menu only in the middle of a fight with nothing else on screen', () => {
    assert.equal(pausesOnLeave({ ui: 'none', campaignScreen: null, mode: 'playing' }), true);
    // Not on the start card, the game-over card or the main menu.
    assert.equal(pausesOnLeave({ ui: 'none', campaignScreen: null, mode: 'ready' }), false);
    assert.equal(pausesOnLeave({ ui: 'none', campaignScreen: null, mode: 'over' }), false);
    assert.equal(pausesOnLeave({ ui: 'none', campaignScreen: null, mode: undefined }), false);
    // Not over a panel that is already holding the fight, nor over the story screens.
    for (const ui of ['pause', 'settings', 'editor', 'buttons', 'feedback', 'scores', 'ships', 'privacy', 'daily'] as const) {
      assert.equal(pausesOnLeave({ ui, campaignScreen: null, mode: 'playing' }), false, ui);
    }
    for (const campaignScreen of ['intro', 'transmission', 'prologue', 'select', 'credits'] as const) {
      assert.equal(pausesOnLeave({ ui: 'none', campaignScreen, mode: 'playing' }), false, campaignScreen);
    }
  });

  it('pauses in exactly the cases where the back button would', () => {
    const modes = ['ready', 'playing', 'over', undefined] as const;
    const uis = ['none', 'pause', 'settings', 'daily'] as const;
    const screens = [null, 'select', 'credits'] as const;
    for (const mode of modes) for (const ui of uis) for (const campaignScreen of screens) {
      const back = backAction({ ui, campaignScreen, mode, returnTo: 'none', feedbackBack: 'none' });
      assert.equal(pausesOnLeave({ ui, campaignScreen, mode }), back.kind === 'pause', `${mode} ${ui} ${campaignScreen}`);
    }
  });
});
