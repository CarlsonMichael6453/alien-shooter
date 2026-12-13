import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SHATTER, STORY, STORY_SECTORS, INTRO_TEXT, PROLOGUE_LINES, TRANSMISSION_LINE, finaleRowName } from '../game/story';
import { TypedBlock, useTypedLine } from './typedLine';
import { skipAction, useSkipKeys } from './skip';
import { veraPortrait } from './veraPortrait';

function Starfield() {
  const stars = useMemo(
    () =>
      Array.from({ length: 56 }, (_, index) => ({
        left: `${(index * 37) % 100}%`,
        top: `${(index * 17 + (index % 4) * 6) % 100}%`,
        size: index % 7 === 0 ? 2 : 1,
        opacity: 0.28 + (index % 5) * 0.12,
      })),
    [],
  );
  return (
    <View pointerEvents="none" style={styles.stars}>
      {stars.map((star, index) => (
        <View
          key={index}
          style={{
            position: 'absolute',
            left: star.left,
            top: star.top,
            width: star.size,
            height: star.size,
            borderRadius: star.size,
            backgroundColor: `rgba(214, 230, 255, ${star.opacity})`,
          }}
        />
      ))}
    </View>
  );
}

function markUi(node: unknown): void {
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-alien-ui', '1');
}

export function IntroScreen({ onDone }: { onDone: () => void }) {
  const line = useTypedLine(INTRO_TEXT);
  const skip = () => {
    if (skipAction(true, line.done) === 'finish') {
      line.finish();
      return;
    }
    onDone();
  };
  useSkipKeys(skip);
  return (
    <Pressable ref={markUi} accessibilityRole="button" accessibilityLabel="Skip intro" onPress={skip} style={styles.intro}>
      <Starfield />
      <ScrollView style={styles.menuScroller} contentContainerStyle={styles.introContent} showsVerticalScrollIndicator={false}>
        <TypedBlock text={INTRO_TEXT} count={line.count} textStyle={styles.introLine} />
        <Text style={styles.hint}>Tap to skip</Text>
      </ScrollView>
    </Pressable>
  );
}

export function TransmissionScreen({ onDone }: { onDone: () => void }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const fade = Animated.sequence([
      Animated.delay(900),
      Animated.timing(opacity, { toValue: 0, duration: 700, useNativeDriver: true }),
    ]);
    fade.start(({ finished }) => {
      if (finished) done.current();
    });
    return () => fade.stop();
  }, [opacity]);
  return (
    <View ref={markUi} pointerEvents="auto" style={styles.intro}>
      <Starfield />
      <Animated.View pointerEvents="none" style={{ opacity }}>
        <Text style={styles.transmission}>{TRANSMISSION_LINE}</Text>
      </Animated.View>
    </View>
  );
}

