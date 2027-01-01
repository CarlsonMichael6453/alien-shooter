import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SHATTER, STORY, STORY_SECTORS, INTRO_TEXT, PROLOGUE_LINES, TRANSMISSION_LINE, finaleRowName } from '../game/story';
import { TypedBlock, useTypedLine } from './typedLine';
import { skipAction, useSkipKeys } from './skip';
import { veraPortrait } from './veraPortrait';
import type { TextSpeed } from './messageSettings';
import { prefersReducedMotion } from '../game/motion';

function Starfield({ reduced = false }: { reduced?: boolean } = {}) {
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced || prefersReducedMotion()) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration: 4000, useNativeDriver: true }),
      Animated.timing(drift, { toValue: 0, duration: 4000, useNativeDriver: true }),
    ]));
    loop.start(); return () => { loop.stop(); drift.setValue(0); };
  }, [drift, reduced]);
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
    <Animated.View pointerEvents="none" style={[styles.stars, {
      opacity: drift.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }),
      transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) }],
    }]}>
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
    </Animated.View>
  );
}

function markUi(node: unknown): void {
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-alien-ui', '1');
}

export function IntroScreen({ onDone, onSkip, speed, reduced }: {
  onDone: () => void; onSkip: () => void; speed: TextSpeed; reduced: boolean;
}) {
  const line = useTypedLine(INTRO_TEXT, true, speed);
  const skip = () => {
    if (skipAction(true, line.done) === 'finish') {
      line.finish();
      return;
    }
    onDone();
  };
  useSkipKeys(skip);
  return (
    <View ref={markUi} collapsable={false} style={styles.intro}>
      <Starfield reduced={reduced} />
      <ScrollView style={styles.menuScroller} contentContainerStyle={styles.introContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.signalKicker}>AZHUREL · FLIGHT ARCHIVE</Text>
        <View style={styles.storyRule} />
        <TypedBlock text={INTRO_TEXT} count={line.count} textStyle={styles.introLine} />
        <Pressable accessibilityRole="button" accessibilityLabel={line.done ? 'Continue to transmission' : 'Reveal full text'} accessibilityHint={line.done ? 'Continue to transmission' : 'Reveal the full text'} onPress={skip} style={styles.primaryAction}>
          <Text style={styles.primaryCopy}>{line.done ? 'Continue to transmission' : 'Reveal full text'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Skip opening story" onPress={onSkip} style={styles.secondaryAction}>
          <Text style={styles.secondaryCopy}>Skip story · Launch ship</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

export function TransmissionScreen({ onDone, reduced }: { onDone: () => void; reduced: boolean }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const fade = Animated.sequence([
      Animated.delay(reduced ? 1250 : 900),
      Animated.timing(opacity, { toValue: reduced ? 1 : 0, duration: reduced ? 1 : 700, useNativeDriver: true }),
    ]);
    fade.start(({ finished }) => {
      if (finished) done.current();
    });
    return () => fade.stop();
  }, [opacity, reduced]);
  return (
    <View ref={markUi} pointerEvents="auto" style={styles.intro}>
      <Starfield reduced={reduced} />
      <Animated.View pointerEvents="none" style={[styles.signalBox, { opacity }]}>
        <View style={styles.signalSegments}>{Array.from({ length: 7 }, (_, i) => <View key={i} style={[styles.segment, {opacity: 0.35 + i * 0.09}]} />)}</View>
        <Text style={styles.signalKicker}>INCOMING SIGNAL</Text>
        <Text style={styles.transmission}>{TRANSMISSION_LINE}</Text>
      </Animated.View>
    </View>
  );
}

export function PrologueScreen({ onDone, speed, reduced }: { onDone: () => void; speed: TextSpeed; reduced: boolean }) {
  const [index, setIndex] = useState(0);
  const beat = PROLOGUE_LINES[index];
  const typing = beat.name === 'Vera';
  const line = useTypedLine(beat.text, typing, speed);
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
    <View ref={markUi} collapsable={false} style={styles.intro}>
      <Starfield reduced={reduced} />
      <ScrollView style={styles.menuScroller} contentContainerStyle={styles.introContent} showsVerticalScrollIndicator={false}>
      <View style={styles.panel}>
        <View style={styles.signalHeader}>
          <Text style={styles.signalKicker}>SECURE COMMS</Text>
          <Text style={styles.signalIndex}>{String(index + 1).padStart(2, '0')} / {String(PROLOGUE_LINES.length).padStart(2, '0')}</Text>
        </View>
        {beat.mood ? (
          <View style={styles.holoPanel}>
            <Image source={veraPortrait(beat.mood)} style={styles.prologueVera} resizeMode="contain" accessibilityIgnoresInvertColors />
            <View pointerEvents="none" style={styles.holoScan}><View style={styles.holoLine} /><View style={styles.holoLine} /><View style={styles.holoLine} /></View>
          </View>
        ) : (
          <View style={styles.portrait}><Text style={styles.portraitText}>{beat.name.slice(0, 1)}</Text></View>
        )}
        <Text style={[styles.name, beat.name === 'Vera' ? styles.veraLine : null, beat.name === 'Narration' ? styles.narration : null]}>{beat.name}</Text>
        {typing ? <TypedBlock text={beat.text} count={line.count} textStyle={bodyStyle} /> : <Text style={bodyStyle}>{beat.text}</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel={!line.done ? 'Reveal full message' : index < PROLOGUE_LINES.length - 1 ? 'Continue' : 'To the ship'} accessibilityHint={line.done ? 'Continue the story' : 'Reveal the full message'} onPress={skip} style={styles.primaryAction}>
          <Text style={styles.primaryCopy}>{!line.done ? 'Reveal full message' : index < PROLOGUE_LINES.length - 1 ? 'Continue' : 'To the ship'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Skip opening story" onPress={onDone} style={styles.secondaryAction}>
          <Text style={styles.secondaryCopy}>Skip story · Launch ship</Text>
        </Pressable>
      </View>
      </ScrollView>
    </View>
  );
}

export function SectorSelect({
  unlockedThrough,
  breakout,
  belt,
  finale,
  veraRevealed,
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
  veraRevealed: boolean;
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
      {/* Unlocking the last stage is not the same as seeing its narrative revelation. */}
      <Pressable accessibilityRole="button" accessibilityLabel={veraRevealed ? STORY.vera : all || finale ? 'Unknown destination' : 'Locked'} disabled={!all && !finale} onPress={onFinale} style={styles.row}>
        <Text style={[styles.rowText, all || finale ? null : styles.locked]}>{finaleRowName(veraRevealed)}</Text>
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
  signalKicker: { color: '#8FE7EA', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  signalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  signalIndex: { color: '#A4B8C8', fontSize: 11, fontFamily: 'monospace' },
  storyRule: { height: 2, width: 58, backgroundColor: '#59D7D5', marginTop: 10, marginBottom: 18 },
  signalBox: { borderWidth: 1, borderColor: '#31606E', borderRadius: 18, padding: 24, backgroundColor: 'rgba(10,29,44,0.92)', alignItems: 'center', gap: 14 },
  signalSegments: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  segment: { width: 13, height: 3, borderRadius: 2, backgroundColor: '#6CE5DD' },
  holoPanel: { backgroundColor: 'rgba(23,65,80,0.36)', borderRadius: 10, borderWidth: 1, borderColor: 'rgba(114,234,229,0.4)', overflow: 'hidden', alignItems: 'center', marginBottom: 8 },
  holoScan: { ...StyleSheet.absoluteFill, justifyContent: 'space-evenly' },
  holoLine: { height: 1, backgroundColor: 'rgba(153,250,255,0.12)' },
  primaryAction: { minHeight: 44, marginTop: 16, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#8FE7EA', paddingHorizontal: 12 },
  primaryCopy: { color: '#08212D', fontSize: 15, fontWeight: '800' },
  secondaryAction: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  secondaryCopy: { color: '#9CBCC9', fontSize: 13 },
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
    backgroundColor: 'rgba(8,20,34,0.90)',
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
    width: 180,
    height: 200,
    alignSelf: 'center',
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
