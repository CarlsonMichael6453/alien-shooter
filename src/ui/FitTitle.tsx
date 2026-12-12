import { useState, type ReactNode } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

/**
 * A card title that never breaks in the middle of a word. On a narrow card (a phone held sideways in
 * the browser shows the game as a slim column) the font shrinks until the longest word fits.
 * `emPerChar` is a rough width of one capital letter in ems for the title font, with its letter spacing.
 * A line break written into the text ("GAME\nOVER") is kept.
 */
export function FitTitle({ children, style, emPerChar = 1.2 }: { children: ReactNode; style?: StyleProp<TextStyle>; emPerChar?: number }) {
  const [width, setWidth] = useState(0);
  const flat = (Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style ?? {}) as TextStyle;
  const base = typeof flat.fontSize === 'number' ? flat.fontSize : 32;
  const text = typeof children === 'string' ? children : '';
  const longest = text.split(/\s+/).reduce((a, w) => Math.max(a, w.length), 1);
  const fit = width > 0 ? Math.floor((width - 2) / (longest * emPerChar)) : base;
  const size = Math.max(14, Math.min(base, fit));
  return (
    <Text
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[style, size < base ? { fontSize: size, lineHeight: Math.round(size * 1.06) } : null]}
    >
      {children}
    </Text>
  );
}
