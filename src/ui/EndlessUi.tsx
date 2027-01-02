import { useEffect, useId, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { upgradeDef, type UpgradeId } from '../game/runUpgrades';
import { clampFocus, padDirHeld, padNavOwns, padSouthHeld, upgradeIndexFromKey, upgradeIndexFromPad } from '../game/upgradeInput';
import { formatMultiplier } from '../game/streak';
import { upgradePrompts } from '../input/hints';
import { inputFamily, useInputState } from '../input/inputMode';
import { dateLabel, resetsInLabel } from '../game/daily';
import { dailyRun, dailySummary } from '../game/dailyCalendar';
import type { BoardEntry } from '../leaderboard/leaderboard';
import type { RunHud } from './Hud';
import { FitTitle } from './FitTitle';
import { Flame, MedalIcon, TierBadge } from './StreakArt';
import { MEDALS, TIERS, dateLabelWeek, nextTier, tierFor, type StreakView, type TrailChoice } from '../leaderboard/dailyStreak';

const font = Platform.select({ ios: 'Avenir Next', android: 'sans-serif-condensed', default: 'system-ui' });

function markUi(node: unknown): void {
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-alien-ui', '1');
}

function fmt(value: number): string {
  return Math.max(0, Math.floor(value)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Upgrade badge, drawn in code in the same glossy style as the power-up badges. */
export function UpgradeGlyph({ id, size }: { id: UpgradeId; size: number }) {
  const gid = `up${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [hi, mid, edge, rim, mark] = upgradeDef(id).colors;
  const c = size / 2;
  const r = size / 2 - 1.2;
  const u = r / 10;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Defs>
        <RadialGradient id={`${gid}-f`} cx="50%" cy="30%" rx="64%" ry="64%">
          <Stop offset="0" stopColor={hi} />
          <Stop offset="0.46" stopColor={mid} />
          <Stop offset="1" stopColor={edge} />
        </RadialGradient>
        <ClipPath id={`${gid}-c`}>
          <Circle cx={c} cy={c} r={r} />
        </ClipPath>
      </Defs>
      <Circle cx={c} cy={c} r={r} fill={`url(#${gid}-f)`} />
      <G clipPath={`url(#${gid}-c)`}>
        <Mark id={id} c={c} u={u} color={mark} light={hi} />
        <Ellipse cx={c} cy={c - r * 0.58} rx={r * 0.84} ry={r * 0.36} fill="#FFFFFF" opacity={0.26} />
      </G>
      <Circle cx={c} cy={c} r={r - 0.5} stroke={rim} strokeWidth={Math.max(1.2, size * 0.03)} fill="none" />
    </Svg>
  );
}

function Mark({ id, c, u, color, light }: { id: UpgradeId; c: number; u: number; color: string; light: string }) {
  const w = u * 1.3;
  const bolt = (x: number, y: number, angle: number) => {
    const dx = Math.cos(angle) * u * 4.2;
    const dy = Math.sin(angle) * u * 4.2;
    return <Line key={`${x}-${angle}`} x1={x} y1={y} x2={x + dx} y2={y + dy} stroke={color} strokeWidth={w * 1.4} strokeLinecap="round" />;
  };
  switch (id) {
    case 'wide':
      return <G>{[-0.5, 0, 0.5].map((t) => bolt(c, c + u * 4, -Math.PI / 2 + t))}</G>;
    case 'slot':
      return (
        <G>
          {[-1, 0, 1].map((i) => <Circle key={i} cx={c + i * u * 3.6} cy={c + u * 1.2} r={u * 1.5} fill={i === 1 ? light : color} stroke={color} strokeWidth={w * 0.6} />)}
          <Line x1={c + u * 3.6} y1={c - u * 3.6} x2={c + u * 3.6} y2={c - u * 1.2} stroke={color} strokeWidth={w} strokeLinecap="round" />
          <Line x1={c + u * 2.4} y1={c - u * 2.4} x2={c + u * 4.8} y2={c - u * 2.4} stroke={color} strokeWidth={w} strokeLinecap="round" />
        </G>
      );
    case 'magnet':
      return <Path d={`M ${c - u * 4} ${c - u * 3} L ${c - u * 4} ${c + u} A ${u * 4} ${u * 4} 0 0 0 ${c + u * 4} ${c + u} L ${c + u * 4} ${c - u * 3}`} stroke={color} strokeWidth={w * 2} fill="none" strokeLinecap="butt" />;
    case 'magazine':
      return (
        <G>
          {[-1, 0, 1].map((i) => <Rect key={i} x={c + i * u * 2.8 - u} y={c - u * 3.5} width={u * 2} height={u * 7} rx={u} fill={color} />)}
        </G>
      );
    case 'overclock':
      return <Polygon points={`${c + u},${c - u * 5} ${c - u * 3},${c + u * 0.6} ${c - u * 0.2},${c + u * 0.6} ${c - u},${c + u * 5} ${c + u * 3},${c - u * 0.8} ${c + u * 0.2},${c - u * 0.8}`} fill={color} />;
    case 'pierce':
      return (
        <G>
          <Circle cx={c} cy={c} r={u * 2.6} fill="none" stroke={color} strokeWidth={w} />
          <Line x1={c} y1={c + u * 5.5} x2={c} y2={c - u * 5.5} stroke={color} strokeWidth={w * 1.3} strokeLinecap="round" />
          <Polygon points={`${c},${c - u * 6} ${c - u * 1.6},${c - u * 3.6} ${c + u * 1.6},${c - u * 3.6}`} fill={color} />
        </G>
      );
    case 'extend':
      return (
        <G>
          <Circle cx={c} cy={c} r={u * 4.4} fill="none" stroke={color} strokeWidth={w} />
          <Line x1={c} y1={c} x2={c} y2={c - u * 3} stroke={color} strokeWidth={w} strokeLinecap="round" />
          <Line x1={c} y1={c} x2={c + u * 2.2} y2={c + u * 1.2} stroke={color} strokeWidth={w} strokeLinecap="round" />
        </G>
      );
    case 'lucky':
      return <Polygon points={Array.from({ length: 8 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 4; const rr = i % 2 ? u * 1.8 : u * 4.8; return `${c + Math.cos(a) * rr},${c + Math.sin(a) * rr}`; }).join(' ')} fill={color} />;
    case 'battery':
      return <Polygon points={Array.from({ length: 6 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 3; return `${c + Math.cos(a) * u * 4.6},${c + Math.sin(a) * u * 4.6}`; }).join(' ')} fill="none" stroke={color} strokeWidth={w * 1.2} />;
    case 'repair':
      return (
        <G>
          <Rect x={c - u * 1.3} y={c - u * 4.4} width={u * 2.6} height={u * 8.8} rx={u * 0.6} fill={color} />
          <Rect x={c - u * 4.4} y={c - u * 1.3} width={u * 8.8} height={u * 2.6} rx={u * 0.6} fill={color} />
        </G>
      );
    default:
      return <Polygon points={`${c},${c - u * 4.6} ${c + u * 4.2},${c} ${c},${c + u * 4.6} ${c - u * 4.2},${c}`} fill={color} />;
  }
}

/** The streak HUD element: multiplier, kills, and a thin bar toward the next step. */
export function StreakBody({ run, scale }: { run: RunHud; scale: number }) {
  const hot = run.multiplier > 1;
  return (
    <View>
      <View style={styles.streakRow}>
        <Text style={[styles.streakMult, { fontSize: 22 * scale }, hot ? styles.streakHot : null]}>{formatMultiplier(run.multiplier)}</Text>
        <Text style={[styles.streakCount, { fontSize: 10 * scale }]}>STREAK {run.streak}</Text>
      </View>
      <View style={[styles.streakTrack, { width: 84 * scale }]}>
        <View style={[styles.streakFill, { width: `${Math.round(run.progress * 100)}%` }]} />
      </View>
    </View>
  );
}

/** Loop twist or daily opener, shown over live play for a few seconds. */
export function RunBanner({ run }: { run: RunHud }) {
  return (
    <View pointerEvents="none" style={styles.banner}>
      <Text style={styles.kicker}>{run.bannerKicker}</Text>
      <Text style={styles.bannerTitle}>{run.bannerTitle.toUpperCase()}</Text>
      <Text style={styles.bannerText}>{run.bannerText}</Text>
    </View>
  );
}

/** Pick one of three upgrades. The fight waits until a card is tapped, 1–3 / X Y B, or d-pad + A. */
export function UpgradePick({ run, onChoose }: { run: RunHud; onChoose: (index: number) => void }) {
  const offer = run.offer ?? [];
  const input = useInputState();
  const rootRef = useRef<View | null>(null);
  const [focus, setFocus] = useState(0);
  const focusRef = useRef(0);
  focusRef.current = focus;
  const chooseRef = useRef(onChoose);
  chooseRef.current = onChoose;
  const count = offer.length;
  // On a two-pick day the cards go from three to two after the first choice. Keep the
  // highlight on a card that is still there, or Enter and A would pick nothing.
  useEffect(() => {
    setFocus((i) => clampFocus(i, count));
  }, [count]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const direct = upgradeIndexFromKey(event.code, count);
      if (direct != null) {
        event.preventDefault();
        event.stopPropagation();
        chooseRef.current(direct);
        return;
      }
      if (event.code === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        setFocus((i) => (i + count - 1) % count);
        return;
      }
      if (event.code === 'ArrowDown' || event.code === 'KeyS' || event.code === 'Tab') {
        event.preventDefault();
        setFocus((i) => (event.shiftKey && event.code === 'Tab' ? (i + count - 1) % count : (i + 1) % count));
        return;
      }
      if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') {
        // When the shared pad navigator already owns focus it will click the card itself.
        if (padNavOwns(rootNode())) return;
        event.preventDefault();
        event.stopPropagation();
        chooseRef.current(focusRef.current);
      }
    };
    const rootNode = (): HTMLElement | null => {
      const node = rootRef.current as unknown as { querySelector?: (sel: string) => unknown } | null;
      return node as unknown as HTMLElement | null;
    };
    window.addEventListener('keydown', onKey, true);

    // Gamepad: X/Y/B always pick a card. D-pad + A only when AS-78 is not already driving focus.
    let frame = 0;
    const prev = { face: -1, south: false, axis: false };
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
      let pads: Array<Gamepad | null> = [];
      try {
        pads = Array.from(navigator.getGamepads());
      } catch {
        return;
      }
      const buttons: Array<{ pressed?: boolean; value?: number }> = [];
      const axes = [0, 0];
      for (const pad of pads) {
        if (!pad || !pad.connected) continue;
        pad.buttons.forEach((button, index) => {
          const cur = buttons[index] ?? { pressed: false, value: 0 };
          buttons[index] = { pressed: cur.pressed || button.pressed, value: Math.max(cur.value ?? 0, button.value) };
        });
        if (Math.abs(pad.axes[1] ?? 0) > Math.abs(axes[1])) axes[1] = pad.axes[1] ?? 0;
      }
      const face = upgradeIndexFromPad(buttons, count);
      if (face != null && face !== prev.face) chooseRef.current(face);
      prev.face = face ?? -1;
      if (padNavOwns(rootNode())) {
        prev.south = padSouthHeld(buttons);
        prev.axis = true;
        return;
      }
      const step = padDirHeld(buttons, axes, prev.axis);
      if (step.dir !== 0 && !prev.axis) setFocus((i) => (i + step.dir + count) % count);
      prev.axis = step.latch;
      const south = padSouthHeld(buttons);
      if (south && !prev.south) chooseRef.current(focusRef.current);
      prev.south = south;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      cancelAnimationFrame(frame);
    };
  }, [count]);
  const markRoot = (node: unknown) => {
    markUi(node);
    rootRef.current = node as View | null;
    const element = node as { setAttribute?: (name: string, value: string) => void } | null;
    element?.setAttribute?.('data-alien-menu', 'upgrade');
  };
  // Key and button prompts only while a keyboard or controller is in use. On touch the cards are tapped.
  const prompts = upgradePrompts(input.mode, inputFamily(input));
  return (
    <View ref={markRoot} collapsable={false} pointerEvents="auto" style={[styles.fill, styles.scrim]}>
      <ScrollView style={styles.pickScroll} contentContainerStyle={styles.pickScrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.pickWrap}>
        <Text style={styles.kicker}>BOSS DOWN</Text>
        <FitTitle style={styles.pickTitle}>CHOOSE AN UPGRADE</FitTitle>
        {offer.map((id, index) => {
          const def = upgradeDef(id);
          const on = index === focus;
          return (
            <Pressable
              key={`${id}-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`${def.name}. ${def.text}`}
              accessibilityState={{ selected: on }}
              onPress={() => onChoose(index)}
              style={({ pressed }) => [styles.pickCard, on || pressed ? styles.pickCardOn : null]}
            >
              <UpgradeGlyph id={id} size={52} />
              <View style={styles.pickCopy}>
                <View style={styles.pickNameRow}>
                  <Text style={styles.pickName}>{def.name}</Text>
                  {run.offerLevels[index] ? <Text style={styles.pickLevel}>{run.offerLevels[index]}</Text> : null}
                  {prompts.keys[index] ? <Text style={styles.pickKey}>{prompts.keys[index]}</Text> : null}
                </View>
                <Text style={styles.pickText}>{def.text}</Text>
              </View>
            </Pressable>
          );
        })}
        <Text style={styles.pickHint}>{prompts.hint}</Text>
      </View>
      </ScrollView>
    </View>
  );
}

/** Daily challenge: today's setup, personal bests, and the store leaderboards to come. */
/** "Resets in 3h 12m": counts down to the next local midnight, when the daily run changes. It only reads the clock. */
function ResetsIn() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return <Text style={styles.resets}>{resetsInLabel(now)}</Text>;
}

export function DailyScreen({
  dateKey,
  todayBest,
  attempts,
  history,
  allTime,
  streak,
  onTrail,
  onPlay,
  onClose,
}: {
  dateKey: string;
  todayBest: number | null;
  attempts: number;
  history: BoardEntry[];
  allTime: number;
  streak: StreakView;
  onTrail: (choice: TrailChoice) => void;
  onPlay: () => void;
  onClose: () => void;
}) {
  const today = dailyRun(dateKey);
  return (
    <View ref={(node) => { markUi(node); (node as { setAttribute?: (n: string, v: string) => void } | null)?.setAttribute?.('data-alien-menu', 'daily'); }} collapsable={false} pointerEvents="auto" style={[styles.fill, styles.scrim, styles.center]}>
      <View style={styles.card}>
        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.kicker}>{(today.event || 'Daily challenge').toUpperCase()} · {dateLabel(dateKey).toUpperCase()}</Text>
        <ResetsIn />
        <FitTitle style={styles.cardTitle}>{today.name.toUpperCase()}</FitTitle>
        <Text style={styles.body}>
          {today.note ? `${today.note} ` : ''}{dailySummary(today)} The same run for every pilot today: the same ships, drops and upgrade cards. Ship perks are off. Play as often as you like; your best score counts.
        </Text>
        <View style={styles.statRow}>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>TODAY'S BEST</Text>
            <Text style={styles.statValue}>{todayBest == null ? '—' : fmt(todayBest)}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>RUNS TODAY</Text>
            <Text style={styles.statValue}>{attempts}</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statLabel}>ALL-TIME</Text>
            <Text style={styles.statValue}>{allTime > 0 ? fmt(allTime) : '—'}</Text>
          </View>
        </View>
        <StreakPanel streak={streak} />
        <Text style={styles.section}>Streak badges</Text>
        <View style={styles.badgeRow}>
          {TIERS.map((tier, index) => (
            <View key={tier.id} style={styles.badgeCell}>
              <TierBadge id={tier.id} size={44} locked={index >= streak.unlocked} />
              <Text style={[styles.badgeDays, index >= streak.unlocked ? styles.dim : null]}>{tier.days}d</Text>
            </View>
          ))}
        </View>
        <Text style={styles.section}>Ship trail</Text>
        <TrailPicker streak={streak} onTrail={onTrail} />
        <Text style={styles.section}>This week's medals</Text>
        <MedalPanel streak={streak} />
        <Text style={styles.section}>Your recent days</Text>
        <View style={styles.history}>
          {history.length === 0 ? <Text style={styles.row}>No daily runs yet.</Text> : null}
          {history.map((entry) => {
            const tier = tierFor(streak.reached[entry.dateKey ?? ''] ?? 0);
            return (
              <View key={entry.dateKey} style={styles.historyRow}>
                <View style={styles.historyBadge}>{tier ? <TierBadge id={tier.id} size={22} /> : null}</View>
                <Text style={styles.row}>
                  {dateLabel(entry.dateKey ?? '')} · {fmt(entry.score)} · wave {entry.wave}
                </Text>
              </View>
            );
          })}
        </View>
        <Text style={styles.note}>Your scores are kept on this device.</Text>
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel="Play daily challenge" onPress={onPlay} style={styles.primary}>
          <Text style={styles.primaryText}>PLAY DAILY</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.button}>
          <Text style={styles.buttonText}>Close</Text>
        </Pressable>
      </View>
    </View>
  );
}

function StreakPanel({ streak }: { streak: StreakView }) {
  const next = nextTier(streak.current);
  const note = streak.atRisk
    ? 'Finish a daily run today to keep it going.'
    : streak.current === 0
      ? 'Finish a daily run to start a streak.'
      : next
        ? `${next.daysLeft} more ${next.daysLeft === 1 ? 'day' : 'days'} to ${next.tier.name}.`
        : 'Every trail unlocked.';
  return (
    <View style={styles.streakPanel}>
      <Flame size={46} lit={streak.current > 0} />
      <View style={styles.streakCopy}>
        <Text style={styles.streakBig}>
          {streak.current} <Text style={styles.streakUnit}>{streak.current === 1 ? 'DAY STREAK' : 'DAY STREAK'}</Text>
        </Text>
        <Text style={styles.streakNote}>Best {streak.best} · {note}</Text>
      </View>
    </View>
  );
}

function TrailPicker({ streak, onTrail }: { streak: StreakView; onTrail: (choice: TrailChoice) => void }) {
  const chip = (label: string, choice: TrailChoice, on: boolean, locked = false, badge?: (typeof TIERS)[number]['id']) => (
    <Pressable
      key={choice}
      accessibilityRole="button"
      accessibilityLabel={locked ? `${label} trail, locked` : `${label} trail`}
      accessibilityState={{ selected: on, disabled: locked }}
      disabled={locked}
      onPress={() => onTrail(choice)}
      style={[styles.chip, on ? styles.chipOn : null, locked ? styles.chipLocked : null]}
    >
      {badge ? <TierBadge id={badge} size={22} locked={locked} /> : null}
      <Text style={[styles.chipText, on ? styles.chipTextOn : null]}>{label}</Text>
    </Pressable>
  );
  const autoOn = streak.choice === 'auto';
  return (
    <View>
      <View style={styles.chipRow}>
        {chip('Best', 'auto', autoOn)}
        {chip('None', 'none', streak.choice === 'none')}
        {TIERS.map((tier, index) => chip(tier.name, tier.id, !autoOn && streak.choice === tier.id && streak.trail === tier.id, index >= streak.unlocked, tier.id))}
      </View>
      <Text style={styles.note}>
        {streak.trail ? `Showing ${TIERS.find((t) => t.id === streak.trail)?.name}. ` : 'No trail. '}
        Trails are looks only and work on every ship.
      </Text>
    </View>
  );
}

function MedalPanel({ streak }: { streak: StreakView }) {
  const rank = streak.weekMedal ? MEDALS.findIndex((m) => m.id === streak.weekMedal) + 1 : 0;
  const goal = streak.next?.medal.target ?? MEDALS[MEDALS.length - 1].target;
  const floor = rank > 0 ? MEDALS[rank - 1].target : 0;
  const fill = streak.next ? Math.max(0, Math.min(1, (streak.weekTotal - floor) / (goal - floor))) : 1;
  return (
    <View>
      <View style={styles.badgeRow}>
        {MEDALS.map((medal, index) => (
          <View key={medal.id} style={styles.badgeCell}>
            <MedalIcon medal={medal.id} size={44} empty={index >= rank} />
            <Text style={[styles.badgeDays, index >= rank ? styles.dim : null]}>{fmt(medal.target)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.medalTrack}>
        <View style={[styles.medalFill, { width: `${Math.round(fill * 100)}%` }]} />
      </View>
      <Text style={styles.note}>
        {fmt(streak.weekTotal)} this week (total of each day's best){streak.next ? ` · ${fmt(streak.next.remaining)} to ${streak.next.medal.name}` : ' · Gold earned'}.
      </Text>
      {streak.pastMedals.length > 0 ? (
        <View style={styles.pastRow}>
          {streak.pastMedals.map((past) => (
            <View key={past.weekStart} style={styles.pastCell}>
              <MedalIcon medal={past.medal} size={28} />
              <Text style={styles.pastLabel}>{dateLabelWeek(past.weekStart)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Endless lines on the game-over card. */
export function EndlessSummary({ run }: { run: RunHud }) {
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryLine}>
        {run.daily ? `DAILY ${dateLabel(run.dateKey).toUpperCase()} · ` : ''}LOOP {run.loop + 1} · BEST STREAK {formatMultiplier(run.bestMultiplier)}
      </Text>
      {run.owned.length > 0 ? <Text style={styles.summaryOwned}>{run.owned.join(' · ')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill },
  center: { alignItems: 'center', justifyContent: 'center', padding: 22 },
  scrim: { backgroundColor: 'rgba(4, 8, 16, 0.74)' },
  kicker: { color: '#7EF0FF', fontFamily: font, fontSize: 12, fontWeight: '800', letterSpacing: 2, textAlign: 'center' },
  streakRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  streakMult: { color: '#D6F6FF', fontFamily: font, fontWeight: '800' },
  streakHot: { color: '#FFD36A' },
  streakCount: { color: '#9BB0C9', fontFamily: font, fontWeight: '800', letterSpacing: 1 },
  streakTrack: { marginTop: 3, height: 4, borderRadius: 2, backgroundColor: 'rgba(8, 12, 20, 0.7)', overflow: 'hidden' },
  streakFill: { height: 4, backgroundColor: '#FFD36A' },
  banner: { position: 'absolute', left: 24, right: 24, top: '30%', alignItems: 'center' },
  bannerTitle: { color: '#F4FBFF', fontFamily: font, fontSize: 26, fontWeight: '800', letterSpacing: 1, textAlign: 'center', marginTop: 4 },
  bannerText: { color: '#D5E2F2', fontFamily: font, fontSize: 15, textAlign: 'center', marginTop: 4 },
  pickScroll: { flex: 1, width: '100%' },
  pickScrollContent: { flexGrow: 1, justifyContent: 'center', paddingVertical: 12 },
  pickWrap: { justifyContent: 'center', paddingHorizontal: 18, gap: 10, maxWidth: 420, width: '100%', alignSelf: 'center' },
  pickTitle: { color: '#F4FBFF', fontFamily: font, fontSize: 24, fontWeight: '800', letterSpacing: 1, textAlign: 'center', marginBottom: 6 },
  pickCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(126, 240, 255, 0.35)', backgroundColor: 'rgba(8, 14, 28, 0.94)' },
  pickCardOn: { borderColor: '#FFD36A', backgroundColor: 'rgba(30, 26, 12, 0.96)' },
  pickCopy: { flex: 1 },
  pickNameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  pickName: { color: '#F4FBFF', fontFamily: font, fontSize: 17, fontWeight: '800' },
  pickLevel: { color: '#FFD36A', fontFamily: font, fontSize: 12, fontWeight: '800' },
  pickText: { color: '#C9D8EA', fontFamily: font, fontSize: 14, lineHeight: 19, marginTop: 2 },
  pickKey: { color: '#7EF0FF', fontFamily: font, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, marginLeft: 'auto' },
  pickHint: { color: '#9BB0C9', fontFamily: font, fontSize: 12, textAlign: 'center', marginTop: 4 },
  card: { width: '100%', maxWidth: 360, maxHeight: '94%', borderRadius: 22, borderWidth: 1, borderColor: 'rgba(126, 240, 255, 0.35)', backgroundColor: 'rgba(8, 14, 28, 0.95)', padding: 18 },
  cardTitle: { color: '#F4FBFF', fontFamily: font, fontSize: 24, fontWeight: '800', letterSpacing: 1, textAlign: 'center', marginTop: 6, marginBottom: 8 },
  body: { color: '#D5E2F2', fontFamily: font, fontSize: 14, lineHeight: 20, marginBottom: 10 },
  statRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  stat: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(232, 244, 255, 0.18)', paddingVertical: 8, alignItems: 'center' },
  statLabel: { color: '#9BB0C9', fontFamily: font, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  statValue: { color: '#F4FBFF', fontFamily: font, fontSize: 18, fontWeight: '800', marginTop: 2 },
  section: { color: '#7EF0FF', fontFamily: font, fontSize: 12, fontWeight: '800', letterSpacing: 1.5, marginTop: 4, marginBottom: 4 },
  scroll: { flexShrink: 1 },
  history: { marginBottom: 2 },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  historyBadge: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  streakPanel: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255, 170, 70, 0.35)', backgroundColor: 'rgba(40, 22, 8, 0.55)', padding: 10 },
  streakCopy: { flex: 1 },
  streakBig: { color: '#FFE2A8', fontFamily: font, fontSize: 28, fontWeight: '800' },
  streakUnit: { color: '#FFB347', fontSize: 12, letterSpacing: 1.5 },
  streakNote: { color: '#D5C2A6', fontFamily: font, fontSize: 12, lineHeight: 17 },
  badgeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  badgeCell: { flex: 1, alignItems: 'center' },
  badgeDays: { color: '#E8F4FF', fontFamily: font, fontSize: 11, fontWeight: '800', marginTop: 2 },
  dim: { color: '#6F8099' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(232, 244, 255, 0.28)', paddingVertical: 5, paddingHorizontal: 10 },
  chipOn: { borderColor: '#FFD36A', backgroundColor: 'rgba(60, 46, 12, 0.7)' },
  chipLocked: { opacity: 0.45 },
  chipText: { color: '#D5E2F2', fontFamily: font, fontSize: 12, fontWeight: '700' },
  chipTextOn: { color: '#FFE9B0' },
  medalTrack: { marginTop: 8, height: 6, borderRadius: 3, backgroundColor: 'rgba(8, 12, 20, 0.8)', overflow: 'hidden' },
  medalFill: { height: 6, backgroundColor: '#FFD36A' },
  pastRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  pastCell: { alignItems: 'center' },
  pastLabel: { color: '#9BB0C9', fontFamily: font, fontSize: 10, fontWeight: '700' },
  row: { color: '#D5E2F2', fontFamily: font, fontSize: 14, lineHeight: 22 },
  resets: { color: '#7EF0FF', fontFamily: font, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 4, textAlign: 'center', opacity: 0.8 },
  note: { color: '#8597AD', fontFamily: font, fontSize: 12, lineHeight: 17, marginTop: 8 },
  primary: { marginTop: 10, backgroundColor: '#7EF0FF', borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  primaryText: { color: '#071018', fontFamily: font, fontWeight: '800', letterSpacing: 1.4 },
  button: { marginTop: 8, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(232, 244, 255, 0.28)', paddingVertical: 11, alignItems: 'center' },
  buttonText: { color: '#E8F4FF', fontFamily: font, fontWeight: '700' },
  summary: { alignItems: 'flex-start', marginTop: 6 },
  summaryLine: { color: '#FFD36A', fontFamily: font, fontSize: 12, fontWeight: '800', letterSpacing: 1, textAlign: 'left' },
  summaryOwned: { color: '#C9D8EA', fontFamily: font, fontSize: 12, lineHeight: 17, textAlign: 'left', marginTop: 4 },
});
