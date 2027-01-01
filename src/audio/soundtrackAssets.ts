import type { Cue } from './soundtrack';

// Metro needs literal imports for hashed web URLs and bundled iOS/Android resources.
// Keep the supplied recordings separate from the generated synth and effects manifest.
export const RECORDINGS: Readonly<Record<Cue, number>> = {
  title: require('../../assets/soundtrack/cosmic-frontier.m4a'),
  breakout: require('../../assets/soundtrack/neon-breach.m4a'),
  cinder: require('../../assets/soundtrack/alien-forge.m4a'),
  rose: require('../../assets/soundtrack/neon-bloom.m4a'),
  tide: require('../../assets/soundtrack/abyssal-current.m4a'),
  shatter: require('../../assets/soundtrack/asteroid-drift.m4a'),
  drift: require('../../assets/soundtrack/search-and-seize.m4a'),
  rime: require('../../assets/soundtrack/frozen-velocity.m4a'),
  umbra: require('../../assets/soundtrack/sector-breach.m4a'),
  prologue: require('../../assets/soundtrack/mysterious-transmission.m4a'),
  bossAlternate: require('../../assets/soundtrack/nebula-overlord.m4a'),
  boss: require('../../assets/soundtrack/abyssal-core.m4a'),
  finale: require('../../assets/soundtrack/final-confrontation.m4a'),
  credits: require('../../assets/soundtrack/quiet-horizons.m4a'),
};
