import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backAction, type BackContext } from './backAction';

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
