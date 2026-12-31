import type { MusicPlace } from './audioApi';
import { FALLBACK_WORLD } from './worldThemes';

export type Cue = NonNullable<MusicPlace> | 'boss';

/** Select the recording, independent of ship, boss phase and campaign vs Endless. */
export function recordingFor(boss: boolean, place: MusicPlace): Cue {
  // Azhurel's fight briefly clears the boss between phases. Keep the same playhead.
  if (place === 'title' || place === 'credits' || place === 'finale') return place;
  return boss ? 'boss' : place ?? FALLBACK_WORLD;
}

// The recordings are level-matched to -16 LUFS. Leave room for shots and warnings.
// Web reaches the master via 0.18 * MASTER_GAIN, native retains its usual headroom.
export const RECORDING_LEVEL = 0.8;
