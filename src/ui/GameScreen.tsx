import { activateKeepAwakeAsync, useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Controls } from '../game/controls';
import { createGame, ensureTutorialDrop, quitToMenu, resizeGame, restartFromCheckpoint, startBossPractice, step } from '../game/logic';
import { sectorTheme } from '../game/sectors';
import type { GameState } from '../game/types';
import { GameCanvas } from '../render/GameCanvas';
import type { GameCanvasHandle } from '../render/types';
import { bindControls } from '../web/bindControls';
import { installWebGestureLock } from '../web/gestureLock';
import { pulseHaptic } from './haptics';
import { ArenaPickups, type ArenaPickupHandle } from './AbilityGlyph';
import { CAMPAIGN_SECTORS, advanceComms, beginBreakout, beginCampaign, beginFinale, beginShatter, campaignUnlocked as campaignIsOpen, devCampaignFromLocation, devSectorFromLocation, beginEnding, loadCampaign, mergeProgress, progressFromState, saveCampaign, type CampaignProgress } from '../game/campaign';
import { checkpointLabel, clearCheckpoint, loadCheckpoint, saveCheckpoint } from '../game/checkpoint';
import type { CampaignCheckpoint } from '../game/types';
import { TEST_BUILD_UNLOCK_CAMPAIGN, localQaEnabled } from '../game/testBuild';
import { IntroScreen, PrologueScreen, SectorSelect, TransmissionScreen } from './StoryScreen';
import { purchases } from '../purchases';
import { EMPTY_ENTITLEMENTS, rememberTestMode, startScoreFromLocation, testModeActive, type Entitlements } from '../game/premium';
import { FRESH_PROFILE, loadProfile, playableShipId, saveProfile, selectShip, type Profile } from './profile';
import { EMPTY_RUN_HUD, Overlay, type DailyInfo, type HudModel, type UiMode } from './Hud';
import { LocalLeaderboard, dailyAllTime, dailyHistory, type LocalBoards } from '../leaderboard/leaderboard';
import { chooseUpgrade, prepareEndless, regularEndless } from '../game/endless';
import { localDateKey } from '../game/daily';
import type { Kv } from './kv';
import { DailyStreakStore, EMPTY_STREAK_VIEW, selectedTrail, streakView, type TrailChoice } from '../leaderboard/dailyStreak';
import { publishDebug } from './gameDebug';
import { freshAudioPrev, syncAudio } from './syncAudio';
import { medalRaised, NEW_BEST_DELAY } from './celebrate';
import { beatsBoard, boardBest, fileRun, finishedRun, profileAfter, quitRun, shownBest, type FinishedRun } from './runRecord';
import { nativeTouchProps } from './nativeTouches';
import { useBrowserInsets, useFinePointer } from './screenInput';
import { StageContext, stageFor, stageInset, stageView, toStagePoint, type Stage } from './stage';
import { publishHud } from './publishHud';
import {
  clampLayout,
  defaultLayout,
  elementBounds,
  resetButtonLayout,
  gearRect,
  inventoryRects,
  laserStickRect,
  loadLayout,
  mergeLayout,
  patchElement,
  placeElement,
  saveLayout,
  type Field,
  type HudElement,
  type HudElementId,
  type HudLayout,
} from './hudLayout';
import { createAppStore } from './storage';
import type { AudioSettings } from '../audio/arcade';
import { audio, loadAudio, saveAudio } from '../audio/engine';
import { loadWaveClear } from '../game/waveClear';
import { CreditsScreen } from './CreditsScreen';
import { DEFAULT_MESSAGES, loadMessageSettings, messageSeconds, saveMessageSettings, type MessageSettings } from './messageSettings';
import { loadControlScheme, saveControlScheme, type ControlScheme } from './controlsMode';
import { loadRatingMemory, recordDeath, rememberRatingChoice, saveRatingMemory, shouldAskForRating, type RatingMemory } from '../feedback/ratingPrompt';
import {
  FRESH_TUTORIAL,
  TUTORIAL_POWER_DELAY,
  advanceFirstRunTutorial,
  migrateTutorial,
  replayTutorial,
  freshSession,
  loadTutorial,
  sameProgress,
  saveTutorial,
  tutorialGuide,
  alignOpeningTarget,
  holdsEnemyFire,
  type TutorialCue,
  type TutorialProgress,
  type TutorialSession,
} from './tutorial';
import { LASER_HINT_SECONDS, loadLaserHintSeen, saveLaserHintSeen } from './laserHint';
import { LASER_AIM_RADIUS } from '../game/laserAim';
import { useGameInput } from '../input/useGameInput';
import { ControlHints } from '../input/ControlHints';
import { gameInputContext } from './gameInputContext';
import { backAction, pausesOnLeave } from './backAction';

/** Reads nothing and writes nothing. The fallback when browser storage is blocked. */
const EMPTY_KV: Kv = { getItem: async () => null, setItem: async () => {} };

const INITIAL_HUD: HudModel = {
  mode: 'ready',
  score: 0,
  best: 0,
  lives: 3,
  ammo: 200,
  stickX: 0,
  stickY: 0,
  fireHeld: false,
  laserAimX: 0,
  laserAimY: 0,
  laserHint: false,
  shipId: 'classic',
  endless: true,
  campaign: false,
  guideOn: false,
  guideX: 0,
  guideY: 0,
  inventory: [],
  powerOn: false,
  rapidTimer: 0,
  laserTimer: 0,
  hint: null,
  sectorName: 'Deep Space',
  story: '',
  commsName: '',
  commsText: '',
  commsMood: '',
  veraForm: 0,
  commsBark: false,
  commsPortrait: '',
  levelDone: '',
  bossName: '',
  sectorBanner: 0,
  upgradeFlash: 0,
  bossHp: 0,
  bossMax: 0,
  wingmanTimer: 0,
  warpTimer: 0,
  missileLeft: 0,
  wave: 1,
  run: EMPTY_RUN_HUD,
  timers: 0,
};


