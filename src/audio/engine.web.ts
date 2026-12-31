import { Asset } from 'expo-asset';
import { audio, loadAudio, saveAudio } from './arcade';
import { RECORDINGS } from './soundtrackAssets';
import { StreamedScore } from './streamedScore';

// The offline synth renderer imports arcade.ts directly and never loads Metro assets.
audio.recordings = new StreamedScore((cue) => {
  const asset = RECORDINGS[cue];
  return typeof asset === 'string' ? asset : Asset.fromModule(asset).uri;
});

export { audio, loadAudio, saveAudio };
