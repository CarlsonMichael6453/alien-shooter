/**
 * iOS and Android sound. React Native has no WebAudio, so the synth in arcade.ts cannot run
 * here. Play the imported score and the offline-rendered effects through expo-audio.
 */
import { AppState } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { AUDIO_KEY, DEFAULT_AUDIO, LASER_CHARGE, laserIntent, parseAudioSettings, type AudioSettings } from './arcade';
import type { GameAudio, MusicPlace } from './audioApi';
import { bossBlastFile, EFFECT_GAP, EFFECT_TAKES, effectFile, type EffectName, type EffectOptions } from './effects';
import { FILE_GAIN, NATIVE_SOUNDS } from './nativeAssets';
import { RECORDINGS } from './soundtrackAssets';
import { cueLevel, recordingFor, RECORDING_LEVEL, type Cue } from './soundtrack';
import {
  fadeAt,
  minGap,
  musicIdle,
  musicVolume,
  powerSound,
  sfxVolume,
  shotAllowed,
  shotSound,
  typeBlipVolume,
  voicesFor,
  VoiceRing,
} from './nativeMixer';

type SoundName = keyof typeof NATIVE_SOUNDS;
type LoopName = Cue | 'laser-loop';
const MUSIC_FADE = 0.25;
const now = () => Date.now() / 1000;

function safe(run: () => void): void {
  try {
    run();
  } catch {
    // Sound must never stop the game loop.
  }
}

class Voices {
  readonly ring: VoiceRing;
  private players: AudioPlayer[] = [];

  constructor(private name: SoundName) {
    this.ring = new VoiceRing(voicesFor(name));
  }

  player(index: number): AudioPlayer {
    let player = this.players[index];
    if (!player) {
      player = createAudioPlayer(NATIVE_SOUNDS[this.name].asset, { updateInterval: 1000 });
      this.players[index] = player;
    }
    return player;
  }

  warm(): void {
    this.player(0);
  }

  stopAll(): void {
    for (const player of this.players) safe(() => player.pause());
  }
}

/** One looping file with a volume fade, for music and the laser hum. */
class Loop {
  readonly player: AudioPlayer;
  private fade: ReturnType<typeof setInterval> | null = null;
  private level = 0;
  private startGeneration = 0;

  constructor(readonly name: LoopName) {
    const asset = name === 'laser-loop' ? NATIVE_SOUNDS[name].asset : RECORDINGS[name];
    this.player = createAudioPlayer(asset, { updateInterval: 1000 });
    this.player.loop = name !== 'credits';
    this.player.volume = 0;
  }

  start(fromTop: boolean): void {
    const generation = ++this.startGeneration;
    if (!fromTop) { this.player.play(); return; }
    void this.player.seekTo(0).catch(() => {}).then(() => {
      if (generation === this.startGeneration) safe(() => this.player.play());
    });
  }

  fadeTo(target: number, seconds: number, then?: () => void): void {
    if (this.fade) clearInterval(this.fade);
    this.fade = null;
    const from = this.level;
    const began = now();
    const step = () => {
      const value = fadeAt(from, target, seconds, now() - began);
      this.level = value;
      safe(() => {
        this.player.volume = value;
      });
      if (value === target) {
        if (this.fade) clearInterval(this.fade);
        this.fade = null;
        then?.();
      }
    };
    if (seconds <= 0) step();
    else this.fade = setInterval(step, 30);
    step();
  }

  stop(seconds = 0.08): void {
    this.startGeneration++;
    this.fadeTo(0, seconds, () => safe(() => this.player.pause()));
  }
}

class NativeAudio implements GameAudio {
  settings: AudioSettings = { ...DEFAULT_AUDIO };
  private voices = new Map<SoundName, Voices>();
  private loops = new Map<LoopName, Loop>();
  private music: Loop | null = null;
  private musicName: Cue | null = null;
  private musicPlaying = false;
  private lastTick = 0;
  private lastPew = -1;
  private laser: { phase: 'idle' | 'play' | 'suspended'; timer: ReturnType<typeof setTimeout> | null } = { phase: 'idle', timer: null };
  private started = false;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private effectAt = new Map<string, number>();
  private takes = new Map<string, number>();

