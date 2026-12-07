import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { audio } from '../audio/engine';
import { CREDIT_FADE_IN, CREDIT_FADE_OUT, CREDIT_FAST, creditsPlan, visibleCredits, worldWindow, type CreditItem, type CreditKind } from '../game/credits';
import { SHIP_SPRITES } from '../render/shipSprites';
import { useSkipKeys } from './skip';

/** The six worlds, in the order the pilot visited them, painted in the game's own backdrops. */
const WORLDS = [
  require('../../assets/backdrops/ember.webp'),
  require('../../assets/backdrops/rose.webp'),
  require('../../assets/backdrops/tide.webp'),
  require('../../assets/backdrops/drift.webp'),
  require('../../assets/backdrops/rime.webp'),
  require('../../assets/backdrops/umbra.webp'),
] as number[];

/** The ship takes off at this second and is gone this many seconds before the end. */
const FLIGHT_START = 18;
const FLIGHT_TAIL = 4;
const SHIP_W = 134;
const SHIP_H = 192;
/** Opening lines rise into place and drift up as they leave, so two never sit on top of each other. */
const LINE_RISE = 22;
const LINE_LEAVE = 38;

function markUi(node: unknown): void {
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-alien-ui', '1');
  element?.setAttribute?.('data-credits', '1');
}

function stars(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    left: `${(index * 37 + (index % 5) * 11) % 100}%` as `${number}%`,
    top: `${(index * 53) % 100}%` as `${number}%`,
    size: index % 9 === 0 ? 3 : index % 3 === 0 ? 2 : 1,
    opacity: 0.25 + (index % 6) * 0.1,
  }));
}

const STAR_FIELD = stars(70);

function StarLayer() {
  return (
    <>
      {STAR_FIELD.map((star, index) => (
        <View
          key={index}
          style={{
            position: 'absolute',
            left: star.left,
            top: star.top,
            width: star.size,
            height: star.size,
            borderRadius: star.size,
            backgroundColor: `rgba(214, 236, 255, ${star.opacity})`,
          }}
        />
      ))}
    </>
  );
}

const KIND_STYLE: Record<CreditKind, keyof typeof styles> = {
  opening: 'opening',
  title: 'title',
  studio: 'studio',
  header: 'header',
  name: 'name',
  thanks: 'thanks',
  logo: 'logo',
  legal: 'legal',
};

function fade(item: CreditItem, clock: Animated.Value) {
  if (item.hide === Infinity) {
    return clock.interpolate({ inputRange: [item.show, item.show + CREDIT_FADE_IN], outputRange: [0, 1], extrapolate: 'clamp' });
  }
  return clock.interpolate({
    inputRange: [item.show, item.show + CREDIT_FADE_IN, item.hide, item.hide + CREDIT_FADE_OUT],
    outputRange: [0, 1, 1, 0],
    extrapolate: 'clamp',
  });
}