export function PrologueScreen({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const beat = PROLOGUE_LINES[index];
  const typing = beat.name === 'Vera';
  const line = useTypedLine(beat.text, typing);
  const bodyStyle = [styles.body, beat.name === 'Vera' ? styles.veraLine : null, beat.name === 'Narration' ? styles.narration : null];
  const skip = () => {
    if (skipAction(typing, line.done) === 'finish') {
      line.finish();
      return;
    }
    if (index < PROLOGUE_LINES.length - 1) setIndex(index + 1);
    else onDone();
  };
  useSkipKeys(skip);
  return (
    <Pressable
      ref={markUi}
      accessibilityRole="button"
      accessibilityLabel="Continue"
      onPress={skip}
      style={styles.intro}
    >
      <Starfield />
      <View style={styles.panel}>
        {beat.mood ? (
          <Image source={veraPortrait(beat.mood)} style={styles.prologueVera} resizeMode="contain" accessibilityIgnoresInvertColors />
        ) : (
          <View style={styles.portrait}><Text style={styles.portraitText}>{beat.name.slice(0, 1)}</Text></View>
        )}
        <Text style={[styles.name, beat.name === 'Vera' ? styles.veraLine : null, beat.name === 'Narration' ? styles.narration : null]}>{beat.name}</Text>
        {typing ? <TypedBlock text={beat.text} count={line.count} textStyle={bodyStyle} /> : <Text style={bodyStyle}>{beat.text}</Text>}
        <Text style={styles.hint}>{index < PROLOGUE_LINES.length - 1 ? 'Tap to skip' : 'To the ship'}</Text>
      </View>
    </Pressable>
  );
}

export function SectorSelect({
  unlockedThrough,
  breakout,
  belt,
  finale,
  all,
  checkpoint,
  onContinue,
  onNewCampaign,
  onBreakout,
  onSector,
  onBelt,
  onFinale,
  onClose,
}: {
  unlockedThrough: number;
  breakout: boolean;
  belt: boolean;
  finale: boolean;
  all: boolean;
  checkpoint: string | null;
  onContinue: () => void;
  onNewCampaign: () => void;
  onBreakout: () => void;
  onSector: (index: number) => void;
  onBelt: () => void;
  onFinale: () => void;
  onClose: () => void;
}) {
  const [confirmNew, setConfirmNew] = useState(false);
  return (
    <View ref={markUi} collapsable={false} pointerEvents="auto" style={[styles.intro, styles.sectorScreen]}>
      <Starfield />
      <ScrollView style={styles.menuScroller} contentContainerStyle={styles.menuContent} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{STORY.routes}</Text>
      {checkpoint ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Continue" onPress={onContinue} style={[styles.row, styles.destination]}>
          <Text style={styles.continueText}>Continue</Text>
          <Text style={styles.checkpointHint}>{checkpoint}</Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New Campaign"
        onPress={() => {
          if (checkpoint) setConfirmNew(true);
          else onNewCampaign();
        }}
        style={[styles.row, !checkpoint && styles.destination]}
      >
        <Text style={checkpoint ? styles.rowText : styles.continueText}>New Campaign</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onBreakout} style={styles.row}><Text style={styles.rowText}>Breakout</Text></Pressable>
      {STORY_SECTORS.map((sector, index) => {
        const open = all || (breakout && index <= unlockedThrough);
        const row = (
          <Pressable key={sector.name} accessibilityRole="button" disabled={!open} onPress={() => onSector(index)} style={styles.row}>
            <Text style={[styles.rowText, open ? null : styles.locked]}>{open ? sector.name : `${sector.name} locked`}</Text>
          </Pressable>
        );
        if (index !== 2) return row;
        const beltOpen = all || belt || unlockedThrough > 2;
        return (
          <View key={sector.name}>
            {row}
            <Pressable accessibilityRole="button" disabled={!beltOpen} onPress={onBelt} style={styles.row}>
              <Text style={[styles.rowText, beltOpen ? null : styles.locked]}>{beltOpen ? SHATTER.name : `${SHATTER.name} locked`}</Text>
            </Pressable>
          </View>
        );
      })}
      {/* The last stage keeps its name to itself until it is open: see finaleRowName. */}
      <Pressable accessibilityRole="button" accessibilityLabel={all || finale ? STORY.vera : 'Locked'} disabled={!all && !finale} onPress={onFinale} style={styles.row}>
        <Text style={[styles.rowText, all || finale ? null : styles.locked]}>{finaleRowName(all || finale)}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.row}><Text style={styles.hint}>Back</Text></Pressable>
      </ScrollView>
      {confirmNew ? (
        <View ref={markUi} style={styles.confirm}>
          <Text style={styles.title}>New Campaign</Text>
          <Text style={styles.body}>Start a new campaign? The saved checkpoint will be replaced.</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start over"
            onPress={() => {
              setConfirmNew(false);
              onNewCampaign();
            }}
            style={styles.row}
          >
            <Text style={styles.continueText}>Start over</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => setConfirmNew(false)} style={styles.row}>
            <Text style={styles.hint}>Back</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stars: {
    ...StyleSheet.absoluteFill,
  },
  intro: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#05070C',
    padding: 28,
    justifyContent: 'center',
    zIndex: 40,
  },
  sectorScreen: {
    padding: 0,
    justifyContent: 'flex-start',
  },
  menuScroller: {
    flex: 1,
    width: '100%',
  },
  menuContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 28,
  },
  introContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  introLine: {
    color: '#FFFFFF',
    fontSize: 17,
    lineHeight: 25,
  },
  transmission: {
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 30,
    textAlign: 'center',
  },
  hint: {
    color: '#6F8A96',
    fontFamily: 'monospace',
    fontSize: 12,
    marginTop: 18,
  },
  panel: {
    borderWidth: 1,
    borderColor: 'rgba(143, 231, 234, 0.4)',
    padding: 16,
    borderRadius: 12,
  },
  portrait: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#14343A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  prologueVera: {
    width: 200,
    height: 280,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  portraitText: {
    color: '#8FE7EA',
    fontWeight: '800',
  },
  name: {
    color: '#8FE7EA',
    fontFamily: 'monospace',
    fontSize: 12,
    letterSpacing: 1,
  },
  body: {
    color: '#E7F7F8',
    fontSize: 16,
    lineHeight: 22,
    marginTop: 8,
  },
  narration: {
    color: '#F4FBFF',
  },
  veraLine: {
    color: '#31C2D3',
    textShadowColor: 'rgba(49, 194, 211, 0.45)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  title: {
    color: '#8FE7EA',
    fontFamily: 'monospace',
    fontSize: 18,
    marginBottom: 12,
  },
  row: {
    minHeight: 44,
    justifyContent: 'center',
    marginVertical: 3,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(9, 23, 36, 0.85)',
    borderWidth: 1,
    borderColor: '#203948',
    borderRadius: 10,
  },
  destination: {
    backgroundColor: '#103240',
    borderColor: '#8FE7EA',
    borderLeftWidth: 5,
  },
  rowText: {
    color: '#E7F7F8',
    fontSize: 16,
  },
  continueText: {
    color: '#8FE7EA',
    fontSize: 16,
  },
  checkpointHint: {
    color: '#B1CDD4',
    fontFamily: 'monospace',
    fontSize: 12,
    marginTop: 2,
  },
  confirm: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#05070C',
    padding: 28,
    justifyContent: 'center',
    zIndex: 2,
  },
  locked: {
    color: '#879EAE',
  },
});
