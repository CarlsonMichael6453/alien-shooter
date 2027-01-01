import { audio } from '../audio/engine';
import { lowAmmoCrossed } from '../audio/effects';
import { TITLE_ID } from '../audio/songs';
import { musicWorld } from '../audio/worldThemes';
import type { MusicPlace } from '../audio/audioApi';
import { freshCues, type GameState, type SoundCues } from '../game/types';

/** What syncAudio saw on the last frame. */
export interface AudioPrev {
  primed: boolean;
  shots: number;
  lives: number;
  ammo: number;
  boss: boolean;
  shield: number;
  wing: number;
  warp: number;
  rapid: number;
  laser: number;
  enemyShots: number;
  missileLeft: number;
  booms: number;
  cues: SoundCues;
  musicBoss: boolean;
  musicPlace: MusicPlace;
}

export function freshAudioPrev(): AudioPrev {
  return {
    primed: false,
    shots: 0,
    lives: 3,
    ammo: 0,
    boss: false,
    shield: 0,
    wing: 0,
    warp: 0,
    rapid: 0,
    laser: 0,
    enemyShots: 0,
    missileLeft: 0,
    booms: 0,
    cues: freshCues(),
    musicBoss: false,
    musicPlace: TITLE_ID,
  };
}

/** Seconds after the last hit's crunch before the game-over line plays. */
export const GAME_OVER_DELAY = 0.55;

function remember(state: GameState, prev: AudioPrev): void {
  prev.primed = true;
  prev.shots = state.shotsFired;
  prev.lives = state.lives;
  prev.ammo = state.ammo;
  prev.boss = state.boss != null;
  prev.shield = state.shieldHits;
  prev.wing = state.wingmanTimer;
  prev.warp = state.warpTimer;
  prev.rapid = state.rapidTimer;
  prev.laser = state.laserTimer;
  prev.enemyShots = state.enemyBullets.length;
  prev.missileLeft = state.missileLeft;
  prev.booms = state.bossFx?.booms ?? 0;
  prev.cues = { ...state.cues };
}

/**
 * Turns this frame's changes into sounds and keeps the music going. The simulation counts
 * what happened (GameState.cues); one sound plays per count that went up, so a ship that
 * drifts off the bottom is silent and only a caught pickup plays the pickup sound.
 */
export function syncAudio(state: GameState, prev: AudioPrev, paused: boolean, quiet = false, openingStory = false): void {
  if (quiet) {
    audio.syncLaser(false, true);
    remember(state, prev);
    if (openingStory) {
      if (paused) audio.pauseMusic();
      else audio.tickMusic(state.shipId, false, 'prologue');
    }
    return;
  }
  const beam = state.mode === 'playing' && state.laserTimer > 0;
  audio.syncLaser(beam, paused);
  if (prev.primed) {
    const cues = state.cues;
    const rose = (key: keyof SoundCues) => cues[key] > prev.cues[key];
    if (state.shotsFired > prev.shots) audio.shoot(state.shipId);
    if (rose('chip')) audio.effect('chip');
    if (rose('pop')) audio.effect('enemyPop');
    if (rose('boom')) audio.effect('enemyBoom');
    if (rose('shipHit')) audio.effect('shipHit');
    if (rose('shieldHit')) audio.effect('shieldHit');
    if (rose('gameOver')) audio.effect('gameOver', { delay: GAME_OVER_DELAY });
    if (rose('bombLaunch')) audio.effect('bombLaunch');
    if (rose('bombTick')) audio.effect('bombTick', { variant: Math.max(0, (state.bomb?.ticks ?? 3) - 1) });
    if (rose('bombBurst')) audio.effect('bombBurst');
    if (rose('ammoPickup')) audio.effect('ammoPickup');
    if (rose('powerPickup')) audio.pickup();
    if (rose('dryFire')) audio.effect('dryFire');
    if (rose('waveClear')) audio.effect('waveClear');
    if (state.mode === 'playing' && lowAmmoCrossed(prev.ammo, state.ammo)) audio.effect('lowAmmo');
    if (state.boss && !prev.boss) audio.bossIntro();
    if (!state.boss && prev.boss) {
      audio.bossWin();
      if (state.bossFx) audio.bossDown();
    }
    // Each chained blast of a boss kill.
    const booms = state.bossFx?.booms ?? 0;
    if (booms > prev.booms && booms > 1) audio.explosion();
    if (state.enemyBullets.length > prev.enemyShots + 2) audio.bossAttack();
    if (state.shieldHits > 0 && prev.shield === 0) audio.power('shield', state.shipId);
    if (state.wingmanTimer > 0 && prev.wing === 0) audio.power('wingman', state.shipId);
    if (state.warpTimer > 0 && prev.warp === 0) audio.power('warp', state.shipId);
    if (state.rapidTimer > 0 && prev.rapid === 0) audio.power('rapid', state.shipId);
    if (state.laserTimer > 0 && prev.laser === 0) audio.power('laser', state.shipId);
    if (state.missileLeft > 0 && prev.missileLeft === 0) audio.power('missiles', state.shipId);
  }
  remember(state, prev);
  if (state.mode === 'over' || (state.mode === 'playing' && paused)) audio.pauseMusic();
  else if (state.mode === 'playing') {
    const afterBoss = !state.boss && prev.musicBoss && (!!state.bossFx || !!state.levelDone || !!state.levelNext || state.veraLeaving || (!!state.commsText && state.commsHold));
    if (!afterBoss) {
      prev.musicBoss = state.boss != null;
      prev.musicPlace = musicWorld(state);
    }
    audio.tickMusic(state.shipId, prev.musicBoss, prev.musicPlace);
  } else if (state.mode === 'ready') {
    prev.musicBoss = false;
    prev.musicPlace = TITLE_ID;
    audio.tickMusic(state.shipId, false, TITLE_ID);
  }
}
