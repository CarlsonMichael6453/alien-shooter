import { bossName } from '../game/bossNames';
import { CAMPAIGN_SECTORS } from '../game/campaign';
import { SHATTER, STORY } from '../game/story';
import { sectorTheme } from '../game/sectors';
import type { GameState } from '../game/types';
import type { ControlScheme } from './controlsMode';
import type { HudModel, RunHud } from './Hud';
import { levelLabel, ownedLabels } from '../game/runUpgrades';
import { streakMultiplier, streakProgress } from '../game/streak';

export function publishHud(
  state: GameState,
  hudRef: { current: HudModel },
  setHud: (model: HudModel) => void,
  finePointer: boolean,
  scheme: ControlScheme,
  stickX: number,
  stickY: number,
  fireHeld: boolean,
  laserAimX: number,
  laserAimY: number,
  laserHint: boolean,
  shipId: string,
  guide: { x: number; y: number } | null,
): void {
  const powerOn =
    state.rapidTimer > 0 ||
    state.laserTimer > 0 ||
    state.wingmanTimer > 0 ||
    state.missileLeft > 0 ||
    state.missiles.some((missile) => !missile.earned) ||
    state.bomb != null ||
    state.blast != null;
  const sectorName =
    state.runKind === 'campaign'
      ? state.campaignStage === 'breakout' || state.breakoutBoss
        ? 'Breakout'
        : state.campaignStage === 'shatter'
          ? SHATTER.name
        : state.campaignStage === 'finale'
          ? STORY.vera
          : (CAMPAIGN_SECTORS[state.campaignSector]?.name ?? 'Campaign')
      : (CAMPAIGN_SECTORS[state.campaignSector]?.name ?? 'Endless');
  const story = state.introTimer > 0 || state.campaignCleared ? state.introText : '';
  // The "<level> complete" banner shows once the end-of-level lines are done.
  const levelDone = state.levelNext && !state.commsText && !state.veraLeaving ? state.levelDone : '';
  const bossLabel = bossName(state);
  // A line can ask for a face (the betrayal keeps her human face until she says what she is).
  const veraForm =
    state.commsText && state.commsForm >= 0
      ? state.commsForm
      : state.runKind === 'campaign' && state.campaignStage === 'finale'
        ? Math.max(1, state.finaleStage)
        : 0;
  const commsBark = !!state.commsText && !state.commsHold;
  const hint =
    state.mode !== 'playing'
      ? null
      : state.ammo <= 0
        ? 'Out of ammo — fly into a box'
            : state.laserTimer > 0 && finePointer
              ? 'Point the mouse to aim the laser'
              : state.runKind !== 'campaign' && state.shotsFired === 0 && state.time < 8
            ? finePointer
              ? 'Hold Space or the fire button'
              : 'Hold the fire button'
            : null;
  const run = state.run;
  const endless = state.runKind === 'endless';
  const runHud: RunHud = {
    daily: endless && run.daily,
    practice: !endless || !run.practice ? null : state.mode !== 'over' ? 'playing' : run.bosses ? 'won' : 'lost',
    dateKey: run.dateKey,
    loop: run.loop,
    streak: endless ? run.streak : 0,
    multiplier: endless ? streakMultiplier(run.streak) : 1,
    progress: endless ? Math.round(streakProgress(run.streak) * 20) / 20 : 0,
    bestMultiplier: run.bestMultiplier,
    offer: endless && run.offer ? run.offer.slice() : null,
    offerLevels: endless && run.offer ? run.offer.map((id) => levelLabel(run.upgrades, id)) : [],
    banner: endless && run.banner > 0,
    bannerKicker: run.bannerKicker,
    bannerTitle: run.bannerTitle,
    bannerText: run.bannerText,
    owned: endless ? ownedLabels(run.upgrades) : [],
  };
  const timers = [state.rapidTimer, state.laserTimer, state.wingmanTimer, state.warpTimer, state.missileLeft].filter((value) => value > 0).length;
  const prev = hudRef.current;
  if (
    prev.timers === timers &&
    JSON.stringify(prev.run) === JSON.stringify(runHud) &&
    prev.mode === state.mode &&
    prev.score === state.score &&
    prev.lives === state.lives &&
    prev.best === state.best &&
    prev.ammo === state.ammo &&
    prev.inventory.join() === state.inventory.join() &&
    prev.powerOn === powerOn &&
    prev.hint === hint &&
    Math.abs(prev.rapidTimer - state.rapidTimer) < 0.05 &&
    Math.abs(prev.laserTimer - state.laserTimer) < 0.05 &&
    Math.abs(prev.wingmanTimer - state.wingmanTimer) < 0.05 &&
    Math.abs(prev.warpTimer - state.warpTimer) < 0.05 &&
    prev.missileLeft === state.missileLeft &&
    prev.wave === state.wave &&
    Math.abs(prev.sectorBanner - state.sectorBanner) < 0.05 &&
    Math.abs(prev.upgradeFlash - state.upgradeFlash) < 0.05 &&
    prev.sectorName === sectorName &&
    prev.story === story &&
    prev.commsName === state.commsName &&
    prev.commsText === state.commsText &&
    prev.commsMood === state.commsMood &&
    prev.veraForm === veraForm &&
    prev.commsBark === commsBark &&
    prev.commsPortrait === state.commsPortrait &&
    prev.levelDone === levelDone &&
    prev.bossName === bossLabel &&
    prev.bossHp === (state.boss?.hp ?? 0) &&
    Math.abs(prev.stickX - stickX) < 0.02 &&
    Math.abs(prev.stickY - stickY) < 0.02 &&
    prev.fireHeld === fireHeld &&
    Math.abs(prev.laserAimX - laserAimX) < 1 &&
    Math.abs(prev.laserAimY - laserAimY) < 1 &&
    prev.laserHint === laserHint &&
    prev.shipId === shipId &&
    prev.endless === (state.runKind === 'endless') &&
    prev.campaign === (state.runKind === 'campaign' && !state.campaignCleared) &&
    prev.guideOn === (guide != null) &&
    Math.abs(prev.guideX - (guide?.x ?? 0)) < 2 &&
    Math.abs(prev.guideY - (guide?.y ?? 0)) < 2
  ) {
    return;
  }
  const next = {
    mode: state.mode,
    score: state.score,
    lives: state.lives,
    best: state.best,
    ammo: state.ammo,
    inventory: state.inventory.slice(),
    powerOn,
    rapidTimer: state.rapidTimer,
    laserTimer: state.laserTimer,
    hint,
    sectorName,
    story,
    commsName: state.commsName,
    commsText: state.commsText,
    commsMood: state.commsMood,
    veraForm,
    commsBark,
    commsPortrait: state.commsPortrait,
    levelDone,
    bossName: bossLabel,
    sectorBanner: state.sectorBanner,
    upgradeFlash: state.upgradeFlash,
    bossHp: state.campaignStage === 'shatter' && state.shatterPhase === 'giant' ? 0 : (state.boss?.hp ?? 0),
    bossMax: state.campaignStage === 'shatter' && state.shatterPhase === 'giant' ? 0 : (state.boss?.maxHp ?? 0),
    wingmanTimer: state.wingmanTimer,
    warpTimer: state.warpTimer,
    missileLeft: state.missileLeft,
    wave: state.wave,
    stickX,
    stickY,
    fireHeld,
    laserAimX,
    laserAimY,
    laserHint,
    shipId,
    endless: state.runKind === 'endless',
    campaign: state.runKind === 'campaign' && !state.campaignCleared,
    guideOn: guide != null,
    guideX: guide?.x ?? 0,
    guideY: guide?.y ?? 0,
    run: runHud,
    timers,
  };
  hudRef.current = next;
  setHud(next);
}