  private start(): void {
    if (this.started) return;
    this.started = true;
    safe(() => {
      // Game audio: respect the silent switch and let the player's own music keep going.
      void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(() => {});
    });
    AppState.addEventListener('change', (state) => {
      if (state !== 'active') this.silenceAll();
    });
    this.watchdog = setInterval(() => {
      if (this.musicPlaying && musicIdle(this.lastTick, now())) this.pauseMusic();
    }, 150);
    // Load the sounds every run uses before the first shot.
    for (const name of ['chip-0', 'enemy-pop-0', 'pickup', 'shot-default'] as SoundName[]) safe(() => this.voicesOf(name).warm());
  }

  installUnlock(): void {
    this.start();
  }

  unlock(): void {
    this.start();
  }

  musicNeedsGesture(): boolean { return false; }

  applySettings(next: AudioSettings): void {
    this.settings = parseAudioSettings(JSON.stringify(next));
    this.start();
    if (this.music && this.musicPlaying) this.music.fadeTo(musicVolume(this.settings, 1) * RECORDING_LEVEL * cueLevel(this.musicName), 0.05);
    const hum = this.loops.get('laser-loop');
    if (hum && this.laser.phase === 'play') hum.fadeTo(sfxVolume(this.settings, FILE_GAIN.sfx), 0.05);
    if (!this.settings.musicOn || !this.settings.music) this.pauseMusic();
    if (!this.settings.sfxOn) this.endLaser(false);
  }

  private voicesOf(name: SoundName): Voices {
    let set = this.voices.get(name);
    if (!set) {
      set = new Voices(name);
      this.voices.set(name, set);
    }
    return set;
  }

  private loopOf(name: LoopName): Loop {
    let loop = this.loops.get(name);
    if (!loop) {
      loop = new Loop(name);
      this.loops.set(name, loop);
    }
    return loop;
  }

  private sfx(name: string, volume = sfxVolume(this.settings, FILE_GAIN.sfx), gap = minGap(name)): void {
    if (!(name in NATIVE_SOUNDS) || volume <= 0) return;
    safe(() => {
      this.start();
      const set = this.voicesOf(name as SoundName);
      const index = set.ring.take(now(), gap);
      if (index < 0) return;
      const player = set.player(index);
      player.volume = volume;
      void player.seekTo(0);
      player.play();
    });
  }

  typeBlip(): void {
    if (!this.settings.sfxOn) return;
    this.sfx(`type-${Math.floor(now() * 1000) % 3}`, typeBlipVolume(this.settings, FILE_GAIN.sfx));
  }

  shoot(shipId = 'classic'): void {
    const t = now();
    if (!shotAllowed(this.lastPew, t, shipId)) return;
    this.lastPew = t;
    this.sfx(shotSound(shipId));
  }

  /** The same named effects as the web synth, from rendered files. Pops and chips cycle a few takes. */
  effect(name: EffectName, options: EffectOptions = {}): void {
    if (!this.settings.sfxOn) return;
    const delay = Math.max(0, options.delay ?? 0);
    const at = now() + delay;
    const last = this.effectAt.get(name);
    if (last != null && at >= last && at - last < EFFECT_GAP[name]) return;
    this.effectAt.set(name, at);
    let take = options.variant ?? 0;
    if (name !== 'bombTick' && EFFECT_TAKES[name] > 1) {
      take = this.takes.get(name) ?? 0;
      this.takes.set(name, take + 1);
    }
    const file = effectFile(name, take % EFFECT_TAKES[name]);
    if (delay > 0) setTimeout(() => this.sfx(file, sfxVolume(this.settings, FILE_GAIN.sfx), 0), delay * 1000);
    else this.sfx(file, sfxVolume(this.settings, FILE_GAIN.sfx), 0);
  }

  /** One blast in a boss's death chain. */
  explosion(): void {
    const take = this.takes.get('bossBlast') ?? 0;
    this.takes.set('bossBlast', take + 1);
    this.sfx(bossBlastFile(take), sfxVolume(this.settings, FILE_GAIN.sfx), 0.05);
  }

  pickup(): void {
    this.sfx('pickup');
  }

  power(kind: string, shipId = 'classic'): void {
    this.sfx(powerSound(kind, shipId));
  }

  bossIntro(): void {
    this.sfx('boss-intro');
  }

