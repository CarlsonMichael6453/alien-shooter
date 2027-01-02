import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import type { VeraMood } from '../game/story';
import { CardScroll } from './CardScroll';
import { FitTitle } from './FitTitle';
import type { Mode, PowerKind } from '../game/types';
import type { UpgradeId } from '../game/runUpgrades';
import { veraPortrait } from './veraPortrait';
import { bossPortrait } from './bossPortrait';
import { skipAction, useSkipKeys } from './skip';
import { bossLabelSize } from '../game/bossNames';
import {
  bossBarRect,
  elementBounds,
  elementLabel,
  fitLabelSize,
  gearRect,
  laserStickRect,
  pauseRect,
  type Field,
  type HudElement,
  type HudElementId,
  type HudLayout,
} from './hudLayout';
import type { TutorialCue } from './tutorial';
import type { AudioSettings } from '../audio/arcade';
import type { MessageSettings, TextSpeed } from './messageSettings';
import type { ControlScheme } from './controlsMode';
import { AbilityGlyph } from './AbilityGlyph';
import { FeedbackForm, RatingPrompt } from './FeedbackForm';
import { MainMenu, PauseMenu, PrivacyPage, ScoreBoard, ShipSelect } from './Menus';
import { dailyRun } from '../game/dailyCalendar';
import type { Entitlements } from '../game/premium';
import type { Profile } from './profile';
import { markFireZone, markIgnoresPointer, markLaserZone } from '../web/bindControls';
import { styles } from './hudStyles';
import { TypedBlock, useTypedLine } from './typedLine';
import { TutorialPrompt } from './TutorialPrompt';
import { FireCatcher, LaserAimStick } from './FireControls';
import { ButtonLayoutBar, EditorBar, SettingsMenu } from './HudMenus';
import { DailyScreen, EndlessSummary, RunBanner, StreakBody, UpgradePick } from './EndlessUi';
import type { BoardEntry } from '../leaderboard/leaderboard';
import type { StreakView, TrailChoice } from '../leaderboard/dailyStreak';
import { currentPrompts, inputFamily, touchControlsVisible, useInputState } from '../input/inputMode';
import { useStage } from './useStage';

export interface HudModel {
  mode: Mode;
  score: number;
  best: number;
  lives: number;
  ammo: number;
  inventory: PowerKind[];
  powerOn: boolean;
  rapidTimer: number;
  laserTimer: number;
  hint: string | null;
  sectorName: string;
  story: string;
  sectorBanner: number;
  commsName: string;
  commsText: string;
  commsMood: '' | 'neutral' | 'smiling' | 'worried';
  /** Vera's finale form (stage 1 to 7), 0 outside the finale. */
  veraForm: number;
  /** The line on screen plays over live action: a slim box with no cutout, so the fight stays visible. */
  commsBark: boolean;
  /** Boss or mini-boss pilot portrait id, '' for none. */
  commsPortrait: string;
  /** "<Level> complete" during the break between levels. */
  levelDone: string;
  /** Unit name over the boss bar. */
  bossName: string;
  upgradeFlash: number;
  bossHp: number;
  bossMax: number;
  wingmanTimer: number;
  warpTimer: number;
  missileLeft: number;
  stickX: number;
  stickY: number;
  fireHeld: boolean;
  wave: number;
  laserAimX: number;
  laserAimY: number;
  laserHint: boolean;
  shipId: string;
  endless: boolean;
  /** Campaign death, before the story ending. */
  campaign: boolean;
  guideOn: boolean;
  guideX: number;
  guideY: number;
  /** Endless run extras: streak, upgrade cards, loop banner. */
  run: RunHud;
  /** Running power-up timers, for placing the boss bar clear of them. */
  timers: number;
}

export interface RunHud {
  daily: boolean;
  practice: 'playing' | 'won' | 'lost' | null;
  dateKey: string;
  loop: number;
  streak: number;
  multiplier: number;
  /** 0..1 toward the next multiplier step. */
  progress: number;
  bestMultiplier: number;
  offer: UpgradeId[] | null;
  /** "II of III" per offered card, '' when it has no levels. */
  offerLevels: string[];
  banner: boolean;
  bannerKicker: string;
  bannerTitle: string;
  bannerText: string;
  /** "Wide Shot II" and so on. */
  owned: string[];
}

export const EMPTY_RUN_HUD: RunHud = {
  daily: false,
  practice: null,
  dateKey: '',
  loop: 0,
  streak: 0,
  multiplier: 1,
  progress: 0,
  bestMultiplier: 1,
  offer: null,
  offerLevels: [],
  banner: false,
  bannerKicker: '',
  bannerTitle: '',
  bannerText: '',
  owned: [],
};

export type UiMode = 'none' | 'settings' | 'editor' | 'buttons' | 'feedback' | 'pause' | 'scores' | 'ships' | 'privacy' | 'daily';

