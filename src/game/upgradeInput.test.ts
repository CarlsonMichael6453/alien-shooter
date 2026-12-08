import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampFocus,
  padDirHeld,
  padNavOwns,
  padSouthHeld,
  upgradeIndexFromKey,
  upgradeIndexFromPad,
} from './upgradeInput';

describe('upgrade input', () => {
  it('maps 1–3, the numpad and X/Y/B onto the three cards', () => {
    assert.equal(upgradeIndexFromKey('Digit2', 3), 1);
    assert.equal(upgradeIndexFromKey('Numpad3', 3), 2);
    assert.equal(upgradeIndexFromKey('KeyX', 3), 0);
    assert.equal(upgradeIndexFromKey('KeyY', 3), 1);
    assert.equal(upgradeIndexFromKey('KeyB', 3), 2);
    assert.equal(upgradeIndexFromKey('KeyB', 2), null);
    assert.equal(upgradeIndexFromKey('Escape', 3), null);
  });

  it('maps the west, north and east face buttons onto the three cards', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    buttons[3] = { pressed: true, value: 1 };
    assert.equal(upgradeIndexFromPad(buttons, 3), 1);
    buttons[3] = { pressed: false, value: 0 };
    buttons[1] = { pressed: true, value: 1 };
    assert.equal(upgradeIndexFromPad(buttons, 3), 2);
    assert.equal(upgradeIndexFromPad(buttons, 2), null);
  });

  it('reads d-pad and stick travel, and the south button', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    buttons[12] = { pressed: true, value: 1 };
    assert.deepEqual(padDirHeld(buttons, [0, 0], false), { dir: -1, latch: true });
    buttons[12] = { pressed: false, value: 0 };
    assert.deepEqual(padDirHeld(buttons, [0, 0.8], false), { dir: 1, latch: true });
    assert.deepEqual(padDirHeld(buttons, [0, 0.5], true), { dir: 0, latch: true });
    assert.deepEqual(padDirHeld(buttons, [0, 0], true), { dir: 0, latch: false });
    buttons[0] = { pressed: true, value: 1 };
    assert.equal(padSouthHeld(buttons), true);
  });

  it('keeps the highlight on a card that is still there when the cards drop from three to two', () => {
    assert.equal(clampFocus(2, 3), 2);
    assert.equal(clampFocus(2, 2), 1, 'the third card was picked: the highlight moves to the last one left');
    assert.equal(clampFocus(1, 2), 1);
    assert.equal(clampFocus(0, 2), 0);
    assert.equal(clampFocus(2, 1), 0);
    assert.equal(clampFocus(5, 0), 0);
    assert.equal(clampFocus(-1, 3), 0);
    assert.equal(clampFocus(Number.NaN, 3), 0);
  });

  it('steps aside when the shared pad navigator already owns focus', () => {
    assert.equal(padNavOwns({ querySelector: () => ({}) }), true);
    assert.equal(padNavOwns({ querySelector: () => null }), false);
    assert.equal(padNavOwns(null), false);
  });
});
