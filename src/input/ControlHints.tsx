import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import type { Field } from '../ui/hudLayout';
import { font } from '../ui/hudStyles';
import { hintItems, type HintContext } from './hints';
import { clearNotice, inputFamily, touchControlsVisible, useInputState } from './inputMode';

/** How long the play prompts stay up after a run starts or the input device changes. */
const PLAY_HINT_MS = 7000;
const NOTICE_MS = 3200;

function KeyCap({ label }: { label: string }) {
  const wide = label.length > 2;
  return (
    <View style={[styles.cap, wide ? styles.capWide : null]}>
      <Text style={styles.capText}>{label}</Text>
    </View>
  );
}

/**
 * Button prompts along the bottom edge while a keyboard or controller is the active
 * input: select and back in menus, move, fire and power-ups for a few seconds at the
 * start of a run. Hidden on touch, so phones look exactly as before. Also shows short
 * notices such as "Xbox controller connected".
 */
export function ControlHints({ context, canBack, field, showPlayHints = false }: { context: HintContext; canBack: boolean; field: Field; showPlayHints?: boolean }) {
  const input = useInputState();
  const family = inputFamily(input);
  const touch = touchControlsVisible(input.mode);
  const [playVisible, setPlayVisible] = useState(true);

  useEffect(() => {
    if (context !== 'play') return;
    setPlayVisible(true);
    const timer = setTimeout(() => setPlayVisible(false), PLAY_HINT_MS);
    return () => clearTimeout(timer);
  }, [context, family]);

  useEffect(() => {
    const notice = input.notice;
    if (!notice) return;
    const timer = setTimeout(() => clearNotice(notice.id), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [input.notice]);

  if (Platform.OS !== 'web') return null;
  const bottom = Math.max(field.bottom, 14) + 6;
  const showHints = !touch && (context === 'menu' || (showPlayHints && playVisible));
  return (
    <>
      {input.notice ? (
        <View pointerEvents="none" style={[styles.noticeWrap, { top: field.top + 10 }]}>
          <Text style={styles.notice}>{input.notice.text}</Text>
        </View>
      ) : null}
      {showHints ? (
        <View pointerEvents="none" style={[styles.wrap, { bottom }]} accessibilityElementsHidden>
          <View style={styles.bar}>
            {hintItems(context, family, canBack).map((item) => (
              <View key={item.label} style={styles.item}>
                {item.keys.map((key, index) => (
                  <KeyCap key={`${key}-${index}`} label={key} />
                ))}
                <Text style={styles.label}>{item.label}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 60,
  },
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(7, 12, 26, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(126, 240, 255, 0.28)',
    maxWidth: '96%',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cap: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(126, 240, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(126, 240, 255, 0.7)',
  },
  capWide: {
    borderRadius: 7,
  },
  capText: {
    fontFamily: font,
    color: '#E8FBFF',
    fontSize: 11,
    fontWeight: '800',
  },
  label: {
    fontFamily: font,
    color: '#D5E2F2',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 3,
  },
  noticeWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 61,
  },
  notice: {
    fontFamily: font,
    color: '#F4FBFF',
    fontSize: 13,
    fontWeight: '700',
    backgroundColor: 'rgba(7, 12, 26, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(126, 240, 255, 0.4)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    overflow: 'hidden',
  },
});