interface Props {
  model: HudModel;
  layout: HudLayout;
  field: Field;
  finePointer: boolean;
  cue: TutorialCue;
  ui: UiMode;
  selected: HudElementId;
  onOpenSettings: () => void;
  onCloseUi: () => void;
  onReplayTutorial: () => void;
  onOpenFeedback: () => void;
  ratingOffer: boolean;
  onRate: () => void;
  onLater: () => void;
  onNever: () => void;
  onEditHud: () => void;
  onEditButtons: () => void;
  onResetButtons: () => void;
  onDoneEditing: () => void;
  onSelect: (id: HudElementId) => void;
  onPlace: (id: HudElementId, x: number, y: number) => void;
  onPlaceEnd: () => void;
  onPatch: (id: HudElementId, patch: Partial<Pick<HudElement, 'scale' | 'opacity' | 'visible'>>) => void;
  onResetLayout: () => void;
  audio: AudioSettings;
  menuSoundPrompt: boolean;
  onEnableMenuSound: () => void;
  onAudio: (patch: Partial<AudioSettings>) => void;
  messages: MessageSettings;
  onMessages: (patch: Partial<MessageSettings>) => void;
  scheme: ControlScheme;
  onScheme: (scheme: ControlScheme) => void;
  profile: Profile;
  entitlements: Entitlements;
  onPlay: () => void;
  onPractice: () => void;
  onCampaign: () => void;
  campaignUnlocked: boolean;
  testMode: boolean;
  onPause: () => void;
  onResume: () => void;
  onQuit: () => void;
  onRestart: () => void;
  onRetry: () => void;
  onMenu: () => void;
  onOpenScores: () => void;
  onOpenShips: () => void;
  onOpenPrivacy: () => void;
  onSelectShip: (id: string) => void;
  closeLabel: string;
  onAdvanceComms: () => void;
  onChooseUpgrade: (index: number) => void;
  onOpenDaily: () => void;
  onPlayDaily: () => void;
  onTrail: (choice: TrailChoice) => void;
  daily: DailyInfo;
}

/** What the daily screen and the menu button show. */
export interface DailyInfo {
  dateKey: string;
  todayBest: number | null;
  attempts: number;
  history: BoardEntry[];
  allTime: number;
  streak: StreakView;
}

const GHOSTS: PowerKind[] = ['rapid', 'bomb', 'laser'];

function markUi(node: unknown): void {
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-alien-ui', '1');
}

function markComms(node: unknown): void {
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-alien-ui', '1');
  element?.setAttribute?.('data-alien-comms', '1');
}

/** The gear and pause icons are touch chrome. Controller focus skips them; Start pauses and menus reach Settings. */
function markPadSkip(node: unknown): void {
  markUi(node);
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-pad-skip', '1');
}

function markSlot(node: unknown, index: number): void {
  const element = node as { setAttribute?: (name: string, value: string) => void } | null;
  element?.setAttribute?.('data-alien-slot', String(index));
}

