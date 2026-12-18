import { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { markIgnoresPointer } from '../web/bindControls';
import { elementBounds, type Field, type HudElement } from './hudLayout';
import { styles } from './hudStyles';
import type { ControlScheme } from './controlsMode';
import type { TutorialCue } from './tutorial';
import type { InputFamily } from '../input/padMap';
import { tutorialLine } from '../input/hints';

export function TutorialPrompt({
  cue,
  field,
  finePointer,
  inventory,
  count,
  scheme,
  input = null,
  guide,
}: {
  cue: Exclude<TutorialCue, null>;
  field: Field;
  finePointer: boolean;
  inventory: HudElement | null;
  count: number;
  scheme: ControlScheme;
  /** Keyboard or controller family when one is the active input; null for touch and mouse. */
  input?: InputFamily | null;
  guide: { x: number; y: number } | null;
}) {
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [drift]);
  const promptTop = Math.max(field.top + 74, field.height * 0.18);
  if ((cue === 'ammo' || cue === 'pickup') && guide) {
    const title = cue === 'ammo' ? 'Fly into an ammo box' : 'Collect a power-up';
    const detail = cue === 'pickup' ? 'Fly into the glowing badge' : null;
    const upper = guide.y < field.height * 0.42;
    // Leave the middle of the field clear and keep the label off the target.
    const textTop = Math.abs(guide.y - promptTop) < 90 ? field.height * 0.63 : promptTop;
    const arrowTop = upper ? guide.y + 32 : guide.y - 36;
    return (
      <View ref={markIgnoresPointer} pointerEvents="none" style={styles.overlay}>
        <View style={[styles.prompt, { top: textTop }]}>
          <Text style={styles.promptTitle}>{title}</Text>
          {detail ? <Text style={styles.promptDetail}>{detail}</Text> : null}
        </View>
        <Animated.View
          style={[
            styles.arrow,
            {
              left: guide.x - 11,
              top: arrowTop,
              transform: [
                { translateY: drift.interpolate({ inputRange: [0, 1], outputRange: upper ? [4, -6] : [-4, 6] }) },
                { rotate: upper ? '180deg' : '0deg' },
              ],
            },
          ]}
        >
          <Chevron />
        </Animated.View>
      </View>
    );
  }
  if (cue === 'power' && inventory) {
    const bounds = elementBounds(inventory, field, count);
    const pointDown = bounds.y + bounds.h / 2 > field.height * 0.42;
    const arrowTop = pointDown ? Math.max(field.top + 8, bounds.y - 28) : bounds.y + bounds.h + 6;
    return (
      <View ref={markIgnoresPointer} pointerEvents="none" style={styles.overlay}>
        <Text style={[styles.powerText, { top: promptTop }]}>{input ? tutorialLine('power', input).title : 'Tap the icon to use it'}</Text>
        <Animated.View
          style={[
            styles.arrow,
            {
              left: bounds.x + bounds.w / 2 - 9,
              top: arrowTop,
              transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: pointDown ? [3, -7] : [-3, 7] }) }, { rotate: pointDown ? '0deg' : '180deg' }],
            },
          ]}
        >
          <Chevron />
        </Animated.View>
      </View>
    );
  }
  if (input && (cue === 'move' || cue === 'shoot')) {
    const line = tutorialLine(cue === 'shoot' ? 'fire' : 'move', input);
    return (
      <View ref={markIgnoresPointer} pointerEvents="none" style={[styles.prompt, { top: promptTop }]}>
        <Text style={styles.promptTitle}>{line.title}</Text>
        {cue === 'shoot' ? <Text style={styles.promptDetail}>Line up below a target</Text>
          : line.detail ? <Text style={styles.promptDetail}>{line.detail}</Text> : null}
      </View>
    );
  }
  const title =
    cue === 'ammo'
      ? 'Fly into an ammo box'
      : cue === 'pickup'
        ? 'Collect a power-up'
        : scheme === 'joystick'
          ? cue === 'move'
            ? 'Drag the stick to move'
            : 'Hold the fire button'
          : cue === 'move'
            ? 'Drag to move'
            : 'Hold the fire button';
  const detail = cue === 'shoot' ? 'Line up below a target'
    : cue === 'move' ? 'Slide under an enemy to aim'
    : cue === 'pickup' ? 'Fly into the glowing badge' : '';
  return (
    <View ref={markIgnoresPointer} pointerEvents="none" style={[styles.prompt, { top: promptTop }]}>
      <Text style={styles.promptTitle}>{title}</Text>
      {detail ? <Text style={styles.promptDetail}>{detail}</Text> : null}
      {cue === 'move' ? <Animated.View style={{ marginTop: 6, transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-6, 36] }) }] }}>
        <Finger />
      </Animated.View> : null}
    </View>
  );
}

function Finger() {
  return (
    <View style={styles.finger}>
      <View style={styles.nail} />
    </View>
  );
}

function Chevron() {
  return <View style={styles.chevron} />;
}

