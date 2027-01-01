import { cueLevel, RECORDING_LEVEL, type Cue } from './soundtrack';

// A single media element streams long recordings without allocating full-length PCM buffers.
// Short gain ramps prevent hard edges on event-driven cue changes and preserve pause position.
export const TRANSITION_OUT_MS = 110;
export const TRANSITION_IN_MS = 160;

export class StreamedScore {
  private media: HTMLAudioElement | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private envelopeGain: GainNode | null = null;
  private wanted: Cue | null = null;
  private loaded: Cue | null = null;
  private playing = false;
  private blocked = false;
  private attempt = 0;
  private lastTick = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private transition: ReturnType<typeof setTimeout> | null = null;
  private fade: ReturnType<typeof setInterval> | null = null;
  private failed = new Set<Cue>();
  private level = 0;
  private envelope = 0;

  constructor(private readonly url: (cue: Cue) => string) {}

  /** Only request a gesture when a stream awaits its first successful start or browser permission. */
  needsGesture(): boolean { return !this.media || this.blocked; }

  /** Called inside the game's existing pointer, touch and keyboard gesture listeners. */
  unlock(ctx: AudioContext, bus: GainNode): void {
    if (typeof Audio === 'undefined') return;
    if (this.source && this.source.context !== ctx) {
      this.pause();
      this.source.disconnect();
      this.envelopeGain?.disconnect();
      this.media = null;
      this.source = null;
      this.envelopeGain = null;
      this.loaded = null;
    }
    if (!this.media) {
      const media = new Audio();
      media.preload = 'none';
      // A double-clicked offline copy has opaque file origins. Routing those through
      // MediaElementSource would silently discard the samples in Chromium.
      if (location.protocol !== 'file:' && ctx.createMediaElementSource) {
        try {
          this.source = ctx.createMediaElementSource(media);
          this.envelopeGain = ctx.createGain();
          this.envelopeGain.gain.value = 0;
          this.source.connect(this.envelopeGain);
          this.envelopeGain.connect(bus);
        } catch {
          this.source?.disconnect();
          this.envelopeGain?.disconnect();
          this.source = null;
          this.envelopeGain = null;
          this.media = new Audio();
          this.media.preload = 'none';
        }
      }
      this.media ??= media;
      this.volume(this.level);
    }
    this.blocked = false;
    // A rejected/pending play on touch-down must not swallow the subsequent valid lift.
    // Retry only a paused element; never restart an already playing or loading stream.
    if (this.playing && this.media.paused && !this.transition) this.playing = false;
    this.start();
  }

  volume(level: number): void {
    this.level = level;
    // The routed browser stream already has the game's music slider and master/limiter.
    // Direct media fallback uses the comparable 0.8 gain instead.
    if (this.media) this.media.volume = this.source ? 1 : level * RECORDING_LEVEL * this.envelope;
  }

  private ramp(target: number, ms: number): void {
    if (this.fade) clearInterval(this.fade);
    this.fade = null;
    const gain = this.envelopeGain?.gain;
    if (gain && this.source) {
      const now = this.source.context.currentTime;
      const level = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(level, now);
      if (ms > 0) gain.linearRampToValueAtTime(target, now + ms / 1000);
      else gain.setValueAtTime(target, now);
      this.envelope = target;
      return;
    }
    const from = this.envelope;
    const began = performance.now();
    const step = () => {
      const t = ms ? Math.min(1, Math.max(0, (performance.now()-began)/ms)) : 1;
      this.envelope = from + (target-from)*t;
      this.volume(this.level);
      if (t===1 && this.fade) { clearInterval(this.fade); this.fade = null; }
    };
    if (ms) this.fade = setInterval(step, 16);
    step();
  }

  private cancelTransition(): void {
    if (this.transition) clearTimeout(this.transition);
    this.transition = null;
  }

  /** False asks the engine for the original synthesized score if a file can't play. */
  tick(cue: Cue): boolean {
    if (document.hidden) {
      this.pause();
      return true;
    }
    this.lastTick = performance.now();
    if (this.wanted !== cue) {
      this.wanted = cue;
      if (this.transition && cue === this.loaded) {
        this.cancelTransition();
        this.ramp(cueLevel(cue), TRANSITION_IN_MS);
      } else if (!this.transition && this.loaded !== cue && this.playing && this.media && !this.media.paused) {
        this.ramp(0, TRANSITION_OUT_MS);
        this.transition = setTimeout(() => {
          this.transition = null;
          this.stopPlayback();
          this.start();
        }, TRANSITION_OUT_MS);
      } else if (!this.transition && this.loaded !== cue) {
        this.stopPlayback();
      }
    }
    if (!this.timer) this.timer = setTimeout(this.watch, 450);
    if (this.failed.has(cue) || typeof Audio === 'undefined') return false;
    this.start();
    return true;
  }

  private watch = () => {
    this.timer = null;
    if (performance.now() - this.lastTick > 400) this.pause();
    else this.timer = setTimeout(this.watch, 450);
  };

  private start(): void {
    const media = this.media;
    const cue = this.wanted;
    if (!media || !cue || this.playing || this.transition || this.blocked || this.failed.has(cue) || document.hidden) return;
    const id = ++this.attempt;
    const failed = (error?: { name?: string }) => {
      if (id !== this.attempt) return;
      this.playing = false;
      if (error?.name === 'NotAllowedError') this.blocked = true;
      else if (this.wanted === cue) this.failed.add(cue);
    };
    try {
      if (cue !== this.loaded) {
        media.loop = cue !== 'credits';
        media.src = this.url(cue);
        this.loaded = cue;
      } else if (media.ended && cue === 'credits') {
        return;
      }
      this.ramp(0, 0);
      media.onerror = () => { if (media.error) failed(); };
      media.onpause = () => {
        if (id === this.attempt && media.paused && !media.ended && !media.error) this.playing = false;
      };
      this.playing = true;
      void media.play().then(() => {
        if (id === this.attempt && this.playing && !this.transition) this.ramp(cueLevel(cue), TRANSITION_IN_MS);
      }, failed).catch(failed);
    } catch {
      failed();
    }
  }

  private stopPlayback(): void {
    this.attempt++;
    this.playing = false;
    this.ramp(0,0);
    if (this.media && !this.media.paused) this.media.pause();
  }

  pause(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.cancelTransition();
    this.wanted = null;
    this.stopPlayback();
  }

  rest(): void {
    this.pause();
    this.loaded = null;
  }
}
