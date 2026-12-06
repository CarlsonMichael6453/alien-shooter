import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STICK_DEAD_ZONE } from '../game/controls';
import { AIM_DEAD_ZONE, BTN, MOVE_DEAD_ZONE, familyName, moveFromStick, padFamily, promptsFor, radialDeadZone, readPad, type GamepadLike } from './padMap';

function pad(over: { axes?: number[]; down?: number[]; values?: Record<number, number> } = {}): GamepadLike {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  for (const index of over.down ?? []) buttons[index] = { pressed: true, value: 1 };
  for (const [index, value] of Object.entries(over.values ?? {})) buttons[Number(index)] = { pressed: value > 0.5, value };
  return { id: 'test', index: 0, connected: true, mapping: 'standard', axes: over.axes ?? [0, 0, 0, 0], buttons };
}

describe('stick dead zone', () => {
  it('reads zero inside the dead zone and one at the rim', () => {
    assert.deepEqual(radialDeadZone(0.1, 0.1, 0.2), { x: 0, y: 0 });
    assert.deepEqual(radialDeadZone(0.2, 0, 0.2), { x: 0, y: 0 });
    const rim = radialDeadZone(1, 0, 0.2);
    assert.ok(Math.abs(rim.x - 1) < 1e-9 && rim.y === 0);
  });

  it('rescales the travel past the dead zone so there is no jump at the edge', () => {
    const just = radialDeadZone(0.21, 0, 0.2);
    assert.ok(just.x > 0 && just.x < 0.02);
    const mid = radialDeadZone(0.6, 0, 0.2);
    assert.ok(Math.abs(mid.x - 0.5) < 1e-9);
  });

  it('clamps a stick that reports past 1 (square gates) to length 1', () => {
    const corner = radialDeadZone(1, 1, 0.2);
    assert.ok(Math.abs(Math.hypot(corner.x, corner.y) - 1) < 1e-9);
  });

  it('keeps the direction of a diagonal push', () => {
    const out = radialDeadZone(0.6, -0.6, 0.2);
    assert.ok(out.x > 0 && out.y < 0 && Math.abs(out.x + out.y) < 1e-9);
  });

  it('ignores NaN and infinite axes', () => {
    assert.deepEqual(radialDeadZone(Number.NaN, 0, 0.2), { x: 0, y: 0 });
    assert.deepEqual(radialDeadZone(Number.POSITIVE_INFINITY, 0, 0.2), { x: 0, y: 0 });
  });

  it('is wider than the touch stick, because real sticks drift', () => {
    assert.ok(MOVE_DEAD_ZONE > STICK_DEAD_ZONE);
  });
});

describe('analog ship speed', () => {
  it('is slower for a light push than a full push, with the touch stick curve', () => {
    const half = moveFromStick(0.6, 0);
    const full = moveFromStick(1, 0);
    assert.ok(half.x > 0 && half.x < 0.5);
    assert.ok(Math.abs(full.x - 1) < 1e-9);
    // t = 0.5 past the dead zone, speed = t ** 1.5.
    assert.ok(Math.abs(half.x - 0.5 ** 1.5) < 1e-9);
  });

  it('never exceeds full speed on a diagonal', () => {
    const out = moveFromStick(1, 1);
    assert.ok(Math.hypot(out.x, out.y) <= 1 + 1e-9);
  });
});

