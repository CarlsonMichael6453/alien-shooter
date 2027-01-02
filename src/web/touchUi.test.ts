import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Controls } from '../game/controls';
import { stageFor, stageView } from '../ui/stage';
import { classifyTouch, fieldPointFrom, liveTrackIds, pointerKey, resolveTouchSurface } from './touchUi';

describe('touch controls over buttons', () => {
  it('keeps a settings tap from steering and from cancelling the button click', () => {
    assert.deepEqual(classifyTouch(true, 'chrome'), { play: false, cancel: false, dropPlayPointer: false });
    assert.deepEqual(classifyTouch(true, 'play'), { play: false, cancel: false, dropPlayPointer: true });
  });

  it('still cancels ordinary play touches so the page cannot scroll', () => {
    assert.deepEqual(classifyTouch(false, 'play'), { play: true, cancel: true, dropPlayPointer: false });
  });

  it('lets a power-up slot consume the touch without firing a click', () => {
    assert.deepEqual(classifyTouch(false, 'power'), { play: false, cancel: true, dropPlayPointer: false });
  });

  it('keeps an ability slot when iOS reports the icon as a menu control', () => {
    assert.deepEqual(classifyTouch(true, 'play', false, true), { play: false, cancel: true, dropPlayPointer: false });
    assert.deepEqual(classifyTouch(true, 'power'), { play: false, cancel: true, dropPlayPointer: false });
    assert.equal(classifyTouch(true, 'play').dropPlayPointer, true);
  });

  it('keeps a finger that landed on the fire button graphic', () => {
    assert.deepEqual(classifyTouch(true, 'play', true), { play: true, cancel: true, dropPlayPointer: false });
    assert.deepEqual(classifyTouch(true, 'power', true, true), { play: true, cancel: true, dropPlayPointer: false });
    assert.equal(classifyTouch(true, 'play').dropPlayPointer, true);
  });
});

describe('fire button with the laser stick present', () => {
  const fire = { x: 302, y: 536, w: 80, h: 80 };
  const laser = { x: 290, y: 378, w: 92, h: 92 };

  function route(
    controls: Controls,
    id: number,
    x: number,
    y: number,
    target: 'fire' | 'laser' | 'other',
    shipX = 180,
    shipY = 500,
  ): void {
    const surface = resolveTouchSurface({
      target,
      onFireButton: controls.onFireButton(x, y),
      laserArmed: controls.laserArmed(),
      onLaserStick: controls.onLaserStick(x, y),
    });
    if (surface === 'fire') {
      controls.claimFire(id, x, y, shipX, shipY);
      return;
    }
    if (surface === 'laser') {
      controls.claimLaser(id, x, y);
      if (controls.laserId === id) return;
    }
    controls.pointerDown(id, x, y, shipX, shipY);
  }

  it('fires when Safari assigns the fire-button touch to the stick, including while dragging and on a repeat press', () => {
    const controls = new Controls();
    controls.setScheme('drag');
    controls.setActionRects(null, fire);
    controls.setLaserRect(laser);
    route(controls, 1, 40, 420, 'other');
    controls.pointerMove(1, 90, 400);
    const shotX = fire.x + 24;
    const shotY = fire.y + 36;
    assert.equal(
      resolveTouchSurface({
        target: 'laser',
        onFireButton: controls.onFireButton(shotX, shotY),
        laserArmed: true,
        onLaserStick: controls.onLaserStick(shotX, shotY),
      }),
      'fire',
    );
    route(controls, 2, shotX, shotY, 'laser');
    controls.claimLaser(2, shotX, shotY);
    const frame = controls.frame();
    assert.equal(frame.firing, true);
    assert.equal(frame.moveActive, true);
    assert.equal(controls.fireId, 2);
    assert.equal(controls.laserId, null);
    assert.equal(controls.moveId, 1);

    controls.pointerUp(2);
    assert.equal(controls.frame().firing, false);
    route(controls, 3, shotX, shotY, 'laser');
    assert.equal(controls.frame().firing, true);
    assert.equal(controls.fireId, 3);
    assert.equal(controls.moveId, 1);
    assert.equal(controls.laserId, null);
  });

  it('does not let the stick take a touch while the laser is off', () => {
    const controls = new Controls();
    controls.setScheme('drag');
    controls.setActionRects(null, fire);
    controls.setLaserRect(null);
    assert.equal(controls.laserArmed(), false);
    assert.equal(
      resolveTouchSurface({ target: 'laser', onFireButton: false, laserArmed: false, onLaserStick: false }),
      'other',
    );
    route(controls, 4, laser.x + 20, laser.y + 20, 'laser');
    assert.equal(controls.laserId, null);
    assert.equal(controls.moveId, 4);
    route(controls, 5, fire.x + 12, fire.y + 12, 'laser');
    assert.equal(controls.fireId, 5);
    assert.equal(controls.frame().firing, true);
    assert.equal(controls.laserId, null);
  });

  it('still aims from the stick while the laser is armed and the finger misses the fire button', () => {
    const controls = new Controls();
    controls.setScheme('drag');
    controls.setActionRects(null, fire);
    controls.setLaserRect(laser);
    route(controls, 6, laser.x + 70, laser.y + 30, 'laser');
    const frame = controls.frame();
    assert.equal(controls.laserId, 6);
    assert.equal(frame.firing, false);
    assert.equal(frame.laserAimActive, true);
    assert.equal(
      resolveTouchSurface({ target: 'laser', onFireButton: false, laserArmed: true, onLaserStick: true }),
      'laser',
    );
    assert.equal(resolveTouchSurface({ target: 'fire', onFireButton: false, laserArmed: true, onLaserStick: false }), 'fire');
  });
});