export function CreditsScreen({ shipId, onDone }: { shipId: string; onDone: () => void }) {
  const plan = useMemo(() => creditsPlan(), []);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [finished, setFinished] = useState(false);
  const [visible, setVisible] = useState<string[]>([]);
  const clock = useRef(new Animated.Value(0)).current;
  const time = useRef(0);
  const speed = useRef(1);
  const shown = useRef('');

  useEffect(() => {
    try {
      audio.unlock();
    } catch {
      // Music must not block the roll.
    }
    let frame = 0;
    let last = 0;
    let done = false;
    const loop = (now: number) => {
      if (last > 0) time.current = Math.min(plan.end + 5, time.current + Math.min(0.1, (now - last) / 1000) * speed.current);
      last = now;
      clock.setValue(time.current);
      // React only re-renders when a line starts or stops showing, not every frame.
      const ids = visibleCredits(plan.items, time.current);
      const key = ids.join('|');
      if (key !== shown.current) {
        shown.current = key;
        setVisible(ids);
      }
      if (!done && time.current >= plan.end) {
        done = true;
        setFinished(true);
      }
      audio.tickMusic('classic', false, 'credits');
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      audio.rest();
    };
  }, [clock, plan]);

  const faster = () => {
    speed.current = CREDIT_FAST;
    // A tap or key press is a user gesture: the right moment to wake sound a phone kept asleep.
    try {
      audio.unlock();
    } catch {
      // Ignore.
    }
  };
  useSkipKeys(faster, !finished);

  const { width, height } = size;
  const scene = useMemo(() => {
    if (width <= 0 || height <= 0) return null;
    const worlds = WORLDS.map((_, index) => {
      const w = worldWindow(index, plan.end, WORLDS.length);
      const opacity =
        index === 0
          ? clock.interpolate({ inputRange: [w.gone, w.gone + 0.01], outputRange: [1, 0], extrapolate: 'clamp' })
          : w.gone === Infinity
            ? clock.interpolate({ inputRange: [w.start, w.full], outputRange: [0, 1], extrapolate: 'clamp' })
            : clock.interpolate({ inputRange: [w.start, w.full, w.gone, w.gone + 0.01], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' });
      // Each world drifts on its own clock from the moment it appears, so nothing jumps at a change.
      const until = w.gone === Infinity ? plan.end : w.gone;
      const pan = clock.interpolate({ inputRange: [w.start, until], outputRange: [0, 1], extrapolate: 'clamp' });
      return {
        opacity,
        scale: pan.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1.16] }),
        lift: pan.interpolate({ inputRange: [0, 1], outputRange: [0, -height * 0.045] }),
      };
    });
    const starDrift = Animated.modulo(Animated.multiply(clock, 6), height);
    const flightEnd = plan.end - FLIGHT_TAIL;
    const flightAt = (f: number) => FLIGHT_START + f * (flightEnd - FLIGHT_START);
    const samples = Array.from({ length: 41 }, (_, i) => i / 40);
    const ship = {
      x: clock.interpolate({
        inputRange: samples.map(flightAt),
        outputRange: samples.map((f) => width / 2 + Math.sin(f * 7) * 22 * (1 - f * 0.6) - SHIP_W / 2),
        extrapolate: 'clamp',
      }),
      y: clock.interpolate({
        inputRange: [flightAt(0), flightAt(1)],
        outputRange: [height + 70 - SHIP_H / 2, height + 70 - (height + 260) - SHIP_H / 2],
        extrapolate: 'clamp',
      }),
      scale: clock.interpolate({ inputRange: [flightAt(0), flightAt(1)], outputRange: [1.15, 0.45], extrapolate: 'clamp' }),
      opacity: clock.interpolate({
        inputRange: [flightAt(0), flightAt(0.125), flightAt(0.9), flightAt(1)],
        outputRange: [0, 1, 1, 0],
        extrapolate: 'clamp',
      }),
    };
    const text = new Map(
      plan.items.map((item) => {
        const opacity = fade(item, clock);
        const shift =
          item.kind === 'opening'
            ? clock.interpolate({
                inputRange:
                  item.hide === Infinity
                    ? [item.show, item.show + CREDIT_FADE_IN]
                    : [item.show, item.show + CREDIT_FADE_IN, item.hide, item.hide + CREDIT_FADE_OUT],
                outputRange: item.hide === Infinity ? [LINE_RISE, 0] : [LINE_RISE, 0, 0, -LINE_LEAVE],
                extrapolate: 'clamp',
              })
            : null;
        return [item.id, { opacity, shift }] as const;
      }),
    );
    return { worlds, starDrift, ship, text };
  }, [clock, plan, width, height]);

  const sprite = SHIP_SPRITES[`ship-${shipId}`] ?? SHIP_SPRITES['ship-classic'];
  const onLayout = (event: LayoutChangeEvent) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    if (Math.abs(w - width) > 0.5 || Math.abs(h - height) > 0.5) setSize({ width: w, height: h });
  };

  const showing = new Set(visible);
  const item = (credit: CreditItem) => {
    if (!scene || !showing.has(credit.id)) return null;
    const motion = scene.text.get(credit.id);
    if (!motion) return null;
    const style = styles[KIND_STYLE[credit.kind]];
    return (
      <Animated.Text
        key={credit.id}
        style={[style, { opacity: motion.opacity }, motion.shift ? { transform: [{ translateY: motion.shift }] } : null]}
      >
        {credit.text}
      </Animated.Text>
    );
  };
  const group = (kinds: CreditKind[]) => plan.items.filter((credit) => kinds.includes(credit.kind)).map(item);

  return (
    <View ref={markUi} onLayout={onLayout} style={styles.root}>
      {scene ? (
        <View pointerEvents="none" style={styles.fill}>
          {WORLDS.map((source, index) => (
            <Animated.Image
              key={index}
              source={source}
              resizeMode="cover"
              style={[
                styles.fill,
                {
                  opacity: scene.worlds[index].opacity,
                  transform: [{ scale: scene.worlds[index].scale }, { translateY: scene.worlds[index].lift }],
                },
              ]}
            />
          ))}
          <View style={[styles.fill, styles.veil]} />
          <Animated.View style={[styles.fill, { transform: [{ translateY: scene.starDrift }] }]}>
            <View style={styles.fill}>
              <StarLayer />
            </View>
            <View style={[styles.fill, { top: -height, bottom: height }]}>
              <StarLayer />
            </View>
          </Animated.View>
          <Animated.View
            style={[
              styles.ship,
              { opacity: scene.ship.opacity, transform: [{ translateX: scene.ship.x }, { translateY: scene.ship.y }, { scale: scene.ship.scale }] },
            ]}
          >
            <Animated.Image source={sprite} style={styles.shipImage} resizeMode="contain" />
          </Animated.View>
        </View>
      ) : null}
      <View pointerEvents="none" style={styles.fill}>
        {/* Each opening line sits in the same place; the others stack under their first line. */}
        {plan.items
          .filter((credit) => credit.kind === 'opening')
          .map((credit) => (
            <View key={credit.id} style={styles.block}>
              {item(credit)}
            </View>
          ))}
        <View style={styles.block}>{group(['title', 'studio'])}</View>
        <View style={styles.block}>{group(['header', 'name'])}</View>
        <View style={styles.block}>{group(['thanks'])}</View>
        <View style={styles.block}>{group(['logo', 'legal'])}</View>
      </View>
      {finished ? (
        <View style={styles.menuWrap}>
          <Pressable accessibilityRole="button" accessibilityLabel="Main Menu" onPress={onDone} style={styles.menu}>
            <Text style={styles.menuText}>Main Menu</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Speed up credits" onPress={faster} style={styles.fill} />
      )}
    </View>
  );
}