export function Overlay({
  model,
  layout,
  field,
  finePointer,
  cue,
  ui,
  selected,
  onOpenSettings,
  onCloseUi,
  onReplayTutorial,
  onOpenFeedback,
  ratingOffer,
  onRate,
  onLater,
  onNever,
  onEditHud,
  onEditButtons,
  onResetButtons,
  onDoneEditing,
  onSelect,
  onPlace,
  onPlaceEnd,
  onPatch,
  onResetLayout,
  audio,
  menuSoundPrompt,
  onEnableMenuSound,
  onAudio,
  messages,
  onMessages,
  scheme,
  onScheme,
  profile,
  entitlements,
  onPlay,
  onPractice,
  onCampaign,
  campaignUnlocked,
  testMode,
  onPause,
  onResume,
  onQuit,
  onRestart,
  onRetry,
  onMenu,
  onOpenScores,
  onOpenShips,
  onOpenPrivacy,
  onSelectShip,
  closeLabel,
  onAdvanceComms,
  onChooseUpgrade,
  onOpenDaily,
  onPlayDaily,
  onTrail,
  daily,
}: Props) {
  const playing = model.mode === 'playing';
  const editingHud = ui === 'editor';
  const editingButtons = ui === 'buttons';
  const editing = editingHud || editingButtons;
  const inventory = layout.elements.find((element) => element.id === 'inventory');
  const inventoryCount = Math.max(model.inventory.length, editing ? 3 : 0);
  const showHud = playing || editing;
  const gear = gearRect(field);
  // With a keyboard or controller in hand the on-screen fire, stick and aim controls step aside.
  // The first touch or mouse click brings them back.
  const input = useInputState();
  const touchUi = touchControlsVisible(input.mode);

  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      {showHud
        ? layout.elements.map((element) => {
            if (!element.visible && !editing) return null;
            if (element.id === 'inventory' && model.inventory.length === 0 && !editing) return null;
            if (element.id === 'lowAmmo' && model.ammo > 30 && !editing) return null;
            if (editingButtons && element.id !== 'fire' && element.id !== 'inventory' && element.id !== 'joystick') return null;
            if (element.id === 'joystick' && scheme !== 'joystick' && !editingHud) return null;
            if (element.id === 'streak' && !editing && (!model.endless || model.run.practice ||
              (field.height < 630 && (model.sectorBanner > 0.15 || model.story || model.run.banner)))) return null;
            if (element.id === 'streak' && editingButtons) return null;
            if ((element.id === 'joystick' || element.id === 'fire') && !touchUi && !editing) return null;
            const count = element.id === 'inventory' ? Math.max(1, inventoryCount) : 1;
            const bounds = elementBounds(element, field, count);
            return (
              <HudPiece
                key={element.id}
                element={element}
                left={bounds.x}
                top={bounds.y}
                width={bounds.w}
                height={bounds.h}
                editing={editing}
                selected={selected === element.id}
                badge={editing && !element.visible ? 'HIDDEN' : null}
                onSelect={() => onSelect(element.id)}
                onPlace={(x, y) => onPlace(element.id, x, y)}
                onPlaceEnd={onPlaceEnd}
              >
                <ElementBody element={element} model={model} editing={editing} width={bounds.w} height={bounds.h} />
              </HudPiece>
            );
          })
        : null}
      {testMode ? (
        <Text pointerEvents="none" style={styles.testMode}>
          TEST MODE
        </Text>
      ) : null}
      {playing && ui === 'none' && !editing ? <FireCatcher layout={layout} field={field} /> : null}
      {playing && ui === 'none' && model.laserTimer > 0 && touchUi ? (
        <LaserAimStick field={field} layout={layout} aimX={model.laserAimX} aimY={model.laserAimY} hint={model.laserHint} armed />
      ) : null}

      {playing && ui === 'none' && cue && !model.story && model.upgradeFlash <= 0 ? (
        <TutorialPrompt
          cue={cue}
          field={field}
          finePointer={finePointer}
          inventory={inventory ?? null}
          count={Math.max(1, model.inventory.length)}
          scheme={scheme}
          guide={model.guideOn ? { x: model.guideX, y: model.guideY } : null}
        />
      ) : null}

      {playing && ui === 'none' && model.hint && !cue ? (
        <Text pointerEvents="none" style={[styles.hint, { bottom: hintBottom(layout, field, model) }]}>{model.hint}</Text>
      ) : null}

      {model.mode === 'playing' && model.bossMax > 0 ? (
        <View pointerEvents="none" style={[styles.bossWrap, bossBarStyle(field, layout, model.timers)]}>
          <Text numberOfLines={1} style={[styles.bossLabel, bossLabelSize(model.bossName || 'Boss')]}>{(model.bossName || 'Boss').toUpperCase()}</Text>
          <View style={styles.bossTrack}>
            <View style={[styles.bossFill, { width: `${Math.max(0, Math.min(1, model.bossHp / model.bossMax)) * 100}%` }]} />
          </View>
        </View>
      ) : null}
      {model.mode === 'playing' && model.upgradeFlash > 0 ? (
        <View pointerEvents="none" style={styles.bannerWrap}>
          <Text style={styles.kicker}>ENDLESS</Text>
          <Text style={styles.bannerTitle}>WEAPONS UPGRADE</Text>
        </View>
      ) : null}
      {model.mode === 'playing' && model.levelDone && !model.commsText ? (
        <View pointerEvents="none" style={styles.bannerWrap}>
          <Text style={styles.kicker}>LEVEL COMPLETE</Text>
          <Text style={[styles.bannerTitle, styles.levelDone]}>{model.levelDone}</Text>
        </View>
      ) : null}
      {model.mode === 'playing' && model.run.banner && !model.run.offer && model.upgradeFlash <= 0 && !model.commsText ? <RunBanner run={model.run} /> : null}
      {model.mode === 'playing' && !model.run.banner && !model.run.offer && model.upgradeFlash <= 0 && !model.commsText && !model.levelDone && (model.sectorBanner > 0.15 || model.story) ? (
        <View pointerEvents="none" style={styles.bannerWrap}>
          {model.story && model.story.toLowerCase().startsWith(model.sectorName.toLowerCase()) ? null : (
            <Text style={styles.kicker}>{model.story ? model.sectorName.toUpperCase() : `WAVE ${model.wave}`}</Text>
          )}
          <Text style={[styles.bannerTitle, model.story ? { fontSize: 18, letterSpacing: 0, lineHeight: 24 } : null]}>
            {model.story || model.sectorName.toUpperCase()}
          </Text>
        </View>
      ) : null}
      {model.mode === 'ready' && ui === 'none' ? (
        <MainMenu
          soundPrompt={menuSoundPrompt}
          onEnableSound={onEnableMenuSound}
          onPlay={onPlay}
          onPractice={onPractice}
          practiceWave={profile.lastBossWave}
          onCampaign={onCampaign}
          campaignUnlocked={campaignUnlocked}
          bestScore={profile.bestScore}
          onShips={onOpenShips}
          onScores={onOpenScores}
          onSettings={onOpenSettings}
          onPrivacy={onOpenPrivacy}
          onDaily={onOpenDaily}
          dailyBest={daily.todayBest}
          dailyName={dailyRun(daily.dateKey).name}
          dailyStreak={daily.streak.current}
        />
      ) : null}
      {playing && model.run.offer && ui === 'none' ? <UpgradePick run={model.run} onChoose={onChooseUpgrade} /> : null}
      {ui === 'daily' ? (
        <DailyScreen
          dateKey={daily.dateKey}
          todayBest={daily.todayBest}
          attempts={daily.attempts}
          history={daily.history}
          allTime={daily.allTime}
          streak={daily.streak}
          onTrail={onTrail}
          onPlay={onPlayDaily}
          onClose={onCloseUi}
        />
      ) : null}
      {model.mode === 'over' && ui === 'none' ? <GameOver model={model} onRestart={onRestart} onRetry={onRetry} onMenu={onMenu} onPractice={profile.lastBossWave ? onPractice : null} /> : null}
      {ratingOffer && model.mode === 'over' && ui === 'none' ? (
        <RatingPrompt score={model.score} onRate={onRate} onLater={onLater} onNever={onNever} />
      ) : null}

      {/* While the boss upgrade cards are up they own the screen, so the pause and settings buttons step aside. */}
      {playing && ui === 'none' && !model.run.offer ? <PauseButton rect={pauseRect(field)} onPress={onPause} /> : null}
      {ui === 'none' && model.mode !== 'ready' && !(playing && model.run.offer) ? <GearButton rect={gear} onPress={onOpenSettings} /> : null}
      {ui === 'pause' ? <PauseMenu onResume={onResume} onSettings={onOpenSettings} onQuit={onQuit} notes={model.endless ? model.run.owned : []} /> : null}
      {ui === 'scores' ? <ScoreBoard profile={profile} onClose={onCloseUi} /> : null}
      {ui === 'ships' ? <ShipSelect profile={profile} entitlements={entitlements} onSelect={onSelectShip} onClose={onCloseUi} streakUnlocked={daily.streak.unlocked} /> : null}
      {ui === 'privacy' ? <PrivacyPage onClose={onCloseUi} /> : null}
      {ui === 'settings' ? (
        <SettingsMenu
          field={field}
          paused={playing}
          onClose={onCloseUi}
          onReplay={onReplayTutorial}
          onFeedback={onOpenFeedback}
          onEdit={onEditHud}
          onEditButtons={onEditButtons}
          audio={audio}
          onAudio={onAudio}
          messages={messages}
          onMessages={onMessages}
          scheme={scheme}
          onScheme={onScheme}
          closeLabel={closeLabel}
        />
      ) : null}
      {ui === 'feedback' ? <FeedbackForm onClose={onCloseUi} /> : null}
      {editingButtons ? (
        <ButtonLayoutBar field={field} onReset={onResetButtons} onDone={onDoneEditing} />
      ) : null}
      {editingHud ? (
        <EditorBar
          field={field}
          element={layout.elements.find((element) => element.id === selected) ?? layout.elements[0]}
          onPatch={onPatch}
          onReset={onResetLayout}
          onDone={onDoneEditing}
        />
      ) : null}
      {/* Modal menus suppress both visuals and input without discarding the active narrative. */}
      <VeraCutout suppressed={ui !== 'none' || !playing} mood={model.commsMood || 'neutral'} form={model.veraForm} active={model.commsName === 'Vera' && !!model.commsMood && !!model.commsText && !model.commsBark} />
      <BossCutout suppressed={ui !== 'none' || !playing} portrait={model.commsPortrait} active={!!model.commsPortrait && !!model.commsText && !model.commsBark} />
      {model.commsText ? (
        <CommsLine
          name={model.commsName}
          text={model.commsText}
          portrait={!model.commsBark && (model.commsName === 'Vera' || !!model.commsPortrait)}
          boss={!!model.commsPortrait}
          speed={messages.speed}
          suppressed={ui !== 'none' || !playing}
          onAdvance={onAdvanceComms}
        />
      ) : null}
    </View>
  );
}

