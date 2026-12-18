import type { ReactNode, Ref } from 'react';
import { ScrollView, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

/**
 * A menu card that never grows taller than its screen. On a short phone (iPhone SE, a 640 px
 * Android, or a phone held sideways in the browser) the content scrolls inside the card, so
 * an optional fixed footer stays visible below the content. Extra props (ref, pointerEvents) go to the card.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function CardScroll({ style, children, footer, ...rest }: Omit<ViewProps, 'ref'> & { ref?: Ref<any>; style?: StyleProp<ViewStyle>; children?: ReactNode; footer?: ReactNode }) {
  return (
    <View {...(rest as ViewProps)} style={[style, { maxHeight: '100%', overflow: 'hidden' }]}>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" bounces={false}>
        {children}
      </ScrollView>
      {footer}
    </View>
  );
}
