import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import type { Controls } from '../game/controls';
import { getInputState, postNotice, setInputMode, subscribeInput } from './inputMode';
import { MenuNav, ensureFocusStyle, typingInField } from './padDom';
import { PadInput, type PadContext } from './padInput';
import { familyName, type GamepadLike } from './padMap';
import type { FocusDir } from './menuFocus';

export interface GameInputBridge {
  controls: Controls;
  /** What the pad and keyboard are driving right now: the ship, a menu, or the pause menu. */
  context: () => PadContext;
  /** Open the pause menu. Only called during play. */
  pause: () => void;
  /** Story screens have no DOM Close target. */
  leaveStory: () => void;
  /** The same "screen was pressed" the touch path sends: starts a run, restarts one, shoots once. */
  press: () => void;
}

const NAV_KEYS: Record<string, FocusDir> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

const CONFIRM_KEYS = new Set(['Enter', 'NumpadEnter', 'Space']);
const PAUSE_KEYS = new Set(['Escape', 'KeyP']);
/** Keys that mean "the keyboard is playing". Browser shortcuts and bare modifiers do not. */
const KEYBOARD_KEYS = new Set([...Object.keys(NAV_KEYS), ...CONFIRM_KEYS, ...PAUSE_KEYS, 'Tab', 'KeyJ', 'KeyQ', 'KeyE', 'Digit1', 'Digit2', 'Digit3', 'KeyX', 'KeyY', 'KeyB']);

function readPads(): Array<GamepadLike | null> {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
  try {
    return Array.from(navigator.getGamepads() as ArrayLike<Gamepad | null>);
  } catch {
    return [];
  }
}

/**
 * Gamepad and keyboard input for the browser build (and a desktop shell around it,
 * such as a Steam build). Does nothing on iOS and Android.
 *
 * Every frame it reads the pads, feeds steering and fire to Controls during play, and
 * drives menu focus when a menu is up. Keys are caught in the capture phase so a menu
 * press never also starts a run or fires a shot.
 */
export function useGameInput(bridge: GameInputBridge): void {
  const ref = useRef(bridge);
  ref.current = bridge;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    ensureFocusStyle();
    const pad = new PadInput();
    const nav = new MenuNav();
    let frame = 0;
    let lastCheck = 0;
    let lastContext: PadContext = ref.current.context();

    const syncRootAttr = () => {
      const input = getInputState();
      document.documentElement.setAttribute('data-input-mode', input.mode);
    };
    syncRootAttr();
    const unsubscribe = subscribeInput(() => {
      syncRootAttr();
      const input = getInputState();
      if (input.mode === 'touch' || input.mode === 'mouse') nav.clear();
      else if (ref.current.context() !== 'play') nav.ensure();
    });

    const skipComms = () => {
      // Space or Enter skips a story line. The synthetic key is untrusted, so it does not flip the input mode.
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true }));
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const b = ref.current;
      const context = b.context();
      const commsOpen = context === 'play' && document.querySelector('[data-alien-comms]') != null;
      const { frame: padFrame, events } = pad.poll(readPads(), now, context, { commsOpen });

      if (events.connected) postNotice(`${familyName(events.connected.family)} connected`);
      // The first press from a pad that was not in use only wakes it: it shows the menu highlight
      // but is not also a "select", so touching a controller never starts a run by accident.
      const wasPad = getInputState().mode === 'pad';
      if (events.activity) setInputMode('pad', pad.family());
      if (events.disconnected && pad.connectedCount() === 0 && getInputState().mode === 'pad') {
        setInputMode('touch');
        if (context === 'play') {
          b.pause();
          postNotice('Controller disconnected. Game paused.');
        } else {
          postNotice('Controller disconnected');
        }
      }

      const padding = getInputState().mode === 'pad';
      if (context === 'play') {
        nav.clear();
        b.controls.setPad(padding ? padFrame : null);
        if (padding) {
          for (const slot of events.slots) b.controls.requestPower(slot);
          if (events.firePressed) {
            try {
              b.press();
            } catch {
              // Audio setup must not drop the trigger.
            }
          }
          if (events.pause) b.pause();
          if (events.confirm) skipComms();
        }
      } else {
        b.controls.setPad(null);
        const input = getInputState();
        const showing = input.mode === 'pad' || input.mode === 'keyboard';
        if (context !== lastContext && showing) nav.clear();
        if (showing && (now - lastCheck > 120 || context !== lastContext)) {
          lastCheck = now;
          nav.ensure();
        }
        if (wasPad) {
          for (const dir of events.nav) nav.move(dir);
          if (events.confirm && !nav.activate()) b.press();
          if (events.back && !nav.back()) b.leaveStory();
        }
      }
      lastContext = context;
    };
    frame = requestAnimationFrame(tick);

    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.isTrusted) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (KEYBOARD_KEYS.has(event.code)) setInputMode('keyboard');
      const b = ref.current;
      const context = b.context();
      if (context === 'play') {
        if (PAUSE_KEYS.has(event.code)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (!event.repeat) b.pause();
        }
        return;
      }
      if (typingInField()) {
        if (event.code === 'Escape') {
          event.preventDefault();
          nav.back();
        }
        return;
      }
      const dir: FocusDir | undefined = event.code === 'Tab' ? (event.shiftKey ? 'up' : 'down') : NAV_KEYS[event.code];
      if (dir) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.repeat && event.code === 'Tab') return;
        if (nav.visible()) nav.move(dir);
        else nav.reveal();
        return;
      }
      if (CONFIRM_KEYS.has(event.code)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.repeat) return;
        if (!nav.activate()) b.press();
        return;
      }
      if (event.code === 'Escape' || (context === 'pause' && event.code === 'KeyP')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat && !nav.back()) b.leaveStory();
      }
    };

    const onPointer = (event: PointerEvent) => {
      if (!event.isTrusted) return;
      setInputMode(event.pointerType === 'mouse' ? 'mouse' : 'touch');
    };
    const onTouch = (event: TouchEvent) => {
      if (event.isTrusted) setInputMode('touch');
    };
    const onBlur = () => pad.reset();

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('touchstart', onTouch, true);
    window.addEventListener('blur', onBlur);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
      nav.clear();
      ref.current.controls.setPad(null);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('touchstart', onTouch, true);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
}