function CommsLine({
  name,
  text,
  portrait,
  boss,
  speed,
  suppressed,
  onAdvance,
}: {
  name: string;
  text: string;
  portrait: boolean;
  boss: boolean;
  speed: TextSpeed;
  suppressed: boolean;
  onAdvance: () => void;
}) {
  const vera = name === 'Vera';
  const typing = vera || boss;
  // The field, not the window: on a scaled stage this box is placed in game points.
  const screen = useStage();
  // On narrow phones the box sits under the portrait at full width, so long lines stay readable.
  const under = portrait && screen.width < 370 ? { left: 16, right: 16, top: Math.round(screen.height * 0.22 + 186), zIndex: 33 } : null;
  const line = useTypedLine(text, typing, speed, suppressed);
  const skip = () => {
    if (suppressed) return;
    if (skipAction(typing, line.done) === 'finish') {
      line.finish();
      return;
    }
    onAdvance();
  };
  useSkipKeys(skip, !suppressed);
  // On web the skip listens to pointerdown on the box itself. Pointer events arrive per finger, so a
  // skip tap works while other fingers steer and fire (a multi-touch tap never becomes a click).
  const skipRef = useRef(skip);
  skipRef.current = skip;
  const boxRef = useRef<unknown>(null);
  useEffect(() => {
    const element = boxRef.current as HTMLElement | null;
    if (suppressed || Platform.OS !== 'web' || !element?.addEventListener) return;
    const onDown = (event: PointerEvent) => {
      if (event.button > 0) return;
      event.preventDefault();
      skipRef.current();
    };
    element.addEventListener('pointerdown', onDown);
    return () => element.removeEventListener('pointerdown', onDown);
  }, [suppressed]);
  if (suppressed) return null;
  const textStyle = [styles.commsText, vera ? styles.commsVeraText : null, boss ? styles.commsBossText : null, name === 'Narration' ? styles.commsNarration : null];
  return (
    // The whole box is the skip target. It is marked as UI, so the tap never steers or fires.
    <Pressable
      ref={(node) => {
        boxRef.current = node;
        markComms(node);
      }}
      accessibilityRole="button"
      accessibilityLabel="Skip message"
      onPress={Platform.OS === 'web' ? undefined : skip}
      style={[styles.comms, portrait ? styles.commsBeside : null, under]}
    >
      <Text style={[styles.commsName, vera ? styles.commsVeraName : null, boss ? styles.commsBossName : null, name === 'Narration' ? styles.commsNarration : null]}>{name}</Text>
      {typing ? <TypedBlock text={text} count={line.count} textStyle={textStyle} /> : <Text style={textStyle}>{text}</Text>}
      <Text style={styles.commsHint}>{line.done ? 'Tap to continue' : 'Tap to reveal full text'}</Text>
    </Pressable>
  );
}