describe('reading a pad', () => {
  it('steers with the left stick', () => {
    const reading = readPad(pad({ axes: [1, 0, 0, 0] }));
    assert.ok(Math.abs(reading.moveX - 1) < 1e-9);
    assert.equal(reading.moveY, 0);
  });

  it('steers with the d-pad at full speed and normalizes diagonals', () => {
    assert.deepEqual({ x: readPad(pad({ down: [BTN.left] })).moveX, y: readPad(pad({ down: [BTN.left] })).moveY }, { x: -1, y: 0 });
    const diagonal = readPad(pad({ down: [BTN.up, BTN.right] }));
    assert.ok(Math.abs(Math.hypot(diagonal.moveX, diagonal.moveY) - 1) < 1e-9);
    assert.ok(diagonal.moveX > 0 && diagonal.moveY < 0);
  });

  it('lets the d-pad override the stick', () => {
    const reading = readPad(pad({ axes: [-1, 0, 0, 0], down: [BTN.right] }));
    assert.equal(reading.moveX, 1);
  });

  it('cancels opposite d-pad directions', () => {
    const reading = readPad(pad({ down: [BTN.left, BTN.right] }));
    assert.equal(reading.moveX, 0);
  });

  it('fires on the right trigger, right bumper and the south button', () => {
    assert.equal(readPad(pad({ values: { [BTN.rt]: 1 } })).fireTrigger, true);
    assert.equal(readPad(pad({ values: { [BTN.rt]: 0.4 } })).fireTrigger, true);
    assert.equal(readPad(pad({ values: { [BTN.rt]: 0.2 } })).fireTrigger, false);
    assert.equal(readPad(pad({ down: [BTN.rb] })).fireTrigger, true);
    assert.equal(readPad(pad({ down: [BTN.south] })).south, true);
    assert.equal(readPad(pad({ down: [BTN.lb] })).fireTrigger, false);
  });

  it('maps X, Y and B to power-up slots 1, 2 and 3', () => {
    assert.deepEqual(readPad(pad({ down: [BTN.west] })).slots, [true, false, false]);
    assert.deepEqual(readPad(pad({ down: [BTN.north] })).slots, [false, true, false]);
    assert.deepEqual(readPad(pad({ down: [BTN.east] })).slots, [false, false, true]);
  });

  it('reads Start', () => {
    assert.equal(readPad(pad({ down: [BTN.start] })).start, true);
  });

  it('aims with the right stick outside its dead zone', () => {
    assert.equal(readPad(pad({ axes: [0, 0, 0.2, 0] })).aimActive, false);
    const aim = readPad(pad({ axes: [0, 0, 0.9, -0.1] }));
    assert.equal(aim.aimActive, true);
    assert.ok(aim.aimX > 0);
    assert.ok(AIM_DEAD_ZONE > 0.2);
  });

  it('reports a menu direction from the d-pad or a firmly pushed stick, and not from a light nudge', () => {
    assert.equal(readPad(pad({ down: [BTN.down] })).dir, 'down');
    assert.equal(readPad(pad({ axes: [0, -0.9, 0, 0] })).dir, 'up');
    assert.equal(readPad(pad({ axes: [0.8, 0.3, 0, 0] })).dir, 'right');
    assert.equal(readPad(pad({ axes: [0.5, 0, 0, 0] })).dir, '');
  });

  it('flags activity for any button, and not for a resting or drifting stick', () => {
    assert.equal(readPad(pad()).active, false);
    assert.equal(readPad(pad({ axes: [0.1, -0.1, 0.05, 0] })).active, false);
    assert.equal(readPad(pad({ down: [BTN.lb] })).active, true);
    assert.equal(readPad(pad({ axes: [0.9, 0, 0, 0] })).active, true);
  });

  it('survives a pad with missing buttons and axes', () => {
    const bare: GamepadLike = { id: 'x', index: 0, connected: true, axes: [], buttons: [] };
    const reading = readPad(bare);
    assert.equal(reading.moveX, 0);
    assert.equal(reading.fireTrigger, false);
    assert.deepEqual(reading.slots, [false, false, false]);
  });
});

describe('controller family and prompts', () => {
  it('recognizes Xbox, PlayStation, Switch Pro and Steam pads from the browser id', () => {
    assert.equal(padFamily('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), 'xbox');
    assert.equal(padFamily('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'xbox');
    assert.equal(padFamily('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)'), 'playstation');
    assert.equal(padFamily('DualSense Wireless Controller'), 'playstation');
    assert.equal(padFamily('054c-0ce6-Wireless Controller'), 'playstation');
    assert.equal(padFamily('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'switch');
    assert.equal(padFamily('Nintendo Switch Pro Controller'), 'switch');
    assert.equal(padFamily('Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 11ff)'), 'deck');
    assert.equal(padFamily('Steam Virtual Gamepad'), 'deck');
    assert.equal(padFamily('Logitech F310'), 'generic');
  });

  it('labels buttons the way each pad prints them', () => {
    assert.equal(promptsFor('xbox').confirm, 'A');
    assert.deepEqual(promptsFor('xbox').slots, ['X', 'Y', 'B']);
    assert.equal(promptsFor('xbox').fire, 'RT');
    assert.equal(promptsFor('playstation').confirm, '✕');
    assert.deepEqual(promptsFor('playstation').slots, ['□', '△', '○']);
    assert.equal(promptsFor('playstation').fire, 'R2');
    assert.equal(promptsFor('playstation').pause, 'Options');
  });

  it('labels a Switch pad by where the buttons sit, since its A is on the right', () => {
    const p = promptsFor('switch');
    assert.equal(p.confirm, 'B');
    assert.equal(p.back, 'A');
    assert.deepEqual(p.slots, ['Y', 'X', 'A']);
    assert.equal(p.fire, 'ZR');
  });

  it('gives the Steam Deck Xbox-style labels, and a generic pad the same', () => {
    assert.deepEqual(promptsFor('deck'), promptsFor('xbox'));
    assert.deepEqual(promptsFor('generic'), promptsFor('xbox'));
  });

  it('has keyboard prompts', () => {
    const p = promptsFor('keyboard');
    assert.equal(p.fire, 'Space');
    assert.deepEqual(p.slots, ['1', '2', '3']);
    assert.equal(p.back, 'Esc');
  });

  it('names the controller for the connect notice', () => {
    assert.equal(familyName('playstation'), 'PlayStation controller');
    assert.equal(familyName('generic'), 'Controller');
  });
});
