import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { audio } from '../audio/engine';
import { CREDIT_FAST, creditOpacity, creditsPlan, type CreditItem } from '../game/credits';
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

/** Seconds a world takes to cross the screen, and how long it melts into the next. */
const CROSSFADE = 3;

function markUi(node: unknown): void {
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-alien-ui', '1');
  element?.setAttribute?.('data-credits', '1');
}

/** Scene state for time `t`: which two worlds show, how far through, and the ship's flight. Pure. */
export function creditsScene(t: number, end: number, worlds = WORLDS.length) {
  const span = end / worlds;
  const index = Math.min(worlds - 1, Math.max(0, Math.floor(t / span)));
  const local = t - index * span;
  const toNext = index < worlds - 1 ? Math.min(1, Math.max(0, (local - (span - CROSSFADE)) / CROSSFADE)) : 0;
  // The ship leaves from low on the screen, climbs through the climax and is a spark at the top.
  const flight = Math.min(1, Math.max(0, (t - 18) / (end - 18 - 4)));
  return { index, next: Math.min(worlds - 1, index + 1), toNext, pan: Math.min(1, local / span), flight };
}

function stars(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    left: `${(index * 37 + (index % 5) * 11) % 100}%` as `${number}%`,
    top: `${(index * 53) % 100}%` as `${number}%`,
    size: index % 9 === 0 ? 3 : index % 3 === 0 ? 2 : 1,
    opacity: 0.25 + (index % 6) * 0.1,
  }));
}

export function CreditsScreen({ shipId, onDone }: { shipId: string; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const plan = useMemo(() => creditsPlan(), []);
  const [t, setT] = useState(0);
  const speed = useRef(1);
  const clock = useRef(0);
  const finished = t >= plan.end;
  const field = useMemo(() => stars(70), []);

  useEffect(() => {
    try {
      audio.unlock();
    } catch {
      // Music must not block the roll.
    }
    let frame = 0;
    let last = 0;
    const loop = (now: number) => {
      if (last > 0) clock.current = Math.min(plan.end + 5, clock.current + Math.min(0.1, (now - last) / 1000) * speed.current);
      last = now;
      setT(clock.current);
      audio.tickMusic('classic', false, 'credits');
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      audio.rest();
    };
  }, [plan.end]);

  const faster = () => {
    speed.current = CREDIT_FAST;
  };
  useSkipKeys(faster, !finished);

  const scene = creditsScene(Math.min(t, plan.end), plan.end);
  const sprite = SHIP_SPRITES[`ship-${shipId}`] ?? SHIP_SPRITES['ship-classic'];
  const shipY = height + 70 - scene.flight * (height + 260);
  const shipScale = 1.15 - scene.flight * 0.7;
  const shipX = width / 2 + Math.sin(scene.flight * 7) * 22 * (1 - scene.flight * 0.6);
  const driftY = (t * 6) % height;
  const layer = (index: number, opacity: number) => (
    <Image
      key={`${index}-${opacity > 0.99 ? 'a' : 'b'}`}
      source={WORLDS[index]}
      resizeMode="cover"
      style={[
        StyleSheet.absoluteFill,
        { opacity, transform: [{ scale: 1.06 + scene.pan * 0.1 }, { translateY: -scene.pan * height * 0.045 }] },
      ]}
    />
  );
  const show = (item: CreditItem) => {
    const opacity = creditOpacity(item, t);
    if (opacity <= 0.002) return null;
    const style =
      item.kind === 'opening' ? styles.opening : item.kind === 'title' ? styles.title : item.kind === 'studio' ? styles.studio : item.kind === 'header' ? styles.header : item.kind === 'name' ? styles.name : item.kind === 'thanks' ? styles.thanks : item.kind === 'logo' ? styles.logo : styles.legal;
    return (
      <Text key={item.id} style={[style, { opacity }]}>
        {item.text}
      </Text>
    );
  };
  const group = (kinds: string[]) => plan.items.filter((item) => kinds.includes(item.kind)).map(show);
  const veil = 0.4 + Math.min(0.2, scene.pan * 0.2);

  const body = (
    <>
      <View pointerEvents="none" style={styles.fill}>
        {layer(scene.index, 1 - scene.toNext)}
        {scene.toNext > 0 ? layer(scene.next, scene.toNext) : null}
        <View style={[styles.fill, { backgroundColor: `rgba(3, 5, 14, ${veil})` }]} />
        {[0, -height].map((offset) => (
          <View key={offset} style={[styles.fill, { transform: [{ translateY: driftY + offset }] }]}>
            {field.map((star, index) => (
              <View key={index} style={{ position: 'absolute', left: star.left, top: star.top, width: star.size, height: star.size, borderRadius: star.size, backgroundColor: `rgba(214, 236, 255, ${star.opacity})` }} />
            ))}
          </View>
        ))}
        {scene.flight > 0 && scene.flight < 1 ? (
          <View style={{ position: 'absolute', left: shipX - 67, top: shipY - 96, width: 134, height: 192, opacity: Math.min(1, scene.flight * 8) * (1 - Math.max(0, scene.flight - 0.9) * 10), transform: [{ scale: shipScale }] }}>
            <Image source={sprite} style={{ width: 134, height: 192 }} resizeMode="contain" />
          </View>
        ) : null}
      </View>
      <View pointerEvents="none" style={styles.textLayer}>
        <View style={styles.block}>{group(['opening'])}</View>
        <View style={styles.block}>{group(['title', 'studio'])}</View>
        <View style={styles.block}>{group(['header', 'name'])}</View>
        <View style={styles.block}>{group(['thanks'])}</View>
        <View style={styles.block}>{group(['logo', 'legal'])}</View>
      </View>
    </>
  );

  if (!finished) {
    return (
      <Pressable ref={markUi} accessibilityRole="button" accessibilityLabel="Speed up credits" onPress={faster} style={styles.root}>
        {body}
      </Pressable>
    );
  }
  return (
    <View ref={markUi} style={styles.root}>
      {body}
      <View style={styles.menuWrap}>
        <Pressable accessibilityRole="button" accessibilityLabel="Main Menu" onPress={onDone} style={styles.menu}>
          <Text style={styles.menuText}>Main Menu</Text>
        </Pressable>
      </View>
    </View>
  );
}

const CYAN = '#7EF0FF';
const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: '#05070C', zIndex: 60, overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFill },
  textLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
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
