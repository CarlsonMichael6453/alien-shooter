import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { audio } from '../audio/arcade';

const TYPE_MS = 18;

/** Reveal `text` one letter at a time. A jump to the end does not blip the skipped letters. */
export function useTypedLine(text: string, enabled = true): { count: number; done: boolean; finish: () => void } {
  const [count, setCount] = useState(enabled ? 0 : text.length);
  const [shown, setShown] = useState(text);
  if (shown !== text) {
    setShown(text);
    setCount(enabled ? 0 : text.length);
  }
  useEffect(() => {
    if (!enabled || count >= text.length) return;
    const id = setTimeout(() => {
      setCount((value) => {
        if (value >= text.length) return value;
        const letter = text[value];
        if (letter && letter !== ' ' && letter !== '\n') audio.typeBlip();
        return value + 1;
      });
    }, TYPE_MS);
    return () => clearTimeout(id);
  }, [count, enabled, text]);
  return {
    count: enabled ? count : text.length,
    done: !enabled || count >= text.length,
    finish: () => setCount(text.length),
  };
}

/** Full line stays in place. Typed letters draw on top of the invisible copy. */
export function TypedBlock({ text, count, textStyle }: { text: string; count: number; textStyle: StyleProp<TextStyle> }): ReactNode {
  return (
    <View style={styles.block}>
      <Text accessible={false} style={[textStyle, styles.reserve]}>{text}</Text>
      <Text style={[textStyle, styles.typed]}>{text.slice(0, count)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    alignSelf: 'stretch',
  },
  reserve: {
    opacity: 0,
  },
  typed: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
  },
});
