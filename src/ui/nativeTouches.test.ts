import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GestureResponderEvent } from 'react-native';
import { Controls } from '../game/controls';
import { createGame } from '../game/logic';
import { nativeTouchProps } from './nativeTouches';
import type { UiMode } from './Hud';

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