/** A boss or mini-boss pilot slides in on the left while they speak, like Vera. */
function BossCutout({ portrait, active, suppressed }: { portrait: string; active: boolean; suppressed: boolean }) {
  const slide = useRef(new Animated.Value(-420)).current;
  const [shown, setShown] = useState(portrait);
  const [mounted, setMounted] = useState(active);
  useEffect(() => {
    if (active && portrait) setShown(portrait);
  }, [active, portrait]);
  useEffect(() => {
    if (active) {
      setMounted(true);
      slide.setValue(-420);
      Animated.spring(slide, { toValue: 0, speed: 12, bounciness: 5, useNativeDriver: true }).start();
      return;
    }
    const leave = Animated.timing(slide, { toValue: -460, duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: true });
    leave.start(({ finished }) => {
      if (finished) setMounted(false);
    });
    return () => leave.stop();
  }, [active, slide]);
  const source = bossPortrait(shown);
  if (!mounted || !source) return null;
  return (
    <Animated.View testID="boss-comms-portrait" pointerEvents="none" accessibilityElementsHidden={suppressed} importantForAccessibility={suppressed ? 'no-hide-descendants' : 'auto'} style={[styles.bossCutout, { display: suppressed ? 'none' : 'flex', transform: [{ translateX: slide }] }]}>
      <Image source={source} style={styles.bossCutoutImage} resizeMode="contain" accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

function VeraCutout({ mood, form, active, suppressed }: { mood: VeraMood; form: number; active: boolean; suppressed: boolean }) {
  const slide = useRef(new Animated.Value(-420)).current;
  const [mounted, setMounted] = useState(active);
  const [face, setFace] = useState(mood);
  const [shape, setShape] = useState(form);
  useEffect(() => {
    if (active) {
      setFace(mood);
      setShape(form);
    }
  }, [active, mood, form]);
  useEffect(() => {
    if (active) {
      setMounted(true);
      slide.setValue(-420);
      Animated.spring(slide, {
        toValue: 0,
        speed: 12,
        bounciness: 7,
        useNativeDriver: true,
      }).start();
      return;
    }
    const leave = Animated.timing(slide, {
      toValue: -460,
      duration: 260,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    leave.start(({ finished }) => {
      if (finished) setMounted(false);
    });
    return () => leave.stop();
  }, [active, slide]);
  if (!mounted) return null;
  return (
    <Animated.View testID="vera-comms-portrait" pointerEvents="none" accessibilityElementsHidden={suppressed} importantForAccessibility={suppressed ? 'no-hide-descendants' : 'auto'} style={[styles.veraCutout, { display: suppressed ? 'none' : 'flex', transform: [{ translateX: slide }] }]}>
      <Image source={veraPortrait(face, shape)} style={styles.veraCutoutImage} resizeMode="contain" accessibilityIgnoresInvertColors />
    </Animated.View>
  );
}

function hintBottom(layout: HudLayout, field: Field, model: HudModel): number {
  const inventory = layout.elements.find((element) => element.id === 'inventory');
  if (!inventory || !inventory.visible || model.inventory.length === 0) return Math.max(28, field.bottom + 18);
  const bounds = elementBounds(inventory, field, model.inventory.length);
  if (bounds.y > field.height * 0.55) return Math.max(28, field.height - bounds.y + 10);
  return Math.max(28, field.bottom + 18);
}

function HudPiece({
  element,
  left,
  top,
  width,
  height,
  editing,
  selected,
  badge,
  onSelect,
  onPlace,
  onPlaceEnd,
  children,
}: {
  element: HudElement;
  left: number;
  top: number;
  width: number;
  height: number;
  editing: boolean;
  selected: boolean;
  badge: string | null;
  onSelect: () => void;
  onPlace: (x: number, y: number) => void;
  onPlaceEnd: () => void;
  children: ReactNode;
}) {
  const pos = useRef({ left, top });
  pos.current = { left, top };
  const cb = useRef({ onSelect, onPlace, onPlaceEnd });
  cb.current = { onSelect, onPlace, onPlaceEnd };
  const drag = useRef<{ left: number; top: number; x: number; y: number } | null>(null);
  // A drag is measured in screen points. On a scaled stage the piece moves that far on screen,
  // which is fewer game points.
  const stageScale = useRef(1);
  stageScale.current = useStage().scale || 1;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        cb.current.onSelect();
        drag.current = { left: pos.current.left, top: pos.current.top, x: 0, y: 0 };
      },
      onPanResponderMove: (_event, gesture) => {
        const origin = drag.current;
        if (!origin) return;
        cb.current.onPlace(origin.left + gesture.dx / stageScale.current, origin.top + gesture.dy / stageScale.current);
      },
      onPanResponderRelease: () => {
        drag.current = null;
        cb.current.onPlaceEnd();
      },
      onPanResponderTerminate: () => {
        drag.current = null;
        cb.current.onPlaceEnd();
      },
    }),
  ).current;

  const webHandlers =
    Platform.OS === 'web'
      ? {
          onPointerDown: (event: GestureResponderEvent) => {
            const native = event.nativeEvent as unknown as { pageX?: number; pageY?: number; clientX?: number; clientY?: number; pointerId?: number };
            const node = event.currentTarget as unknown as { setPointerCapture?: (id: number) => void };
            node.setPointerCapture?.(native.pointerId ?? 1);
            cb.current.onSelect();
            drag.current = {
              left: pos.current.left,
              top: pos.current.top,
              x: native.pageX ?? native.clientX ?? 0,
              y: native.pageY ?? native.clientY ?? 0,
            };
          },
          onPointerMove: (event: GestureResponderEvent) => {
            const origin = drag.current;
            if (!origin) return;
            const native = event.nativeEvent as unknown as { pageX?: number; pageY?: number; clientX?: number; clientY?: number };
            const x = native.pageX ?? native.clientX ?? origin.x;
            const y = native.pageY ?? native.clientY ?? origin.y;
            cb.current.onPlace(origin.left + (x - origin.x) / stageScale.current, origin.top + (y - origin.y) / stageScale.current);
          },
          onPointerUp: () => {
            if (!drag.current) return;
            drag.current = null;
            cb.current.onPlaceEnd();
          },
        }
      : null;

  return (
    <View
      ref={(node) => {
        const element = node as { setAttribute?: (name: string, value: string) => void; removeAttribute?: (name: string) => void } | null;
        if (!element?.setAttribute || !element.removeAttribute) return;
        if (editing) element.setAttribute('data-alien-ui', '1');
        else element.removeAttribute('data-alien-ui');
      }}
      collapsable={false}
      pointerEvents={editing ? 'auto' : 'none'}
      {...(editing && Platform.OS !== 'web' ? pan.panHandlers : null)}
      {...(editing && webHandlers ? (webHandlers as object) : null)}
      style={[
        styles.piece,
        {
          left,
          top,
          width,
          height,
          opacity: element.visible ? element.opacity : 0.45,
          borderColor: editing ? (selected ? '#7EF0FF' : 'rgba(126, 240, 255, 0.35)') : 'transparent',
          backgroundColor: editing ? 'rgba(4, 8, 18, 0.28)' : (element.id === 'score' || element.id === 'ammo' || element.id === 'sector' || element.id === 'lives') ? 'rgba(4, 12, 24, 0.44)' : 'transparent',
        },
      ]}
    >
      {children}
      {badge ? <Text style={styles.hiddenTag}>{badge}</Text> : null}
    </View>
  );
}