  bossAttack(): void {
    this.sfx('boss-attack');
  }

  bossDown(): void {
    this.sfx('boss-down');
  }

  bossWin(): void {
    this.sfx('boss-win');
  }

  /** Story screens are quiet; the next place starts its music from the top. */
  rest(): void {
    this.pauseMusic();
    this.musicName = null;
    this.endLaser(false);
  }

  tickMusic(_shipId: string, boss: boolean, world: MusicPlace = null): void {
    safe(() => {
      this.lastTick = now();
      if (!this.settings.musicOn || !this.settings.music || AppState.currentState !== 'active') return;
      const name = recordingFor(boss, world);
      const volume = musicVolume(this.settings, 1) * RECORDING_LEVEL * cueLevel(name);
      if (name !== this.musicName) {
        const old = this.music;
        // If several cue changes happen in quick succession, stop older fades.
        for (const loop of this.loops.values()) {
          if (loop !== old && loop.name !== name && loop.name !== 'laser-loop') loop.stop(0);
        }
        if (old && old.name !== name) old.stop(MUSIC_FADE);
        this.start();
        const next = this.loopOf(name);
        next.start(true);
        next.fadeTo(volume, old && this.musicPlaying ? MUSIC_FADE : 0.02);
        this.music = next;
        this.musicName = name;
        this.musicPlaying = true;
        return;
      }
      if (!this.musicPlaying && this.music) {
        // Back from pause or the background: carry on where the loop was.
        this.music.start(false);
        this.music.fadeTo(volume, 0.08);
        this.musicPlaying = true;
      }
    });
  }

  pauseMusic(): void {
    if (!this.music || !this.musicPlaying) return;
    this.musicPlaying = false;
    safe(() => this.music?.stop(0.08));
  }

  syncLaser(beamOn: boolean, paused: boolean): void {
    safe(() => {
      const intent = laserIntent(beamOn, paused);
      if (intent === 'off') {
        this.endLaser(this.laser.phase === 'play');
        return;
      }
      if (!this.settings.sfxOn) return;
      const hum = this.loopOf('laser-loop');
      const volume = sfxVolume(this.settings, FILE_GAIN.sfx);
      if (intent === 'suspend') {
        if (this.laser.phase === 'play') {
          this.laser.phase = 'suspended';
          hum.stop(0.07);
        }
        return;
      }
      if (this.laser.phase === 'play') return;
      if (this.laser.phase === 'suspended') {
        this.laser.phase = 'play';
        hum.start(false);
        hum.fadeTo(volume, 0.08);
        return;
      }
      // Charge up, then the hum swells in under the end of the charge.
      this.laser.phase = 'play';
      this.sfx('laser-charge', volume);
      if (this.laser.timer) clearTimeout(this.laser.timer);
      this.laser.timer = setTimeout(() => {
        this.laser.timer = null;
        if (this.laser.phase !== 'play') return;
        hum.start(true);
        hum.fadeTo(volume, 0.08);
      }, LASER_CHARGE * 1000);
    });
  }

  private endLaser(withTail: boolean): void {
    if (this.laser.timer) clearTimeout(this.laser.timer);
    this.laser.timer = null;
    if (this.laser.phase === 'idle') return;
    this.laser.phase = 'idle';
    safe(() => this.loops.get('laser-loop')?.stop(withTail ? 0.12 : 0.06));
    if (withTail) this.sfx('laser-tail');
  }

  private silenceAll(): void {
    this.musicPlaying = false;
    // App backgrounding can suspend JS timers; do not rely on fade timers to silence audio.
    for (const loop of this.loops.values()) safe(() => loop.stop(0));
    this.endLaser(false);
    for (const set of this.voices.values()) set.stopAll();
  }
}

export const audio: GameAudio = new NativeAudio();

export async function loadAudio(store: { getItem(key: string): Promise<string | null> }): Promise<AudioSettings> {
  const settings = parseAudioSettings(await store.getItem(AUDIO_KEY));
  audio.applySettings(settings);
  return settings;
}

export async function saveAudio(store: { setItem(key: string, value: string): Promise<void> }, settings: AudioSettings): Promise<void> {
  audio.applySettings(settings);
  await store.setItem(AUDIO_KEY, JSON.stringify(settings));
}
