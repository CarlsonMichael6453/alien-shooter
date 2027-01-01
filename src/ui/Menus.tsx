import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { practiceBossName } from '../game/endless';
import { ShipIcon } from './ShipIcon';
import { CAMPAIGN_UNLOCK_SCORE, campaignCountLabel, campaignProgress, menuBestLabel } from '../game/campaign';
import { BUNDLE_NAME, PREMIUM_PRODUCTS, bundleShown, hasEntitlement, type Entitlements } from '../game/premium';
import { purchases } from '../purchases';
import type { PurchasesService } from '../purchases/types';
import { usePurchasesState } from '../purchases/usePurchases';
import { SHIPS, shipUnlocked, type ShipStyle } from '../game/ships';
import { shipPerk } from '../game/perks';
import { CardScroll } from './CardScroll';
import { FitTitle } from './FitTitle';
import { Flame, TierBadge } from './StreakArt';
import { TIERS } from '../leaderboard/dailyStreak';
import type { Profile } from './profile';
import type { InputFamily } from '../input/padMap';
import { menuBody } from '../input/hints';
import { prefersReducedMotion } from '../game/motion';
import { FEEDBACK_EMAIL, PRIVACY_URL, PUBLISHER } from '../config';

function markShip(node: unknown, selected: boolean): void {
  const element = node as { setAttribute?: (name: string, value: string) => void; removeAttribute?: (name: string) => void } | null;
  if (!element?.setAttribute) return;
  if (selected) element.setAttribute('aria-selected', 'true');
  else element.removeAttribute?.('aria-selected');
}

function markUi(node: unknown): void {
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-alien-ui', '1');
}

export function MainMenu({
  input,
  reduced = false,
  onPlay,
  onPractice,
  practiceWave,
  onCampaign,
  campaignUnlocked,
  bestScore,
  onShips,
  onScores,
  onSettings,
  onPrivacy,
  onDaily,
  dailyBest,
  dailyName = '',
  dailyStreak = 0,
}: {
  onDaily: () => void;
  dailyBest: number | null;
  /** Today's run on the daily calendar, shown until it has been played. */
  dailyName?: string;
  /** Consecutive local days with a finished daily run; 0 hides the flame. */
  dailyStreak?: number;
  /** Keyboard or controller family when one is the active input; null for touch and mouse. */
  input?: InputFamily | null;
  onPlay: () => void;
  reduced?: boolean;
  onPractice: () => void;
  practiceWave: number | null;
  onCampaign: () => void;
  campaignUnlocked: boolean;
  bestScore: number;
  onShips: () => void;
  onScores: () => void;
  onSettings: () => void;
  onPrivacy: () => void;
}) {
  const progress = campaignProgress(bestScore);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // The title stays on one line: on a narrow card (a phone held sideways in the browser) it shrinks to fit.
  const [cardWidth, setCardWidth] = useState(0);
  const signal = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (prefersReducedMotion() || reduced) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(signal, { toValue: 1, duration: 2400, useNativeDriver: true }),
      Animated.timing(signal, { toValue: 0, duration: 2400, useNativeDriver: true }),
    ]));
    loop.start(); return () => { loop.stop(); signal.setValue(0); };
  }, [signal, reduced]);
  const titleSize = cardWidth > 0 ? Math.min(40, Math.floor((cardWidth - 36) / 4.8)) : 40;
  return (
    <View ref={markUi} collapsable={false} pointerEvents="auto" style={[styles.wrap, { paddingTop: Math.max(18, insets.top), paddingBottom: Math.max(height < 720 ? 18 : 84, insets.bottom) }]}>
      <CardScroll style={styles.card} onLayout={(event) => setCardWidth(event.nativeEvent.layout.width)} footer={
        <View style={styles.footer}>
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onSettings} style={styles.footerHit}>
            <Text style={styles.footerLink}>Settings</Text>
          </Pressable>
          <Text style={styles.footerDot}>·</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Privacy" onPress={onPrivacy} style={styles.footerHit}>
            <Text style={styles.footerLink}>Privacy</Text>
          </Pressable>
        </View>
      }>
        <View style={styles.titlePanel}>
          <Text style={styles.titleKicker}>KOIFLAME STUDIOS · STARFIGHTER</Text>
          <Text numberOfLines={1} style={[styles.title, titleSize < 40 ? { fontSize: titleSize, lineHeight: titleSize + 2 } : null]}>AZHUREL</Text>
          <View style={styles.titleRail}>
            <Animated.View style={[styles.titleBeam, { opacity: signal.interpolate({ inputRange: [0, 1], outputRange: [0.52, 1] }) }]} />
            <Text style={styles.titleSignal}>FLIGHT READY</Text>
          </View>
        </View>
        <Text style={styles.best}>{menuBestLabel(bestScore)}</Text>
        <Text style={styles.body}>{menuBody(input ?? null)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Endless" onPress={onPlay} style={styles.primary}>
          <Text style={styles.primaryText}>ENDLESS</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={dailyStreak > 0 ? `Daily challenge, ${dailyStreak} day streak` : 'Daily challenge'}
          onPress={onDaily}
          style={[styles.button, styles.dailyButton]}
        >
          <View style={styles.dailyCopy}>
            <Text style={styles.buttonText}>Daily challenge</Text>
            <Text style={styles.dailySub}>{dailyBest == null ? (dailyName ? `Today: ${dailyName}` : 'New run today') : `Today's best ${dailyBest.toLocaleString('en-US')}`}</Text>
          </View>
          {dailyStreak > 0 ? (
            <View style={styles.dailyStreak}>
              <Flame size={26} />
              <Text style={styles.dailyStreakCount}>{dailyStreak}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={campaignUnlocked ? 'Campaign' : `Campaign, reach ${CAMPAIGN_UNLOCK_SCORE.toLocaleString('en-US')} to unlock`}
          accessibilityState={{ disabled: !campaignUnlocked }}
          disabled={!campaignUnlocked}
          onPress={onCampaign}
          style={styles.button}
        >
          {campaignUnlocked ? (
            <Text style={styles.buttonText}>Campaign</Text>
          ) : (
            <View style={styles.campaignLocked}>
              <View style={styles.campaignTitle}>
                <LockMark />
                <Text style={styles.buttonText}>Campaign</Text>
              </View>
              <Text style={styles.campaignSub}>Reach 5,000 to unlock</Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
              </View>
              <Text style={styles.campaignCount}>{campaignCountLabel(bestScore)}</Text>
            </View>
          )}
        </Pressable>
        {practiceWave ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Boss practice" onPress={onPractice} style={styles.button}>
            <Text style={styles.buttonText}>Boss practice</Text>
            <Text style={styles.dailySub}>{practiceBossName(practiceWave)} · Unranked</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onShips} style={styles.button}>
          <Text style={styles.buttonText}>Ships</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onScores} style={styles.button}>
          <Text style={styles.buttonText}>High scores</Text>
        </Pressable>
      </CardScroll>
    </View>
  );
}

