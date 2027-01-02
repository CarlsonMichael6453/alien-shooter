import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hintItems, menuBody, tutorialLine, upgradePrompts } from './hints';
import { clearNotice, getInputState, inputFamily, postNotice, resetInputState, setInputMode, touchControlsVisible } from './inputMode';

describe('prompt strip', () => {
  it('shows fire, power-ups and pause during play', () => {
    const items = hintItems('play', 'xbox', false);
    assert.deepEqual(items.map((item) => item.label), ['Fire', 'Power-ups', 'Pause']);
    assert.deepEqual(items[1].keys, ['X', 'Y', 'B']);
    assert.deepEqual(items[0].keys, ['RT']);
  });

  it('shows move, select and back in menus', () => {
    assert.deepEqual(hintItems('menu', 'xbox', true).map((item) => item.label), ['Move', 'Select', 'Back']);
    assert.deepEqual(hintItems('menu', 'xbox', false).map((item) => item.label), ['Move', 'Select']);
  });

  it('uses the controller family', () => {
    assert.deepEqual(hintItems('play', 'playstation', false)[1].keys, ['□', '△', '○']);
    assert.deepEqual(hintItems('menu', 'switch', true)[2].keys, ['A']);
    assert.deepEqual(hintItems('menu', 'keyboard', true)[1].keys, ['Enter']);
  });
});

describe('copy by input', () => {
  it('keeps the touch copy untouched', () => {
    assert.equal(menuBody(null), 'Drag to move. Hold the fire button. Pick up a power-up, then tap it.');
  });

  it('names the right buttons for a pad and the keyboard', () => {
    assert.match(menuBody('xbox'), /Hold RT to fire/);
    assert.match(menuBody('playstation'), /R2/);
    assert.match(menuBody('keyboard'), /Space/);
  });

  it('teaches move, fire and power-ups by input', () => {
    assert.match(tutorialLine('move', 'xbox').title, /left stick/i);
    assert.match(tutorialLine('fire', 'switch').title, /ZR/);
    assert.match(tutorialLine('power', 'playstation').title, /□.*△.*○/);
    assert.match(tutorialLine('fire', 'keyboard').title, /Space/);
    assert.match(tutorialLine('move', 'keyboard').title, /WASD/);
  });
});

describe('input mode', () => {
  it('starts as touch so a phone is unchanged', () => {
    resetInputState();
    assert.equal(getInputState().mode, 'touch');
    assert.equal(touchControlsVisible(getInputState().mode), true);
  });

  it('hides on-screen controls for keyboard and pad, and shows them for touch and mouse', () => {
    assert.equal(touchControlsVisible('keyboard'), false);
    assert.equal(touchControlsVisible('pad'), false);
    assert.equal(touchControlsVisible('touch'), true);
    assert.equal(touchControlsVisible('mouse'), true);
  });

  it('switches back and forth', () => {
    resetInputState();
    setInputMode('pad', 'playstation');
    assert.equal(inputFamily(getInputState()), 'playstation');
    setInputMode('keyboard');
    assert.equal(inputFamily(getInputState()), 'keyboard');
    setInputMode('touch');
    assert.equal(touchControlsVisible(getInputState().mode), true);
  });

  it('posts and clears a notice by id', () => {
    resetInputState();
    postNotice('Xbox controller connected');
    const first = getInputState().notice;
    assert.equal(first?.text, 'Xbox controller connected');
    postNotice('Controller disconnected');
    clearNotice(first!.id);
    assert.equal(getInputState().notice?.text, 'Controller disconnected');
  });
});

describe('upgrade card prompts', () => {
  it('shows no keys on a touch screen or with a mouse', () => {
    for (const mode of ['touch', 'mouse'] as const) {
      const prompts = upgradePrompts(mode, 'keyboard');
      assert.deepEqual(prompts.keys, []);
      assert.equal(prompts.hint, 'Upgrades last until the run ends.');
    }
  });

  it('names the keys for a keyboard and the face buttons for each controller', () => {
    const keys = upgradePrompts('keyboard', 'keyboard');
    assert.deepEqual(keys.keys, ['1', '2', '3']);
    assert.match(keys.hint, /Press 1, 2 or 3, or use the arrows and Enter\.$/);
    assert.deepEqual(upgradePrompts('pad', 'xbox').keys, ['X', 'Y', 'B']);
    assert.match(upgradePrompts('pad', 'xbox').hint, /Press X, Y or B, or move and press A\.$/);
    assert.deepEqual(upgradePrompts('pad', 'playstation').keys, ['□', '△', '○']);
    assert.match(upgradePrompts('pad', 'switch').hint, /Press Y, X or A, or move and press B\.$/);
  });
});