function ElementBody({
  element,
  model,
  editing,
  width,
  height,
}: {
  element: HudElement;
  model: HudModel;
  editing: boolean;
  width: number;
  height: number;
}) {
  const scale = element.scale;
  if (element.id === 'score') {
    return (
      <View>
        <Text style={[styles.label, { fontSize: 11 * scale }]}>{model.run.practice ? 'PRACTICE' : 'SCORE'}</Text>
        <Text style={[styles.score, { fontSize: 28 * scale }]}>{model.run.practice ? 'W' + model.wave : formatScore(model.score)}</Text>
      </View>
    );
  }
  if (element.id === 'ammo') {
    const low = model.ammo <= 30;
    const empty = model.ammo === 0;
    return (
      <View>
        <Text style={[styles.ammoLabel, { fontSize: 11 * scale }, empty ? styles.ammoEmpty : low ? styles.ammoLow : null]}>AMMO</Text>
        <Text style={[styles.ammo, { fontSize: 26 * scale }, empty ? styles.ammoEmpty : low ? styles.ammoLow : null]}>{formatScore(model.ammo)}</Text>
      </View>
    );
  }
  if (element.id === 'lowAmmo') {
    const empty = model.ammo === 0 && !editing;
    const preview = editing && model.ammo > 30;
    return (
      <View style={[styles.lowChip, empty ? styles.lowChipEmpty : null, preview ? styles.lowChipSample : null, { paddingHorizontal: 8 * scale, paddingVertical: 4 * scale }]}>
        <Text style={[styles.lowText, { fontSize: 12 * scale }, empty ? styles.ammoEmpty : null, preview ? styles.sampleText : null]}>
          {empty ? 'NO AMMO' : 'LOW AMMO'}
        </Text>
      </View>
    );
  }
  if (element.id === 'streak') {
    return <StreakBody run={model.run} scale={scale} />;
  }
  if (element.id === 'sector') {
    return (
      <Text style={[styles.sectorName, { fontSize: fitLabelSize(model.sectorName, width, 12 * scale) }]} numberOfLines={1}>
        {model.sectorName}
      </Text>
    );
  }
  if (element.id === 'joystick') {
    const knob = Math.min(width, height) * 0.34;
    const travel = Math.min(width, height) * 0.22;
    return (
      <View testID="touch-stick" style={styles.pad}>
        <View style={styles.stickBase} />
        <View
          style={[
            styles.stickKnob,
            {
              width: knob,
              height: knob,
              borderRadius: knob / 2,
              left: width / 2 - knob / 2 + model.stickX * travel,
              top: height / 2 - knob / 2 + model.stickY * travel,
            },
          ]}
        />
      </View>
    );
  }
  if (element.id === 'fire') {
    return (
      <View testID="touch-fire" style={styles.pad}>
        <View style={[styles.firePad, model.fireHeld ? styles.firePadHeld : null]}>
          <View style={styles.fireMark} />
        </View>
      </View>
    );
  }
  if (element.id === 'lives') {
    return (
      <View style={styles.livesWrap}>
        <View style={styles.lives}>
          {Array.from({ length: 3 }, (_, index) => (
            <Text key={index} style={[styles.life, { fontSize: 16 * scale }, index < model.lives ? styles.lifeOn : styles.lifeOff]}>
              ▲
            </Text>
          ))}
        </View>
        {model.rapidTimer > 0 ? <Text style={[styles.timer, { fontSize: 12 * scale }]}>RAPID {model.rapidTimer.toFixed(1)}</Text> : null}
        {model.laserTimer > 0 ? <Text style={[styles.timerLaser, { fontSize: 12 * scale }]}>LASER {model.laserTimer.toFixed(1)}</Text> : null}
        {model.wingmanTimer > 0 ? <Text style={[styles.timer, { fontSize: 12 * scale }]}>WING {model.wingmanTimer.toFixed(1)}</Text> : null}
        {model.warpTimer > 0 ? <Text style={[styles.timerLaser, { fontSize: 12 * scale }]}>WARP {model.warpTimer.toFixed(1)}</Text> : null}
        {model.missileLeft > 0 ? <Text style={[styles.timer, { fontSize: 12 * scale }]}>SWARM {model.missileLeft}</Text> : null}
      </View>
    );
  }
  const slots = model.inventory.length > 0 ? model.inventory : editing ? GHOSTS : [];
  const input = useInputState();
  const badges = !editing && !touchControlsVisible(input.mode) ? currentPrompts(input).slots : null;
  const slot = 46 * scale;
  const gap = 6 * scale;
  return (
    <View style={[styles.inventory, { width, height, gap }]}>
      {slots.map((kind, index) => (
        <View
          key={`${kind}-${index}`}
          ref={(node) => markSlot(node, index)}
          collapsable={false}
          pointerEvents="auto"
          style={[
            styles.slot,
            {
              width: slot,
              height: slot,
              borderRadius: slot / 2,
              opacity: model.inventory.length === 0 ? 0.45 : model.powerOn && !editing && kind !== 'shield' && kind !== 'warp' ? 0.38 : 1,
            },
          ]}
        >
          <AbilityGlyph kind={kind} size={slot} shipId={model.shipId} />
          {badges && model.inventory.length > 0 ? (
            <View pointerEvents="none" style={styles.slotBadge}>
              <Text style={styles.slotBadgeText}>{badges[index]}</Text>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function PauseButton({ rect, onPress }: { rect: { x: number; y: number; w: number; h: number }; onPress: () => void }) {
  return (
    <View ref={markPadSkip} collapsable={false} style={[styles.gearButton, { left: rect.x, top: rect.y, width: rect.w, height: rect.h }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Pause" onPress={onPress} style={styles.gearPress}>
        <View style={styles.pauseMark}>
          <View style={styles.pauseBar} />
          <View style={styles.pauseBar} />
        </View>
      </Pressable>
    </View>
  );
}

function GearButton({ rect, onPress }: { rect: { x: number; y: number; w: number; h: number }; onPress: () => void }) {
  return (
    <View ref={markPadSkip} collapsable={false} style={[styles.gearButton, { left: rect.x, top: rect.y, width: rect.w, height: rect.h }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={onPress} style={styles.gearPress}>
        <GearIcon />
      </Pressable>
    </View>
  );
}

function GearIcon() {
  return (
    <View style={styles.gear}>
      <View style={styles.gearHub} />
      {Array.from({ length: 8 }, (_, index) => (
        <View key={index} style={[styles.gearToothWrap, { transform: [{ rotate: `${index * 45}deg` }] }]}>
          <View style={styles.gearTooth} />
        </View>
      ))}
    </View>
  );
}

function StartCard({ finePointer, scheme }: { finePointer: boolean; scheme: ControlScheme }) {
  return (
    <View pointerEvents="none" style={styles.cardWrap}>
      <View style={styles.card}>
        <Text style={styles.kicker}>MOBILE DEMO</Text>
        <Text style={styles.title}>AZHUREL</Text>
        {scheme === 'joystick' ? (
          <>
            <Text style={styles.body}>Drag the stick on the left to move the ship.</Text>
            <Text style={styles.body}>Hold the fire button on the right to shoot. Lift it to stop.</Text>
          </>
        ) : (
          <>
            <Text style={styles.body}>Drag on the left to move the ship. It follows your finger.</Text>
            <Text style={styles.body}>Hold the fire button on the right to shoot. Lift it to stop.</Text>
          </>
        )}
        {finePointer ? (
          <Text style={styles.desktop}>WASD or arrows move. Hold Space — or hold the mouse on the fire button — to fire. Tap a power-up icon, or press 1, 2, or 3. Point the mouse to aim the laser.</Text>
        ) : null}
        <Text style={styles.cta}>TAP TO START</Text>
      </View>
    </View>
  );
}

function GameOver({ model, onRestart, onRetry, onMenu, onPractice }: { model: HudModel; onPractice: (() => void) | null; onRestart: () => void; onRetry: () => void; onMenu: () => void }) {
  // The campaign ending rolls the credits on its own, so this card is only for a death or an endless run.
  const ending = !model.endless && !model.campaign;
  if (ending) return null;
  const endless = model.endless;
  const campaign = model.campaign;
  const choices = endless || campaign;
  const practice = model.run.practice;
  if (practice) {
    return (
      <View pointerEvents="box-none" style={[styles.cardWrap, styles.scrim]}>
        <CardScroll ref={markUi} collapsable={false} style={styles.card}>
          <Text style={styles.kicker}>BOSS PRACTICE</Text>
          <FitTitle style={styles.title}>{practice === 'won' ? 'BOSS DOWN' : 'TRY AGAIN'}</FitTitle>
          <Text style={styles.best}>Wave {model.wave} · Unranked · No score saved</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Retry boss" onPress={onPractice ?? onRestart} style={styles.overRestart}>
            <Text style={styles.overRestartText}>Retry boss</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Main menu" onPress={onMenu} style={styles.overMenu}>
            <Text style={styles.overMenuText}>Main menu</Text>
          </Pressable>
        </CardScroll>
      </View>
    );
  }
  return (
    <View pointerEvents="box-none" style={[styles.cardWrap, styles.scrim]}>
      <CardScroll ref={choices ? markUi : undefined} collapsable={false} pointerEvents={choices ? 'auto' : 'none'} style={styles.card}>
        <Text style={styles.kicker}>END OF RUN</Text>
        {/* In braces: typed straight into the tag, "\n" is shown as a backslash and an n. */}
        <FitTitle style={styles.title}>{'GAME\nOVER'}</FitTitle>
        <Text style={styles.finalScore}>{formatScore(model.score)}</Text>
        <Text style={styles.best}>BEST {formatScore(model.best)} · WAVE {model.wave}</Text>
        {endless ? <EndlessSummary run={model.run} /> : null}
        {endless ? (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel="Restart" onPress={onRestart} style={styles.overRestart}>
              <Text style={styles.overRestartText}>RESTART</Text>
            </Pressable>
            {onPractice && !model.run.daily ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Boss practice" onPress={onPractice} style={styles.overMenu}>
                <Text style={styles.overMenuText}>Boss practice · Unranked</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Main menu" onPress={onMenu} style={styles.overMenu}>
              <Text style={styles.overMenuText}>Main menu</Text>
            </Pressable>
          </>
        ) : campaign ? (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel="Retry from checkpoint" onPress={onRetry} style={styles.overRestart}>
              <Text style={styles.overRestartText}>Retry from checkpoint</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Main menu" onPress={onMenu} style={styles.overMenu}>
              <Text style={styles.overMenuText}>Main menu</Text>
            </Pressable>
          </>
        ) : null}
      </CardScroll>
    </View>
  );
}

function bossBarStyle(field: Field, layout: HudLayout, timers: number) {
  const rect = bossBarRect(field, layout, timers);
  return { top: rect.y, left: rect.x, width: rect.w, right: undefined };
}

function formatScore(value: number): string {
  return Math.max(0, Math.floor(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