export function PauseMenu({ onResume, onSettings, onQuit, notes = [] }: { onResume: () => void; onSettings: () => void; onQuit: () => void; notes?: string[] }) {
  return (
    <View ref={markUi} collapsable={false} pointerEvents="auto" style={[styles.wrap, styles.scrim]}>
      <CardScroll style={styles.card}>
        <Text style={styles.kicker}>PAUSED</Text>
        <FitTitle style={styles.menuTitle}>HOLDING</FitTitle>
        {notes.length > 0 ? <Text style={styles.body}>Upgrades: {notes.join(' · ')}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Resume" onPress={onResume} style={styles.primary}>
          <Text style={styles.primaryText}>RESUME</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onSettings} style={styles.button}>
          <Text style={styles.buttonText}>Settings</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onQuit} style={styles.button}>
          <Text style={styles.buttonText}>Quit to menu</Text>
        </Pressable>
      </CardScroll>
    </View>
  );
}

function ScoreRows({ rows, empty, sector }: { rows: Profile['scores']; empty: string; sector?: boolean }) {
  if (rows.length === 0) return <Text style={styles.body}>{empty}</Text>;
  return (
    <>
      {rows.map((entry, index) => (
        <Text key={`${entry.at}-${index}`} style={styles.row}>
          {index + 1}. {entry.score.toLocaleString('en-US')} · {sector ? `sector ${entry.wave}` : `wave ${entry.wave}`}
        </Text>
      ))}
    </>
  );
}

function CloseMenu({ onClose }: { onClose: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onClose} style={[styles.primary, { marginTop: 8 }]}>
      <Text style={styles.primaryText}>CLOSE</Text>
    </Pressable>
  );
}

