/**
 * The game's sound engine. Web (and anything without a platform file) uses the WebAudio
 * synth in arcade.ts. iOS and Android resolve engine.native.ts, which plays the same
 * sounds rendered to files, because React Native has no WebAudio.
 */
import { audio as arcade, loadAudio, saveAudio } from './arcade';
import type { GameAudio } from './audioApi';

export const audio: GameAudio = arcade;
export { loadAudio, saveAudio };