describe('steering through a power-up tap', () => {
  it('namespaces pointer ids so they never collide with touch identifiers', () => {
    assert.notEqual(pointerKey(2), 2);
    assert.deepEqual(liveTrackIds([0, 1], [2, 3]), [0, 1, pointerKey(2), pointerKey(3)]);
  });

  it('keeps pointer-claimed steering alive when touch events report different ids', () => {
    const controls = new Controls();
    controls.setScheme('drag');
    controls.setActionRects(null, { x: 302, y: 536, w: 80, h: 80 });
    // Chrome numbers this finger pointerId 2 but Touch.identifier 0.
    controls.pointerDown(pointerKey(2), 120, 450, 180, 500);
    assert.equal(controls.moveId, pointerKey(2));
    // A second finger lands on the fire button, then a third taps a power-up slot and lifts.
    controls.claimFire(1, 340, 570, 180, 500);
    controls.claimPower(pointerKey(4), 1);
    controls.syncTouches(liveTrackIds([0, 1, 2], [2, 3, 4]));
    controls.syncTouches(liveTrackIds([0, 1], [2, 3]));
    controls.pointerUp(pointerKey(4));
    const frame = controls.frame();
    assert.equal(controls.moveId, pointerKey(2));
    assert.equal(controls.fireId, 1);
    assert.equal(frame.moveActive, true);
    assert.equal(frame.firing, true);
  });

  it('does not release the trigger when another finger lifts and its pointer id equals the trigger touch id', () => {
    const controls = new Controls();
    controls.setScheme('drag');
    controls.claimFire(5, 340, 570, 180, 500);
    // The slot finger's pointerup arrives as pointerKey(5); the touch-keyed trigger (5) is untouched.
    controls.pointerUp(pointerKey(5));
    assert.equal(controls.fireId, 5);
    assert.equal(controls.frame().firing, true);
  });
});

describe('a touch on a scaled field', () => {
  it('is unchanged on a phone, where the field is the window', () => {
    assert.deepEqual(fieldPointFrom({ left: 0, top: 0, width: 390, height: 844 }, 390, 844, 201, 520), { x: 201, y: 520 });
  });

  it('loses the side margin of a centered field', () => {
    assert.deepEqual(fieldPointFrom({ left: 437.5, top: 0, width: 405, height: 720 }, 405, 720, 447.5, 20), { x: 10, y: 20 });
  });

  it('maps a tablet touch back to game points: the drawn field is larger and sits beside bars', () => {
    // An upright iPad, 820 by 1180: the 480 by 854 stage is drawn 1180 points tall, centered.
    const stage = stageFor(820, 1180);
    const view = stageView(820, 1180, stage);
    const rect = { left: view.left, top: view.top, width: stage.width * stage.scale, height: stage.height * stage.scale };
    const near = (point: { x: number; y: number }, x: number, y: number) => Math.abs(point.x - x) < 1e-9 && Math.abs(point.y - y) < 1e-9;
    assert.ok(near(fieldPointFrom(rect, stage.width, stage.height, rect.left, 0), 0, 0));
    assert.ok(near(fieldPointFrom(rect, stage.width, stage.height, 410, 590), 240, 427));
    assert.ok(near(fieldPointFrom(rect, stage.width, stage.height, rect.left + rect.width, 1180), 480, 854));
  });

  it('lands a finger on the fire button the HUD drew, whatever the scale', () => {
    const stage = stageFor(820, 1180);
    const view = stageView(820, 1180, stage);
    const rect = { left: view.left, top: view.top, width: stage.width * stage.scale, height: stage.height * stage.scale };
    const controls = new Controls();
    controls.setActionRects(null, { x: 340, y: 700, w: 96, h: 96 });
    // The middle of the button as it appears on the tablet's screen.
    const drawn = { x: view.left + 388 * view.scale, y: view.top + 748 * view.scale };
    const point = fieldPointFrom(rect, stage.width, stage.height, drawn.x, drawn.y);
    assert.equal(controls.onFireButton(point.x, point.y), true);
    // The same screen point read as raw window coordinates, the way it was before, misses the button.
    assert.equal(controls.onFireButton(drawn.x, drawn.y), false);
  });

  it('does not take the browser rounding a width for a scale', () => {
    // A 1366 by 625 laptop window: the field is 351.5625 points wide, unscaled, and reads as 352.
    const point = fieldPointFrom({ left: 507.21875, top: 0, width: 351.5625, height: 625 }, 352, 625, 507.21875 + 300, 400);
    assert.deepEqual(point, { x: 300, y: 400 });
  });

  it('survives a field that has no size yet', () => {
    assert.deepEqual(fieldPointFrom({ left: 0, top: 0, width: 0, height: 0 }, 0, 0, 12, 34), { x: 12, y: 34 });
  });
});
