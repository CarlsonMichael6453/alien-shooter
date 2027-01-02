import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GestureResponderEvent } from 'react-native';
import { Controls } from '../game/controls';
import { createGame } from '../game/logic';
import { nativeTouchProps } from './nativeTouches';
import type { UiMode } from './Hud';
import { stageFor, stageView } from './stage';

function touch(identifier: number, pageX: number, pageY: number) {
  return { identifier, pageX, pageY, locationX: 2, locationY: 3 };
}

function event(...touches: ReturnType<typeof touch>[]) {
  return { nativeEvent: { touches, changedTouches: touches } } as unknown as GestureResponderEvent;
}

function surface() {
  const state = createGame(390, 664);
  const controls = new Controls();
  const ui: { current: UiMode } = { current: 'none' };
  let pulses = 0;
  const handlers = nativeTouchProps({ current: controls }, { current: state }, ui, () => { pulses++; });
  return { handlers, controls, ui, state, count: () => pulses };
}

describe('native play surface', () => {
  it('never claims an intro, game-over, menu, or upgrade tap as a shot or a restart', () => {
    const { handlers, controls, ui, state, count } = surface();
    const tap = () => handlers.onTouchStart(event(touch(1, 330, 480)));
    tap();
    state.mode = 'over';
    tap();
    state.mode = 'playing';
    ui.current = 'settings';
    tap();
    ui.current = 'none';
    state.run.offer = ['battery'];
    tap();
    assert.equal(count(), 0);
    assert.equal(controls.moveId, null);
    assert.equal(controls.fireId, null);
  });

  it('handles a left-hand remap, held fire plus movement, a third finger and interruption', () => {
    const { handlers, controls, state, count } = surface();
    state.mode = 'playing';
    controls.setActionRects(null, { x: 160, y: 480, w: 80, h: 80 });
    controls.setInventoryRects([{ x: 300, y: 450, w: 46, h: 46 }]);
    const fire = touch(0, 201, 520);
    const move = touch(1, 420, 310);
    const power = touch(2, 315, 466);
    handlers.onTouchStart(event(fire));
    assert.equal(controls.frame().firing, true);
    handlers.onTouchStart(event(move));
    handlers.onTouchStart(event(power));
    assert.equal(count(), 2);
    assert.equal(controls.consumePower(), 0);
    assert.equal(controls.moveId, 1);
    assert.equal(controls.fireId, 0);
    handlers.onTouchMove(event(fire, touch(1, 400, 200)));
    assert.ok(controls.frame().targetY < state.shipY);
    handlers.onTouchEnd(event(power));
    handlers.onTouchCancel(event(move));
    assert.equal(controls.moveId, null);
    assert.equal(controls.frame().firing, true);
    handlers.onResponderTerminate();
    assert.equal(controls.frame().firing, false);
    handlers.onTouchStart(event(fire));
    handlers.onTouchEnd(event(fire));
    assert.equal(controls.frame().firing, false);
  });
});

describe('native play surface on a scaled stage', () => {
  // An upright iPad, 820 by 1180: the 480 by 854 stage is drawn 1180 points tall, centered.
  const stage = stageFor(820, 1180);
  const view = stageView(820, 1180, stage);
  const onScreen = (x: number, y: number) => ({ x: view.left + x * view.scale, y: view.top + y * view.scale });

  function tablet() {
    const state = createGame(stage.width, stage.height);
    state.mode = 'playing';
    const controls = new Controls();
    const ui: { current: UiMode } = { current: 'none' };
    const handlers = nativeTouchProps({ current: controls }, { current: state }, ui, () => {}, { current: view });
    return { handlers, controls, state };
  }

  it('is a stage drawn larger than life, beside bars', () => {
    assert.ok(view.scale > 1.3 && view.left > 70, JSON.stringify(view));
  });

  it('finds the fire button and a power-up slot where the HUD draws them', () => {
    const { handlers, controls } = tablet();
    controls.setActionRects(null, { x: 340, y: 700, w: 96, h: 96 });
    controls.setInventoryRects([{ x: 40, y: 720, w: 46, h: 46 }]);
    const fire = onScreen(388, 748);
    handlers.onTouchStart(event(touch(0, fire.x, fire.y)));
    assert.equal(controls.fireId, 0);
    assert.equal(controls.frame().firing, true);
    const slot = onScreen(63, 743);
    handlers.onTouchStart(event(touch(1, slot.x, slot.y)));
    assert.equal(controls.consumePower(), 0);
  });

  it('misses both if the touch is read in window points, as it was before', () => {
    const state = createGame(stage.width, stage.height);
    state.mode = 'playing';
    const controls = new Controls();
    const handlers = nativeTouchProps({ current: controls }, { current: state }, { current: 'none' as UiMode }, () => {});
    controls.setActionRects(null, { x: 340, y: 700, w: 96, h: 96 });
    const fire = onScreen(388, 748);
    handlers.onTouchStart(event(touch(0, fire.x, fire.y)));
    assert.equal(controls.fireId, null);
  });

  it('moves the ship as far on screen as the finger went, which is fewer game points', () => {
    const { handlers, controls, state } = tablet();
    const start = onScreen(240, 560);
    handlers.onTouchStart(event(touch(3, start.x, start.y)));
    assert.equal(controls.moveId, 3);
    // 100 game points to the right is 100 times the scale in screen points.
    handlers.onTouchMove(event(touch(3, start.x + 100 * view.scale, start.y)));
    const frame = controls.frame();
    const still = new Controls();
    still.pointerDown(3, 240, 560, state.shipX, state.shipY);
    still.pointerMove(3, 340, 560);
    assert.ok(Math.abs(frame.targetX - still.frame().targetX) < 1e-9);
    assert.ok(Math.abs(frame.targetY - still.frame().targetY) < 1e-9);
  });
});
