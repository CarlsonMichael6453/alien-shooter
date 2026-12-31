/**
 * Platform-neutral fallback for tests and tools. Metro selects engine.web.ts for the
 * streamed soundtrack or engine.native.ts for bundled recordings and rendered SFX.
 */
import { audio as arcade, loadAudio, saveAudio } from './arcade';
import type { GameAudio } from './audioApi';

export const audio: GameAudio = arcade;
export { loadAudio, saveAudio };
