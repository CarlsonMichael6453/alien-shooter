import type { GestureResponderEvent } from 'react-native';
import type { Controls } from '../game/controls';
import type { GameState } from '../game/types';
import type { UiMode } from './Hud';

/**
 * The native play surface is a sibling behind the HUD. Its action rectangles use
 * page coordinates, including any horizontal margin around the centered field.
 */
export function nativeTouchProps(
  controlsRef: { current: Controls },
  stateRef: { current: GameState | null },
  uiRef: { current: UiMode },
  onPress: () => void,
) {
  const playing = () => {
    const state = stateRef.current;
    return uiRef.current === 'none' && state?.mode === 'playing' && !state.run.offer;
  };
  const each = (
    event: GestureResponderEvent,
    which: 'changed' | 'active',
    fn: (id: number, x: number, y: number) => void,
  ) => {
    const native = event.nativeEvent;
    const list = which === 'changed' ? native.changedTouches : native.touches;
    if (list && list.length > 0) {
      for (const touch of list) fn(touch.identifier, touch.pageX, touch.pageY);
      return;
    }
    fn(native.identifier, native.pageX, native.pageY);
  };
  return {
    onTouchStart: (event: GestureResponderEvent) => {
      if (!playing()) return;
      const state = stateRef.current;
      if (!state) return;
      let play = false;
      each(event, 'changed', (id, x, y) => {
        if (controlsRef.current.pointerDown(id, x, y, state.shipX, state.shipY) === 'play') play = true;
      });
      if (play) onPress();
    },
    onTouchMove: (event: GestureResponderEvent) => {
      if (!playing()) return;
      const native = event.nativeEvent;
      const which = native.touches && native.touches.length > 0 ? 'active' : 'changed';
      each(event, which, (id, x, y) => controlsRef.current.pointerMove(id, x, y));
    },
    onTouchEnd: (event: GestureResponderEvent) => {
      each(event, 'changed', (id) => controlsRef.current.pointerUp(id));
    },
    onTouchCancel: (event: GestureResponderEvent) => {
      each(event, 'changed', (id) => controlsRef.current.pointerUp(id));
    },
    onStartShouldSetResponder: playing,
    onMoveShouldSetResponder: playing,
    onResponderTerminate: () => controlsRef.current.clearTransient(),
  };
}