const CYAN = '#7EF0FF';
const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: '#05070C', zIndex: 60, overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFill },
  veil: { backgroundColor: 'rgba(3, 5, 14, 0.5)' },
  ship: { position: 'absolute', left: 0, top: 0, width: SHIP_W, height: SHIP_H },
  shipImage: { width: SHIP_W, height: SHIP_H },
  block: { position: 'absolute', left: 24, right: 24, top: '36%', alignItems: 'center' },
  opening: { color: '#F4FBFF', fontSize: 22, fontWeight: '700', lineHeight: 32, letterSpacing: 0.4, textAlign: 'center', textShadowColor: 'rgba(126, 240, 255, 0.55)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 14 },
  title: { color: '#F4FBFF', fontSize: 46, fontWeight: '800', letterSpacing: 9, textShadowColor: 'rgba(126, 240, 255, 0.75)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 22 },
  studio: { color: CYAN, fontSize: 14, fontWeight: '700', letterSpacing: 3, marginTop: 18, textAlign: 'center', textShadowColor: 'rgba(126, 240, 255, 0.5)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8 },
  header: { color: CYAN, fontSize: 13, fontWeight: '700', letterSpacing: 4, marginBottom: 16, textAlign: 'center' },
  name: { color: '#F4FBFF', fontSize: 24, fontWeight: '800', marginTop: 8, textAlign: 'center', textShadowColor: 'rgba(126, 240, 255, 0.45)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 12 },
  thanks: { color: '#F4FBFF', fontSize: 20, fontWeight: '800', lineHeight: 30, letterSpacing: 0.5, marginTop: 10, textAlign: 'center', textShadowColor: 'rgba(126, 240, 255, 0.6)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 16 },
  logo: { color: '#F4FBFF', fontSize: 40, fontWeight: '800', letterSpacing: 7, textShadowColor: 'rgba(126, 240, 255, 0.75)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 20 },
  legal: { color: 'rgba(214, 236, 255, 0.72)', fontSize: 11, letterSpacing: 1, marginTop: 20, textAlign: 'center' },
  menuWrap: { position: 'absolute', left: 0, right: 0, bottom: 72, alignItems: 'center' },
  menu: { paddingVertical: 14, paddingHorizontal: 44, borderRadius: 14, backgroundColor: CYAN },
  menuText: { color: '#04131A', fontSize: 17, fontWeight: '800', letterSpacing: 1 },
});