export function ScoreBoard({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  return (
    <View ref={markUi} collapsable={false} pointerEvents="auto" style={[styles.wrap, styles.scrim]}>
      <CardScroll style={styles.card} footer={<CloseMenu onClose={onClose} />}>
        <Text style={styles.kicker}>THIS DEVICE</Text>
        <FitTitle style={styles.menuTitle}>HIGH SCORES</FitTitle>
        <View>
          <Text style={styles.section}>Endless</Text>
          <ScoreRows rows={profile.scores} empty="No endless runs yet." />
          <Text style={styles.section}>Campaign</Text>
          <ScoreRows rows={profile.campaignScores} empty="No campaign runs yet." sector />
        </View>
      </CardScroll>
    </View>
  );
}

export function ShipSelect({
  profile,
  entitlements,
  onSelect,
  onClose,
  streakUnlocked = 0,
  store = purchases,
}: {
  /** Streak badges earned so far (0 to 5), shown as a shelf under the title. */
  streakUnlocked?: number;
  profile: Profile;
  entitlements: Entitlements;
  onSelect: (id: string) => void;
  onClose: () => void;
  /** The purchases service. Tests and screenshots can pass a stand-in. */
  store?: PurchasesService;
}) {
  const [pendingOffer, setOffer] = useState<ShipStyle | 'bundle' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { status, prices } = usePurchasesState(store);
  const salePrice = (id: string | undefined) => status === 'ready' && id ? prices[id] ?? '' : '';
  const bundlePrice = salePrice(PREMIUM_PRODUCTS.bundle);
  const shipPrice = (ship: ShipStyle) => salePrice(ship.productId);
  const owned = (id: string) => hasEntitlement(entitlements, id);
  const showBundle = !!bundlePrice && bundleShown(entitlements, SHIPS, owned);
  const ships = SHIPS.filter((ship) => !ship.premium || (ship.productId && (owned(ship.productId) || shipPrice(ship))));
  const offer = pendingOffer === 'bundle' ? (showBundle ? 'bundle' : null)
    : pendingOffer?.productId && !owned(pendingOffer.productId) && shipPrice(pendingOffer) ? pendingOffer : null;

  async function buy(productId: string, shipId: string | null) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const outcome = await store.buy(productId);
      if (outcome.kind === 'purchased' || outcome.kind === 'already-owned') {
        setOffer(null);
        if (shipId) onSelect(shipId);
      }
      if (outcome.message) setNotice(outcome.message);
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const outcome = await store.restore();
      if (outcome.message) setNotice(outcome.message);
    } finally {
      setBusy(false);
    }
  }
  const offerShip = offer && offer !== 'bundle' ? offer : SHIPS.find((ship) => ship.id === 'superpink')!;
  return (
    <View ref={markUi} collapsable={false} pointerEvents="auto" style={[styles.wrap, styles.scrim]}>
      <CardScroll style={styles.card} footer={<CloseMenu onClose={onClose} />}>
        <Text style={styles.kicker}>HANGAR</Text>
        <FitTitle style={styles.menuTitle}>SHIPS</FitTitle>
        <View style={styles.tierRow}>
          {TIERS.map((tier, index) => (
            <TierBadge key={tier.id} id={tier.id} size={26} locked={index >= streakUnlocked} />
          ))}
          <Text style={styles.tierLabel}>{streakUnlocked > 0 ? `${TIERS[streakUnlocked - 1].name} trail, on every ship` : 'Daily streak trails'}</Text>
        </View>
        <Text style={styles.body}>Earn ships by score or wave. Perks apply only in Endless.</Text>
        {showBundle ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`All three ${bundlePrice}`} onPress={() => { setNotice(null); setOffer('bundle'); }} style={styles.bundle}>
            <Text style={styles.bundleName}>{BUNDLE_NAME}</Text>
            <Text style={styles.bundlePrice}>{bundlePrice}</Text>
          </Pressable>
        ) : null}
        <View>
          {ships.map((ship) => {
            const open = shipUnlocked(ship, profile.bestScore, profile.bestWave, entitlements);
            const selected = profile.shipId === ship.id;
            const need = ship.premium ? 'Premium' : ship.score === 0 ? 'Ready' : `Score ${ship.score.toLocaleString('en-US')} or wave ${ship.wave}`;
            return (
              <Pressable
                key={ship.id}
                ref={(node) => markShip(node, selected)}
                accessibilityRole="button"
                accessibilityLabel={ship.premium && !open ? `${ship.name} ${shipPrice(ship)}` : ship.name}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (ship.premium && !open) {
                    setNotice(null);
                    setOffer(ship);
                    return;
                  }
                  if (open) onSelect(ship.id);
                }}
                style={[styles.ship, selected ? styles.shipOn : null, open ? null : styles.shipLocked]}
              >
                <ShipIcon shipId={ship.id} />
                <View style={styles.shipCopy}>
                  <Text style={styles.shipName}>{ship.name}</Text>
                  <Text style={styles.shipNeed}>{!open ? need : selected ? 'Selected' : 'Unlocked'}</Text>
                  {shipPerk(ship.id).id !== 'none' ? (
                    <Text style={styles.shipPerk}>{shipPerk(ship.id).name}: {shipPerk(ship.id).text}</Text>
                  ) : ship.premium ? (
                    <Text style={styles.shipPerkMuted}>Looks only</Text>
                  ) : null}
                </View>
                {ship.premium && !open ? (
                  <View style={styles.priceTag}>
                    <LockMark />
                    <Text style={styles.priceText}>{shipPrice(ship)}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        {status !== 'off' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Restore purchases" disabled={busy} onPress={() => void restore()} style={[styles.button, busy ? styles.disabled : null]}>
            <Text style={styles.buttonText}>Restore purchases</Text>
          </Pressable>
        ) : null}
        {notice && !offer ? <Text style={styles.notice}>{notice}</Text> : null}
      </CardScroll>
      {offer ? (
        <View style={styles.sheetScrim}>
          <View style={styles.sheet}>
            {offer === 'bundle' ? (
              <View style={styles.bundleRow}>
                {SHIPS.filter((ship) => ship.premium).map((ship) => (
                  <ShipIcon key={ship.id} shipId={ship.id} />
                ))}
              </View>
            ) : (
              <ShipIcon shipId={offerShip.id} />
            )}
            <Text style={styles.sheetTitle}>{offer === 'bundle' ? BUNDLE_NAME : offerShip.name}</Text>
            <Text style={styles.body}>{offer === 'bundle' ? 'SuperPink, Festive, and MegaDark.' : 'Same handling. This theme restyles shots and power-ups.'}</Text>
            <Text style={styles.sheetPrice}>{offer === 'bundle' ? bundlePrice : shipPrice(offerShip)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buy"
              disabled={busy}
              onPress={() => void (offer === 'bundle' ? buy(PREMIUM_PRODUCTS.bundle, null) : buy(offerShip.productId ?? PREMIUM_PRODUCTS.bundle, offerShip.id))}
              style={[styles.primary, busy ? styles.disabled : null]}
            >
              <Text style={styles.primaryText}>Buy {offer === 'bundle' ? bundlePrice : shipPrice(offerShip)}</Text>
            </Pressable>
            {offer !== 'bundle' && showBundle ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Bundle" disabled={busy} onPress={() => void buy(PREMIUM_PRODUCTS.bundle, offerShip.id)} style={[styles.button, busy ? styles.disabled : null]}>
                <Text style={styles.buttonText}>Bundle {bundlePrice}</Text>
              </Pressable>
            ) : null}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            <Pressable accessibilityRole="button" onPress={() => setOffer(null)} style={styles.button}>
              <Text style={styles.buttonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function LockMark() {
  return (
    <View style={styles.lock}>
      <View style={styles.lockShackle} />
      <View style={styles.lockBody} />
    </View>
  );
}

export function PrivacyPage({ onClose }: { onClose: () => void }) {
  return (
    <View ref={markUi} collapsable={false} pointerEvents="auto" style={[styles.wrap, styles.scrim]}>
      <CardScroll style={styles.card} footer={<CloseMenu onClose={onClose} />}>
        <Text style={styles.kicker}>{PUBLISHER.toUpperCase()}</Text>
        <FitTitle style={styles.menuTitle}>PRIVACY</FitTitle>
        <View>
          <Text style={styles.body}>
            Scores, progress, ship choices, controls and sound settings stay on this device. There are no ads, player accounts or gameplay analytics.
          </Text>
          <Text style={styles.body}>
            Feedback opens your mail app. That message leaves the device only if you send it. Vibration, if you leave it on, stays on the phone.
          </Text>
          {purchases.getState().status !== 'off' ? (
            <Text style={styles.body}>
              The store uses RevenueCat to check and restore optional ship themes. RevenueCat processes an app user ID, purchase records and device information. Apple or Google handles payment.
            </Text>
          ) : null}
          <Text style={styles.body}>
            Azhurel is published by {PUBLISHER}. The full policy is at {PRIVACY_URL}. Questions: {FEEDBACK_EMAIL}.
          </Text>
        </View>
      </CardScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  dailyButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  dailyCopy: { alignItems: 'center' },
  dailyStreak: { position: 'absolute', right: 12, flexDirection: 'row', alignItems: 'center', gap: 2 },
  dailyStreakCount: { color: '#FFD9A0', fontSize: 16, fontWeight: '800' },
  tierRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  tierLabel: { color: '#9BB0C9', fontSize: 11, fontWeight: '700', marginLeft: 4, flexShrink: 1 },
  dailySub: {
    color: '#9BB0C9',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  shipPerk: {
    color: '#FFD36A',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  shipPerkMuted: {
    color: '#7D8FA6',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  wrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  best: {
    color: '#7EF0FF',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginTop: -2,
    marginBottom: 8,
  },
  campaignLocked: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
  },
  campaignTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  campaignSub: {
    color: '#9BB0C9',
    fontSize: 12,
    fontWeight: '600',
  },
  progressTrack: {
    alignSelf: 'stretch',
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(126, 240, 255, 0.16)',
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: 4,
    borderRadius: 999,
    backgroundColor: '#7EF0FF',
  },
  campaignCount: {
    color: '#D5E2F2',
    fontSize: 11,
    fontWeight: '700',
  },
  footer: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  footerHit: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  footerLink: {
    color: '#9BB0C9',
    fontSize: 13,
    fontWeight: '600',
  },
  footerDot: {
    color: '#5C7088',
    fontSize: 13,
  },
  scrim: {
    backgroundColor: 'rgba(4, 8, 16, 0.72)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '88%',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(126, 240, 255, 0.35)',
    backgroundColor: 'rgba(8, 14, 28, 0.94)',
    padding: 18,
  },
  kicker: {
    color: '#7EF0FF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2,
  },
  titlePanel: { marginBottom: 8, paddingTop: 3 },
  titleKicker: { color: '#8ED5DF', fontSize: 9, fontWeight: '800', letterSpacing: 1.45 },
  titleRail: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 1 },
  titleBeam: { height: 2, flex: 1, backgroundColor: '#7EF0FF' },
  titleSignal: { color: '#A5CECF', fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  title: {
    color: '#F4FBFF',
    fontSize: 40,
    lineHeight: 42,
    fontWeight: '900',
    letterSpacing: 1.2,
    textShadowColor: 'rgba(64,192,225,0.52)',
    textShadowOffset: {width: 0, height: 0},
    textShadowRadius: 12,
    marginTop: 4,
    marginBottom: 5,
  },
  menuTitle: {
    color: '#F4FBFF',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  body: {
    color: '#D5E2F2',
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 10,
  },
  primary: {
    marginTop: 8,
    backgroundColor: '#7EF0FF',
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryText: {
    color: '#071018',
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  button: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(232, 244, 255, 0.28)',
    paddingVertical: 10,
    alignItems: 'center',
  },
  buttonText: {
    color: '#F4FBFF',
    fontWeight: '700',
  },
  section: {
    color: '#7EF0FF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginTop: 8,
    marginBottom: 6,
  },
  row: {
    color: '#F4FBFF',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  ship: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(232, 244, 255, 0.2)',
    padding: 10,
    marginBottom: 8,
  },
  shipOn: {
    borderColor: '#7EF0FF',
  },
  shipLocked: {
    opacity: 0.85,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  shipCopy: {
    flex: 1,
  },
  shipName: {
    color: '#F4FBFF',
    fontWeight: '800',
  },
  shipNeed: {
    color: '#9BB0C9',
    fontSize: 12,
    marginTop: 2,
  },
  priceTag: {
    alignItems: 'center',
    gap: 4,
  },
  priceText: {
    color: '#FFE7A0',
    fontSize: 12,
    fontWeight: '800',
  },
  lock: {
    width: 14,
    height: 12,
    alignItems: 'center',
  },
  lockShackle: {
    width: 8,
    height: 5,
    borderWidth: 1.5,
    borderColor: '#F4FBFF',
    borderBottomWidth: 0,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  lockBody: {
    width: 12,
    height: 8,
    borderRadius: 2,
    backgroundColor: '#F4FBFF',
    marginTop: -1,
  },
  bundle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 231, 160, 0.55)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
    backgroundColor: 'rgba(255, 231, 160, 0.08)',
  },
  bundleName: {
    color: '#FFE7A0',
    fontWeight: '800',
  },
  bundlePrice: {
    color: '#FFF6D8',
    fontWeight: '800',
  },
  bundleRow: {
    flexDirection: 'row',
    gap: 12,
  },
  sheetScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(4, 8, 16, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  sheet: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(232, 244, 255, 0.24)',
    backgroundColor: '#101826',
    padding: 18,
    alignItems: 'center',
  },
  sheetTitle: {
    color: '#F4FBFF',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 8,
  },
  sheetPrice: {
    color: '#FFE7A0',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 8,
  },
  disabled: {
    opacity: 0.5,
  },
  notice: {
    color: '#9BB0C9',
    marginTop: 8,
    fontWeight: '700',
  },
});