export function GameScreen() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // The field in game points, and how large it is drawn. A phone's field is its screen, at scale 1.
  const stage = stageFor(window.width, window.height);
  const playfield = stage;
  const view = stageView(window.width, window.height, stage);
  // With bars beside the field, a HUD piece that hangs over its edge is cut there, the way a phone's screen edge cuts it.
  const barred = view.left > 0 || view.top > 0;
  const browserInsets = useBrowserInsets();
  const finePointer = useFinePointer();

  const stateRef = useRef<GameState | null>(null);
  const controlsRef = useRef(new Controls());
  const canvasRef = useRef<GameCanvasHandle>(null);
  const pickupsRef = useRef<ArenaPickupHandle>(null);
  const playfieldRef = useRef(playfield);
  /** Where the drawn field sits in the window. Native touches arrive in window points. */
  const viewRef = useRef(view);
  /** The view the held fingers were last mapped with. */
  const mappedViewRef = useRef(view);
  const bottomRef = useRef(14);
  const fineRef = useRef(false);
  const pausedRef = useRef(false);
  const startRef = useRef(false);
  const restartRef = useRef<'field' | 'button' | null>(null);
  const storyQuietRef = useRef(false);
  /** A tap can end before the next frame. Remember it so that frame still shoots once. */
  const triggerPulseRef = useRef(false);
  const hudRef = useRef(INITIAL_HUD);
  const [hud, setHud] = useState<HudModel>(INITIAL_HUD);
  const [saveWarning, setSaveWarning] = useState(false);
  const [store] = useState(() => createAppStore(() => setSaveWarning(true)));
  const storeRef = useRef(store);
  const [systemReduceEffects, setSystemReduceEffects] = useState(false);
  const systemReducedRef = useRef(false);
  systemReducedRef.current = systemReduceEffects;
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof matchMedia !== 'function') return;
      const media = matchMedia('(prefers-reduced-motion: reduce)');
      const sync = () => setSystemReduceEffects(media.matches);
      sync();
      media.addEventListener?.('change', sync);
      return () => media.removeEventListener?.('change', sync);
    }
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (active) setSystemReduceEffects(value); }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduceEffects);
    return () => { active = false; listener.remove(); };
  }, []);
  const hudLayoutRef = useRef<HudLayout | null>(null);
  const savedLayoutRef = useRef<HudElement[] | null>(null);
  const loadedRef = useRef(false);
  const laserHintSeenRef = useRef(false);
  const laserHintOnRef = useRef(false);
  const laserHintTimeRef = useRef(0);
  const laserWasOnRef = useRef(false);
  const [layout, setLayout] = useState<HudLayout | null>(null);
  const tutorialRef = useRef<TutorialProgress>(FRESH_TUTORIAL);
  const sessionRef = useRef<TutorialSession>(freshSession());
  const cueRef = useRef<TutorialCue>(null);
  const [cue, setCue] = useState<TutorialCue>(null);
  const uiRef = useRef<UiMode>('none');
  const openUiRef = useRef<(next: UiMode) => void>(() => {});
  const [ui, setUi] = useState<UiMode>('none');
  const [profile, setProfile] = useState<Profile>(FRESH_PROFILE);
  const profileRef = useRef<Profile>(FRESH_PROFILE);
  const [entitlements, setEntitlements] = useState<Entitlements>(EMPTY_ENTITLEMENTS);
  const [campaignDev, setCampaignDev] = useState(false);
  const [campaignScreen, setCampaignScreen] = useState<null | 'intro' | 'transmission' | 'prologue' | 'select' | 'credits'>(null);
  const [testMode, setTestMode] = useState(false);
  const campaignRef = useRef<CampaignProgress>({ sector: 0, cleared: false, breakout: false, finale: false, belt: false });
  const checkpointRef = useRef<CampaignCheckpoint | null>(null);
  const [checkpointText, setCheckpointText] = useState<string | null>(null);
  const entitlementsRef = useRef<Entitlements>(EMPTY_ENTITLEMENTS);
  entitlementsRef.current = entitlements;
  const returnRef = useRef<UiMode>('none');
  const [selected, setSelected] = useState<HudElementId>('score');
  const ratingRef = useRef<RatingMemory>({ never: false, lastAskedAt: null, deaths: 0 });
  const ratingLoadedRef = useRef(false);
  const [ratingOffer, setRatingOffer] = useState(false);
  const feedbackBackRef = useRef<UiMode>('settings');
  const offerRatingRef = useRef(() => {});
  const [menuSoundPrompt, setMenuSoundPrompt] = useState(false);
  const menuSoundPromptRef = useRef(false);
  const [audioUi, setAudioUi] = useState<AudioSettings>({ music: 0.7, sfx: 0.85, musicOn: true, sfxOn: true, vibrate: true });
  const audioRef = useRef(audioUi);
  audioRef.current = audioUi;
  const [messageUi, setMessageUi] = useState<MessageSettings>(DEFAULT_MESSAGES);
  const messageRef = useRef(messageUi);
  messageRef.current = messageUi;
  const commsClock = useRef({ text: '', age: 0 });
  const [scheme, setScheme] = useState<ControlScheme>('drag');
  const schemeRef = useRef<ControlScheme>('drag');
  const audioPrev = useRef(freshAudioPrev());
  const leaderboardRef = useRef<LocalLeaderboard | null>(null);
  if (!leaderboardRef.current) leaderboardRef.current = new LocalLeaderboard(storeRef.current);
  const [daily, setDaily] = useState<DailyInfo>({ dateKey: localDateKey(new Date()), todayBest: null, attempts: 0, history: [], allTime: 0, streak: EMPTY_STREAK_VIEW });
  const streakStoreRef = useRef<DailyStreakStore | null>(null);
  if (!streakStoreRef.current) streakStoreRef.current = new DailyStreakStore(storeRef.current);
  const trailRef = useRef<ReturnType<typeof selectedTrail>>(null);
  const dailyRequestRef = useRef(0);
  /** The saved boards as last read, so a daily run's card can show that day's best. */
  const boardsRef = useRef<LocalBoards | null>(null);
  const refreshDailyRef = useRef(async () => {});
  refreshDailyRef.current = async () => {
    const board = leaderboardRef.current;
    if (!board) return;
    const dateKey = localDateKey(new Date());
    const request = ++dailyRequestRef.current;
    const boards = await board.load();
    boardsRef.current = boards;
    const today = boards.days[dateKey];
    const streakState = await streakStoreRef.current!.load();
    if (request !== dailyRequestRef.current) return;
    trailRef.current = selectedTrail(streakState);
    setDaily({
      dateKey,
      todayBest: today ? today.best : null,
      attempts: today?.attempts ?? 0,
      history: dailyHistory(boards, 7),
      // The best daily score, not the Endless best: a daily run is no longer filed on the Endless board.
      allTime: dailyAllTime(boards),
      streak: streakView(streakState, dateKey),
    });
  };
  // The menu and Daily card can stay open across local midnight. Refresh their
  // title, rules and best score together without touching a run already in flight.
  useEffect(() => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(() => void refreshDailyRef.current(), next.getTime() - now.getTime() + 50);
    return () => clearTimeout(timer);
  }, [daily.dateKey]);
  /**
   * Files a finished run on its own board: Endless on the top ten, the unlock marks and the
   * all-time best; a daily on its day and the streak; the campaign on its own list. `cheer`
   * is off when the run was left from the pause menu, which saves it quietly.
   */
  const fileRunRef = useRef<(run: FinishedRun, cheer: boolean) => void>(() => {});
  fileRunRef.current = (run, cheer) => {
    const cheered = cheer && beatsBoard(run, boardBest(run, profileRef.current, boardsRef.current));
    if (cheered) audio.effect('newBest', { delay: NEW_BEST_DELAY });
    const nextProfile = profileAfter(profileRef.current, run);
    if (nextProfile !== profileRef.current) {
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      void saveProfile(storeRef.current, nextProfile);
    }
    const leaderboard = leaderboardRef.current;
    if (!leaderboard || run.board === 'campaign') return;
    // The run carries its own day, so a restart that crosses midnight during the write cannot move it.
    void (async () => {
      const streak = await fileRun(run, leaderboard, streakStoreRef.current);
      if (cheer && !cheered && streak && medalRaised(streak.before, streak.after, run.dateKey)) {
        audio.effect('newBest', { delay: Math.max(0, NEW_BEST_DELAY - (Date.now() - run.at) / 1000) });
      }
      await refreshDailyRef.current();
    })().catch(() => {});
  };
  const topRef = useRef(14);
  const fieldRef = useRef<Field>({ width: 0, height: 0, top: 14, bottom: 14 });
  playfieldRef.current = playfield;
  viewRef.current = view;
  // The field moved or changed scale on screen (a window resize, a tablet turned round): carry held
  // fingers to the same spot on the glass, in the same step as the layout, before any further touch
  // is read. Never on an upright phone, where the field is the screen and the view does not change.
  useLayoutEffect(() => {
    const mapped = mappedViewRef.current;
    const next = viewRef.current;
    if (mapped.left === next.left && mapped.top === next.top && mapped.scale === next.scale) return;
    controlsRef.current.remapPointers((x, y) => toStagePoint(next, mapped.left + x * mapped.scale, mapped.top + y * mapped.scale));
    mappedViewRef.current = next;
  }, [view.left, view.top, view.scale]);
  fineRef.current = finePointer;

  const campaignScreenRef = useRef<typeof campaignScreen>(null);
  campaignScreenRef.current = campaignScreen;

  const backRef = useRef<() => boolean>(() => false);

  const onPressRef = useRef(() => {});
  onPressRef.current = () => {
    const current = stateRef.current;
    const mode = current?.mode;
    // A campaign run never restarts from a tap: death has Retry, and the ending rolls the credits.
    const campaignDeath = current?.runKind === 'campaign';
    if (mode === 'ready') startRef.current = true;
    else if (mode === 'over' && !campaignDeath) restartRef.current ??= 'field';
    if (controlsRef.current.frame().firing) triggerPulseRef.current = true;
    if (Platform.OS === 'web') activateKeepAwakeAsync().catch(() => {});
    if (Platform.OS === 'web') audio.unlock();
  };

  useEffect(() => {
    if (Platform.OS === 'web') audio.installUnlock();
    if (Platform.OS !== 'web' || !localQaEnabled()) return;
    const search = globalThis.location?.search ?? '';
    if (testModeActive(search)) {
      rememberTestMode(true);
      const next = { owned: [], unlockAll: true };
      entitlementsRef.current = next;
      setEntitlements(next);
      setCampaignDev(true);
      setTestMode(true);
    } else if (devCampaignFromLocation(search)) {
      setCampaignDev(true);
    }
  }, []);

  useEffect(() => {
    // Store ownership (RevenueCat) flows in here. On web and in builds without keys it never changes.
    return purchases.subscribe((state) => {
      const next = { owned: state.owned, unlockAll: entitlementsRef.current.unlockAll };
      entitlementsRef.current = next;
      setEntitlements(next);
      const playable = playableShipId(profileRef.current, next);
      if (playable !== profileRef.current.shipId) {
        const reset = { ...profileRef.current, shipId: playable };
        profileRef.current = reset;
        setProfile(reset);
        if (stateRef.current) stateRef.current.shipId = playable;
        void saveProfile(storeRef.current, reset);
      }
    });
  }, []);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync('#070B14').catch(() => {});
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    return () => {
      ScreenOrientation.unlockAsync().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    return installWebGestureLock();
  }, []);

  useEffect(() => {
    // Unhandled, back closes the app, and the edge swipe is easy to make while steering.
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => backRef.current());
    return () => subscription.remove();
  }, []);

  // Gamepad and keyboard: steering, fire, power-ups, pause and menu focus.
  useGameInput({
    controls: controlsRef.current,
    context: () => gameInputContext(uiRef.current, campaignScreenRef.current, stateRef.current),
    pause: () => {
      returnRef.current = 'none';
      openUiRef.current('pause');
    },
    press: () => onPressRef.current(),
    leaveStory: () => { if (campaignScreenRef.current) backRef.current(); },
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const element = document.getElementById('alien-shooter-root');
    if (!element) return;
    return bindControls(
      element,
      controlsRef.current,
      () => {
        const state = stateRef.current;
        return { x: state?.shipX ?? 0, y: state?.shipY ?? 0 };
      },
      () => onPressRef.current(),
      () => uiRef.current !== 'none',
    );
  }, []);

  useEffect(() => {
    // Leaving mid-fight opens the pause menu, so the fight waits for a tap when the player comes back.
    const pauseIfPlaying = () => {
      if (!pausesOnLeave({ ui: uiRef.current, campaignScreen: campaignScreenRef.current, mode: stateRef.current?.mode })) return;
      returnRef.current = 'none';
      openUiRef.current('pause');
    };
    const onAppState = (next: string) => {
      // On the web, AppState can stay "background" after the tab is visible again and freeze the sim.
      if (Platform.OS === 'web') return;
      pausedRef.current = next !== 'active';
      if (next === 'active') void refreshDailyRef.current();
      if (next !== 'active') {
        controlsRef.current.clearTransient();
        pauseIfPlaying();
      }
    };
    const subscription = AppState.addEventListener('change', onAppState);
    const onVisibility = () => {
      pausedRef.current = document.hidden;
      controlsRef.current.clearTransient();
      if (document.hidden) pauseIfPlaying();
      else void refreshDailyRef.current();
    };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', onVisibility);
    return () => {
      subscription.remove();
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    let cancel = false;
    const store = storeRef.current;
    void (async () => {
      // A store that throws (blocked browser storage) must not leave a blank page: fall back to nothing saved.
      const loadAll = (kv: Kv) =>
        Promise.all([
        loadTutorial(kv),
        loadLayout(kv),
        loadRatingMemory(kv),
        loadAudio(kv),
        loadMessageSettings(kv),
        loadControlScheme(kv),
        loadProfile(kv),
        loadLaserHintSeen(kv),
        loadCampaign(kv),
        loadCheckpoint(kv),
        loadWaveClear(kv),
        ]);
      const [progress, saved, rating, audioSettings, messageSettings, savedScheme, savedProfile, laserSeen, campaignSaved, checkpointSaved] = await loadAll(store).catch(() => loadAll(EMPTY_KV));
      if (cancel) return;
      laserHintSeenRef.current = laserSeen;
      // A legacy checkpoint beyond stage one already proves the revelation was reached.
      const restoredCampaign = checkpointSaved?.kind === 'finale' && (checkpointSaved.wave ?? 1) > 1
        ? { ...campaignSaved, finale: true, veraRevealed: true as const } : campaignSaved;
      campaignRef.current = restoredCampaign;
      checkpointRef.current = checkpointSaved;
      setCheckpointText(checkpointSaved ? checkpointLabel(checkpointSaved, restoredCampaign.veraRevealed === true) : null);
      if (restoredCampaign !== campaignSaved) void saveCampaign(store, restoredCampaign);
      const playedBefore = !!checkpointSaved || campaignSaved.breakout || campaignSaved.finale || campaignSaved.cleared ||
        campaignSaved.sector > 0 || rating.deaths > 0 || savedProfile.bestScore > 0 || savedProfile.bestWave > 1 ||
        !!savedProfile.lastBossWave || savedProfile.scores.length > 0 || savedProfile.campaignScores.length > 0;
      tutorialRef.current = migrateTutorial(progress, playedBefore);
      if (!sameProgress(progress, tutorialRef.current)) void saveTutorial(store, tutorialRef.current);
      savedLayoutRef.current = saved;
      ratingRef.current = rating;
      // Load saved purchases before judging the saved ship, so an owned premium ship is not reset to Classic.
      await purchases.init(store);
      if (cancel) return;
      entitlementsRef.current = { owned: purchases.getState().owned, unlockAll: entitlementsRef.current.unlockAll };
      setEntitlements(entitlementsRef.current);
      const playable = playableShipId(savedProfile, entitlementsRef.current);
      const ready = playable === savedProfile.shipId ? savedProfile : { ...savedProfile, shipId: playable };
      profileRef.current = ready;
      setProfile(ready);
      if (playable !== savedProfile.shipId) void saveProfile(store, ready);
      if (stateRef.current) {
        stateRef.current.shipId = ready.shipId;
        stateRef.current.best = Math.max(stateRef.current.best, savedProfile.bestScore);
      }
      setAudioUi(audioSettings);
      setMessageUi(messageSettings);
      schemeRef.current = savedScheme;
      setScheme(savedScheme);
      controlsRef.current.setScheme(savedScheme);
      ratingLoadedRef.current = true;
      loadedRef.current = true;
      void refreshDailyRef.current();
    })();
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const { width, height } = playfieldRef.current;
      if (!stateRef.current && width > 0 && height > 0) {
        stateRef.current = createGame(width, height);
        if (Platform.OS === 'web' && localQaEnabled()) {
          stateRef.current.devStartScore = startScoreFromLocation(globalThis.location?.search ?? '');
        }
        stateRef.current.shipId = profileRef.current.shipId;
        stateRef.current.best = Math.max(stateRef.current.best, profileRef.current.bestScore);
      }
      const state = stateRef.current;
      const field = fieldRef.current;
      if (loadedRef.current && !hudLayoutRef.current && width > 0 && height > 0) {
        const next = mergeLayout(savedLayoutRef.current, field);
        hudLayoutRef.current = next;
        setLayout(next);
      }
      if (state && width > 0 && height > 0) {
        state.reducedEffects = systemReducedRef.current || messageRef.current.reducedEffects;
        if (state.width !== width || state.height !== height) {
          resizeGame(state, width, height);
          controlsRef.current.reanchor(state.shipX, state.shipY);
        }
        if (hudLayoutRef.current) {
          // Campaign uses this same layout and control scheme. It does not keep a second HUD.
          const count = Math.max(1, uiRef.current === 'editor' ? 3 : state.inventory.length);
          const clamped = clampLayout(hudLayoutRef.current, field, count);
          if (clamped.changed) {
            hudLayoutRef.current = clamped.layout;
            setLayout(clamped.layout);
            void saveLayout(storeRef.current, clamped.layout);
          }
        }
        const inventory = hudLayoutRef.current?.elements.find((element) => element.id === 'inventory');
        const slots =
          inventory && state.mode === 'playing' && uiRef.current === 'none'
            ? inventoryRects(inventory, field, state.inventory.length, 0)
            : [];
        controlsRef.current.setInventoryRects(slots);
        const gear = gearRect(field);
        // Every pointer reaches Controls as a point on the field, in game points, so these
        // rectangles are the field's own: no window margin and no scale to add.
        controlsRef.current.setChromeRects(uiRef.current === 'none' ? [gear] : []);
        controlsRef.current.setScheme(schemeRef.current);
        const playingUi = uiRef.current === 'none';
        const stick = hudLayoutRef.current?.elements.find((element) => element.id === 'joystick');
        const fire = hudLayoutRef.current?.elements.find((element) => element.id === 'fire');
        controlsRef.current.setActionRects(
          playingUi && schemeRef.current === 'joystick' && stick?.visible ? controlRect(stick, field) : null,
          playingUi && fire?.visible ? controlRect(fire, field) : null,
        );
        const laserOn = state.mode === 'playing' && state.laserTimer > 0 && playingUi;
        if (laserOn) {
          controlsRef.current.setLaserRect(laserStickRect(field, hudLayoutRef.current));
        } else {
          controlsRef.current.setLaserRect(null);
        }
        const shotsBefore = state.shotsFired;
        const ammoBefore = state.ammo;
        const inventoryBefore = state.inventory.length;
        const modeBefore = state.mode;
        const frozen = pausedRef.current || uiRef.current !== 'none';
        const storyQuiet = storyQuietRef.current;
        const control = controlsRef.current.frame();
        const triggerPulse = triggerPulseRef.current;
        triggerPulseRef.current = false;
        if (storyQuiet) {
          startRef.current = false;
          restartRef.current = null;
        } else if (!frozen) {
          const restarting = restartRef.current !== null && state.mode === 'over';
          step(
            state,
            {
              ...control,
              firing: control.firing || triggerPulse,
              moveActive: restarting ? false : control.moveActive,
              activateSlot: controlsRef.current.consumePower(),
              start: startRef.current,
              restart: restarting,
              restartButton: restartRef.current === 'button',
              restartDateKey: restarting && state.run.daily ? localDateKey(new Date()) : undefined,
            },
            dt,
          );
          startRef.current = false;
          restartRef.current = null;
          // Streak trail: looks only, so it is set outside the simulation step.
          state.trailId = trailRef.current;
          if (restarting) controlsRef.current.reanchor(state.shipX, state.shipY);
          if ((modeBefore === 'playing' && state.mode === 'over') || state.run.offer) controlsRef.current.clearTransient();
          if (state.mode === 'over' && state.campaignCleared && campaignScreenRef.current !== 'credits') {
            setCampaignScreen('credits');
          }
          if (state.runKind === 'campaign') {
            // What is saved is the furthest the pilot has been, not where this run happens to be:
            // replaying an earlier world must not lock the later ones again.
            const progress = mergeProgress(campaignRef.current, progressFromState(state));
            if (
              progress.sector !== campaignRef.current.sector ||
              progress.cleared !== campaignRef.current.cleared ||
              progress.breakout !== campaignRef.current.breakout ||
              progress.finale !== campaignRef.current.finale ||
              progress.belt !== campaignRef.current.belt ||
              progress.veraRevealed !== campaignRef.current.veraRevealed
            ) {
              campaignRef.current = progress;
              if (checkpointRef.current) setCheckpointText(checkpointLabel(checkpointRef.current, progress.veraRevealed === true));
              void saveCampaign(storeRef.current, progress);
            }
          }
          const mark = state.checkpoint;
          if (mark && mark !== checkpointRef.current) {
            checkpointRef.current = mark;
            setCheckpointText(checkpointLabel(mark, campaignRef.current.veraRevealed === true));
            void saveCheckpoint(storeRef.current, mark);
          }
          const aiming = state.laserTimer > 0;
          if (aiming && !laserWasOnRef.current && !laserHintSeenRef.current) {
            laserHintOnRef.current = true;
            laserHintTimeRef.current = 0;
          }
          if (!aiming) laserHintOnRef.current = false;
          if (laserHintOnRef.current && aiming) {
            laserHintTimeRef.current += dt;
            const moved = Math.hypot(control.laserAimX, control.laserAimY) > LASER_AIM_RADIUS * 0.2;
            if (laserHintTimeRef.current >= LASER_HINT_SECONDS || (control.laserAimActive && moved)) {
              laserHintOnRef.current = false;
              laserHintSeenRef.current = true;
              void saveLaserHintSeen(storeRef.current);
            }
          }
          laserWasOnRef.current = aiming;
        } else {
          controlsRef.current.consumePower();
        }
        if (controlsRef.current.consumeChrome()) openUiRef.current('settings');
        if (ratingLoadedRef.current && !frozen && state.cues.shipHit > audioPrev.current.cues.shipHit) {
          try {
            pulseHaptic(audioRef.current.vibrate);
          } catch {
            // Haptics never gate the simulation.
          }
        }
        if (loadedRef.current && regularEndless(state) && state.boss && profileRef.current.lastBossWave !== state.wave) {
          const next = { ...profileRef.current, lastBossWave: state.wave };
          profileRef.current = next;
          setProfile(next);
          void saveProfile(storeRef.current, next);
        }
        const ended = ratingLoadedRef.current && !frozen && modeBefore !== 'over' && state.mode === 'over' ? finishedRun(state, Date.now()) : null;
        if (ended) {
          const now = ended.at;
          fileRunRef.current(ended, !state.campaignCleared);
          const next = recordDeath(ratingRef.current);
          if (shouldAskForRating(next, now)) {
            next.lastAskedAt = now;
            setRatingOffer(true);
          }
          ratingRef.current = next;
          void saveRatingMemory(storeRef.current, next);
        }
        // All modes share one automatic tutorial. Only ordinary Endless may add teaching drops;
        // other modes display hints against actual movement, shots and pickups.
        const blockedTutorial = !!(state.commsText && state.commsHold) || !!state.levelNext || !!state.run.offer;
        const tutorial = advanceFirstRunTutorial(tutorialRef.current, sessionRef.current, {
          mode: state.mode,
          dt,
          shipX: state.shipX,
          shipY: state.shipY,
          moveInput: !frozen && (control.moveActive || control.keyX !== 0 || control.keyY !== 0 || control.stickX !== 0 || control.stickY !== 0),
          shotsFired: state.shotsFired,
          shotsBefore,
          ammo: state.ammo,
          ammoBefore,
          inventory: state.inventory.length,
          inventoryBefore,
          frozen: frozen || storyQuiet,
          skip: blockedTutorial,
          freeAmmo: state.runKind === 'endless' && state.run.rules.ammo === 'free',
        });
        let session = tutorial.session;
        const training = session.inRun && regularEndless(state) && !frozen && !blockedTutorial && !storyQuiet;
        if (training) alignOpeningTarget(state, tutorialRef.current);
        if (training && !frozen && state.mode === 'playing' && tutorial.cue === 'ammo') {
          session = { ...session, ammoDropId: ensureTutorialDrop(state, 'ammo', session.ammoDropId) };
        }
        if (training && !frozen && state.mode === 'playing' && tutorial.cue === 'pickup' && session.powerDropWait >= TUTORIAL_POWER_DELAY) {
          session = { ...session, powerDropId: ensureTutorialDrop(state, 'power', session.powerDropId) };
        }
        sessionRef.current = session;
        // Enemy guns wait until a first-run pilot has moved and fired. Read by the next frame's step.
        state.ceasefire = holdsEnemyFire(tutorial.progress, session);
        if (!sameProgress(tutorialRef.current, tutorial.progress)) {
          tutorialRef.current = tutorial.progress;
          void saveTutorial(storeRef.current, tutorial.progress);
        }
        const visibleCue = !training && (tutorial.cue === 'ammo' || tutorial.cue === 'pickup') &&
          !tutorialGuide(state, tutorial.cue) ? null : tutorial.cue;
        if (cueRef.current !== visibleCue) {
          cueRef.current = visibleCue;
          setCue(visibleCue);
        }
        if (state.commsText !== commsClock.current.text) {
          commsClock.current = { text: state.commsText, age: 0 };
        } else if (!frozen && !storyQuiet && state.commsText && (!messageRef.current.keep || !state.commsHold) && state.mode === 'playing') {
          // Barks play over live action, so they always time out, even with "keep messages" on.
          commsClock.current.age += Math.min(0.1, dt);
          if (commsClock.current.age >= messageSeconds(state.commsText, messageRef.current.speed)) {
            advanceComms(state);
            commsClock.current = { text: state.commsText, age: 0 };
          }
        }
        // Music routing is shared across the web and native players.
        try {
          // Read saved audio preferences before any cue can start on an early gesture.
          if (loadedRef.current) syncAudio(state, audioPrev.current, frozen, storyQuiet, storyQuiet && campaignScreenRef.current !== 'credits');
          const soundPrompt = Platform.OS === 'web' && loadedRef.current && state.mode === 'ready' &&
            uiRef.current === 'none' && campaignScreenRef.current === null && !pausedRef.current && audio.musicNeedsGesture();
          if (soundPrompt !== menuSoundPromptRef.current) {
            menuSoundPromptRef.current = soundPrompt;
            setMenuSoundPrompt(soundPrompt);
          }
        } catch {
          // A sound failure must not stop the frame, or the fire button dies with it.
        }
        // BEST on the card is the best on this run's own board, not one number shared by every mode.
        if (loadedRef.current) state.best = shownBest(state, profileRef.current, boardsRef.current);
        canvasRef.current?.draw(state);
        pickupsRef.current?.sync(state);
        const guide = tutorialGuide(state, visibleCue);
        publishHud(
          state,
          hudRef,
          setHud,
          fineRef.current,
          schemeRef.current,
          control.stickX,
          control.stickY,
          control.firing,
          control.laserAimX,
          control.laserAimY,
          laserHintOnRef.current && state.laserTimer > 0,
          state.shipId,
          guide,
        );
        publishDebug(state, controlsRef.current, {
        openSettings: () => openUiRef.current('settings'),
        openEditor: () => openUiRef.current('editor'),
        closeUi: () => openUiRef.current('none'),
        setTutorial: (progress) => {
          tutorialRef.current = progress;
          sessionRef.current = {
            ...freshSession(),
            inRun: state.mode === 'playing',
            anchorX: state.shipX,
            anchorY: state.shipY,
          };
        },
        cue: () => cueRef.current,
        ui: () => uiRef.current,
        offerRating: () => offerRatingRef.current(),
        openPause: () => openUiRef.current('pause'),
        openScores: () => openUiRef.current('scores'),
        openShips: () => openUiRef.current('ships'),
      });
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  // Safe areas are measured from the window's edge, in screen points. Inside a scaled field they
  // are smaller, and the part that falls on a bar above or below the field costs it nothing.
  const top = stageInset(Math.max(insets.top, browserInsets.top), view.top, view.scale, 14);
  const bottom = stageInset(Math.max(insets.bottom, browserInsets.bottom), view.top, view.scale, 14);
  bottomRef.current = bottom;
  topRef.current = top;
  fieldRef.current = { width: playfield.width, height: playfield.height, top, bottom };
  const field = fieldRef.current;

  openUiRef.current = (next) => {
    uiRef.current = next;
    setUi(next);
    if (next !== 'none') {
      controlsRef.current.clearTransient();
      triggerPulseRef.current = false;
    }
  };
  const openUi = (next: UiMode, back?: UiMode) => {
    if (back !== undefined) returnRef.current = back;
    openUiRef.current(next);
  };
  offerRatingRef.current = () => setRatingOffer(true);

  // Android back button and the edge swipe that stands in for it. Returns true when handled.
  backRef.current = () => {
    const action = backAction({
      ui: uiRef.current,
      campaignScreen: campaignScreenRef.current,
      mode: stateRef.current?.mode,
      returnTo: returnRef.current,
      feedbackBack: feedbackBackRef.current,
    });
    if (action.kind === 'exit') return false;
    if (action.kind === 'closeStory') {
      controlsRef.current.clearTransient();
      triggerPulseRef.current = false;
      setCampaignScreen(null);
    } else if (action.kind === 'endCredits' || action.kind === 'menu') {
      const current = stateRef.current;
      if (current) quitToMenu(current);
      controlsRef.current.clearTransient();
      audio.rest();
      setRatingOffer(false);
      setCampaignScreen(null);
    } else if (action.kind === 'pause') {
      returnRef.current = 'none';
      openUiRef.current('pause');
    } else {
      // The editors hand back to Options and keep its own way out; every other panel uses its return target once.
      if (uiRef.current !== 'editor' && uiRef.current !== 'buttons') returnRef.current = 'none';
      openUiRef.current(action.to);
    }
    return true;
  };

  const answerRating = (choice: 'rate' | 'later' | 'never') => {
    const next = rememberRatingChoice(choice, Date.now(), ratingRef.current.deaths);
    ratingRef.current = next;
    void saveRatingMemory(storeRef.current, next);
    setRatingOffer(false);
    if (choice === 'rate') {
      feedbackBackRef.current = 'none';
      openUiRef.current('feedback');
    }
  };

  const commitLayout = (next: HudLayout, persist: boolean) => {
    hudLayoutRef.current = next;
    setLayout(next);
    if (persist) void saveLayout(storeRef.current, next);
  };

  const inventoryCount = Math.max(3, stateRef.current?.inventory.length ?? 0);
  const storyQuiet = campaignScreen === 'intro' || campaignScreen === 'transmission' || campaignScreen === 'prologue' || campaignScreen === 'credits';
  storyQuietRef.current = storyQuiet;
  const reducedEffects = messageUi.reducedEffects || systemReduceEffects;
  const launchBreakout = () => {
    controlsRef.current.clearTransient();
    triggerPulseRef.current = false;
    startRef.current = false;
    restartRef.current = null;
    const current = stateRef.current;
    if (current) beginBreakout(current);
    setCampaignScreen(null);
  };

  return (
    <View
      nativeID="alien-shooter-root"
      collapsable={false}
      accessibilityLabel="Azhurel. Drag to move. Hold the fire button to shoot."
      style={[styles.root, webTouch as object]}
    >
      {Platform.OS !== 'web' && hud.mode === 'playing' && !hud.run.offer && !storyQuiet && ui === 'none' ? (
        <View
          collapsable={false}
          style={StyleSheet.absoluteFill}
          {...nativeTouchProps(controlsRef, stateRef, uiRef, () => onPressRef.current(), viewRef)}
        />
      ) : null}
      <StageContext.Provider value={stage}>
      <View pointerEvents="box-none" style={[{ width: stage.width * stage.scale, height: stage.height * stage.scale }, barred ? styles.clipped : null, webTouch as object]}>
        {storyQuiet ? null : (
          <View pointerEvents="none" style={[styles.playfield, webTouch as object]}>
            <GameCanvas ref={canvasRef} width={stage.width} height={stage.height} scale={stage.scale} />
          </View>
        )}
        {/* Everything above the canvas is laid out in game points and scaled as one piece. */}
        <View nativeID="alien-shooter-field" collapsable={false} pointerEvents="box-none" style={[fieldBox(stage), webTouch as object]}>
        {storyQuiet ? null : (
          <View pointerEvents="none" style={[styles.playfield, webTouch as object]}>
            <ArenaPickups ref={pickupsRef} />
          </View>
        )}
        {layout && !storyQuiet ? (
          <Overlay
            model={hud}
            layout={layout}
            field={field}
            finePointer={finePointer}
            cue={cue}
            ui={ui}
            selected={selected}
            onOpenSettings={() => openUi('settings', ui === 'pause' ? 'pause' : 'none')}
            onCloseUi={() => {
              const back = ui === 'feedback' ? feedbackBackRef.current : returnRef.current;
              returnRef.current = 'none';
              openUiRef.current(back);
            }}
            onReplayTutorial={() => {
              tutorialRef.current = replayTutorial();
              sessionRef.current = freshSession();
              cueRef.current = null;
              setCue(null);
              void saveTutorial(storeRef.current, tutorialRef.current);
              openUiRef.current('none');
            }}
            onOpenFeedback={() => {
              feedbackBackRef.current = uiRef.current === 'none' ? 'none' : 'settings';
              openUiRef.current('feedback');
            }}
            ratingOffer={ratingOffer}
            onRate={() => answerRating('rate')}
            onLater={() => answerRating('later')}
            onNever={() => answerRating('never')}
            audio={audioUi}
            menuSoundPrompt={menuSoundPrompt}
            onEnableMenuSound={() => {
              // This is a sound-only user action, not a menu selection or game start.
              if (Platform.OS !== 'web' || stateRef.current?.mode !== 'ready' || uiRef.current !== 'none') return;
              audio.tickMusic(stateRef.current.shipId, false, 'title');
              audio.unlock();
            }}
            onAudio={(patch) => {
              const next = { ...audioUi, ...patch };
              setAudioUi(next);
              void saveAudio(storeRef.current, next);
            }}
            messages={messageUi}
            onMessages={(patch) => {
              const next = { ...messageUi, ...patch };
              setMessageUi(next);
              void saveMessageSettings(storeRef.current, next);
            }}
            scheme={scheme}
            onScheme={(next) => {
              schemeRef.current = next;
              setScheme(next);
              controlsRef.current.setScheme(next);
              controlsRef.current.clearTransient();
              void saveControlScheme(storeRef.current, next);
            }}
            onEditHud={() => openUiRef.current('editor')}
            onEditButtons={() => openUiRef.current('buttons')}
            onResetButtons={() => {
              if (!hudLayoutRef.current) return;
              commitLayout(resetButtonLayout(hudLayoutRef.current, field), true);
            }}
            onDoneEditing={() => openUiRef.current('settings')}
            onSelect={setSelected}
            onPlace={(id, x, y) => {
              if (!hudLayoutRef.current) return;
              commitLayout(placeElement(hudLayoutRef.current, id, x, y, field, inventoryCount), false);
            }}
            onPlaceEnd={() => {
              if (hudLayoutRef.current) void saveLayout(storeRef.current, hudLayoutRef.current);
            }}
            onPatch={(id, patch) => {
              if (!hudLayoutRef.current) return;
              commitLayout(patchElement(hudLayoutRef.current, id, patch, field, inventoryCount), true);
            }}
            onResetLayout={() => commitLayout(defaultLayout(field), true)}
            profile={profile}
            entitlements={entitlements}
            onChooseUpgrade={(index) => {
              const current = stateRef.current;
              if (current) chooseUpgrade(current, index);
              controlsRef.current.clearTransient();
            }}
            daily={daily}
            onTrail={(choice: TrailChoice) => {
              void streakStoreRef.current?.setTrail(choice).then(() => refreshDailyRef.current());
            }}
            onOpenDaily={() => {
              void refreshDailyRef.current();
              openUi('daily', 'none');
            }}
            onPlayDaily={() => {
              const current = stateRef.current;
              if (current) prepareEndless(current, { daily: true, dateKey: localDateKey(new Date()) });
              openUi('none');
              startRef.current = true;
              if (Platform.OS === 'web') {
                try {
                  audio.unlock();
                } catch {
                  // Starting the audio context must not block Play.
                }
              }
            }}
            onPractice={() => {
              const current = stateRef.current;
              const wave = profileRef.current.lastBossWave;
              if (!current || !wave || current.mode === 'playing' || !startBossPractice(current, wave)) return;
              startRef.current = false;
              restartRef.current = null;
              controlsRef.current.clearTransient();
              controlsRef.current.reanchor(current.shipX, current.shipY);
              setRatingOffer(false);
              openUi('none');
              if (Platform.OS === 'web') audio.unlock();
            }}
            onPlay={() => {
              const current = stateRef.current;
              if (current) prepareEndless(current, { daily: false });
              startRef.current = true;
              if (Platform.OS === 'web') {
                try {
                  audio.unlock();
                } catch {
                  // Starting the audio context must not block Play.
                }
              }
            }}
            onCampaign={() => {
              const current = stateRef.current;
              if (!current) return;
              const search = Platform.OS === 'web' && localQaEnabled() ? (globalThis.location?.search ?? '') : '';
              const jump = devSectorFromLocation(search);
              if (jump === 'finale') beginFinale(current);
              else if (jump === 'ending' || jump === 'credits') {
                beginEnding(current);
                setCampaignScreen('credits');
              }
              else if (jump === 'breakout') beginBreakout(current);
              else if (jump === 'asteroids') beginShatter(current, campaignRef.current.sector);
              else if (typeof jump === 'number') beginCampaign(current, jump);
              else if (TEST_BUILD_UNLOCK_CAMPAIGN || checkpointRef.current || campaignRef.current.breakout || campaignDev || entitlementsRef.current.unlockAll) setCampaignScreen('select');
              else setCampaignScreen('intro');
              if (Platform.OS === 'web') {
                try {
                  audio.unlock();
                } catch {
                  // Starting the audio context must not block Campaign.
                }
              }
            }}
            onAdvanceComms={() => {
              const current = stateRef.current;
              if (current && uiRef.current === 'none' && !pausedRef.current) advanceComms(current);
            }}
            campaignUnlocked={TEST_BUILD_UNLOCK_CAMPAIGN || campaignIsOpen(profile.bestScore, campaignDev || entitlements.unlockAll)}
            testMode={testMode}
            onPause={() => openUi('pause', 'none')}
            onResume={() => openUi('none')}
            onQuit={() => {
              const current = stateRef.current;
              if (current) {
                // Leaving from the pause menu keeps what the run earned: it is filed as if it had ended here.
                const left = loadedRef.current ? quitRun(current, Date.now()) : null;
                if (left) fileRunRef.current(left, false);
                quitToMenu(current);
              }
              sessionRef.current = freshSession();
              controlsRef.current.clearTransient();
              audio.rest();
              openUi('none');
            }}
            onRestart={() => {
              restartRef.current = 'button';
            }}
            onRetry={() => {
              const current = stateRef.current;
              const saved = checkpointRef.current;
              if (current && saved) {
                controlsRef.current.clearTransient();
                restartFromCheckpoint(current, saved);
                controlsRef.current.reanchor(current.shipX, current.shipY);
              }
              else restartRef.current = 'button';
            }}
            onMenu={() => {
              const current = stateRef.current;
              if (current) quitToMenu(current);
              controlsRef.current.clearTransient();
              audio.rest();
              setRatingOffer(false);
            }}
            onOpenScores={() => openUi('scores', ui === 'pause' ? 'pause' : 'none')}
            onOpenShips={() => openUi('ships', 'none')}
            onOpenPrivacy={() => openUi('privacy', 'none')}
            closeLabel={returnRef.current === 'pause' ? 'Back' : hud.mode === 'playing' ? 'Resume' : 'Close'}
            onSelectShip={(id) => {
              const next = selectShip(profileRef.current, id, entitlementsRef.current);
              profileRef.current = next;
              setProfile(next);
              if (stateRef.current) stateRef.current.shipId = next.shipId;
              void saveProfile(storeRef.current, next);
            }}
          />
        ) : null}
        {campaignScreen === 'credits' ? (
          <CreditsScreen
            shipId={profile.shipId}
            onDone={() => {
              const current = stateRef.current;
              if (current) quitToMenu(current);
              controlsRef.current.clearTransient();
              audio.rest();
              setCampaignScreen(null);
            }}
          />
        ) : null}
        {campaignScreen === 'intro' ? <IntroScreen onDone={() => setCampaignScreen('transmission')} onSkip={launchBreakout} speed={messageUi.speed} reduced={reducedEffects} /> : null}
        {campaignScreen === 'transmission' ? <TransmissionScreen onDone={() => setCampaignScreen('prologue')} reduced={reducedEffects} /> : null}
        {campaignScreen === 'prologue' ? <PrologueScreen onDone={launchBreakout} speed={messageUi.speed} reduced={reducedEffects} /> : null}
        {campaignScreen === 'select' ? (
          <SectorSelect
            unlockedThrough={TEST_BUILD_UNLOCK_CAMPAIGN ? CAMPAIGN_SECTORS.length - 1 : campaignRef.current.sector}
            breakout={TEST_BUILD_UNLOCK_CAMPAIGN || campaignRef.current.breakout}
            belt={TEST_BUILD_UNLOCK_CAMPAIGN || campaignRef.current.belt}
            finale={TEST_BUILD_UNLOCK_CAMPAIGN || campaignRef.current.finale || entitlements.unlockAll}
            veraRevealed={campaignRef.current.veraRevealed === true}
            all={entitlements.unlockAll}
            checkpoint={checkpointText}
            onContinue={() => {
              const current = stateRef.current;
              const saved = checkpointRef.current;
              if (current && saved) {
                controlsRef.current.clearTransient();
                restartFromCheckpoint(current, saved);
                controlsRef.current.reanchor(current.shipX, current.shipY);
              }
              setCampaignScreen(null);
            }}
            onNewCampaign={() => {
              checkpointRef.current = null;
              setCheckpointText(null);
              const current = stateRef.current;
              if (current) current.checkpoint = null;
              void clearCheckpoint(storeRef.current);
              setCampaignScreen('intro');
            }}
            onBelt={() => {
              const current = stateRef.current;
              if (current) beginShatter(current, campaignRef.current.sector);
              setCampaignScreen(null);
            }}
            onBreakout={() => {
              const current = stateRef.current;
              if (current) beginBreakout(current);
              setCampaignScreen(null);
            }}
            onSector={(index) => {
              const current = stateRef.current;
              if (current) beginCampaign(current, index);
              setCampaignScreen(null);
            }}
            onFinale={() => {
              const current = stateRef.current;
              if (current) beginFinale(current);
              setCampaignScreen(null);
            }}
            onClose={() => setCampaignScreen(null)}
          />
        ) : null}
        {saveWarning && (hud.mode !== 'playing' || ui !== 'none') && !storyQuiet ? <View pointerEvents="none" style={styles.saveWarning}>
          <Text accessibilityRole="alert" style={{color: '#FFE8B3', fontSize: 12, textAlign: 'center'}}>Device storage unavailable. New progress or settings may not save.</Text>
        </View> : null}
        {storyQuiet ? null : <ControlHints showPlayHints={cue !== null} context={(gameInputContext(ui, campaignScreen, { mode: hud.mode, run: { offer: hud.run.offer } }) === 'play' ? 'play' : 'menu')} canBack={ui !== 'none' || campaignScreen === 'select'} field={field} />}
        </View>
      </View>
      </StageContext.Provider>
    </View>
  );
}

/**
 * The box that holds the HUD, the menus and the story screens. It is laid out at the field's own
 * size in game points. On a scaled stage it is drawn larger about its center, and placed so the
 * drawn box covers the stage exactly. At scale 1 it is an ordinary box, as it always was.
 */
function fieldBox(stage: Stage): ViewStyle {
  if (stage.scale === 1) return { width: stage.width, height: stage.height };
  return {
    position: 'absolute',
    left: (stage.width * stage.scale - stage.width) / 2,
    top: (stage.height * stage.scale - stage.height) / 2,
    width: stage.width,
    height: stage.height,
    transform: [{ scale: stage.scale }],
  };
}

function controlRect(element: HudElement, field: Field) {
  const bounds = elementBounds(element, field, 1);
  return { x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h };
}

const webTouch =
  Platform.OS === 'web'
    ? ({
        touchAction: 'none',
        userSelect: 'none',
      } as const)
    : null;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#070B14',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  playfield: {
    ...StyleSheet.absoluteFill,
  },
  clipped: {
    overflow: 'hidden',
  },
  saveWarning: {
    position: 'absolute', left: 10, right: 10, bottom: 8, zIndex: 45,
    borderRadius: 8, backgroundColor: 'rgba(43,28,10,0.96)', padding: 8,
  },
});
