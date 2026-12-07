import type { UiMode } from './Hud';

/**
 * What the Android back button (or the edge swipe that stands in for it) does.
 * Left alone it closes the app, and an edge swipe is easy to make while steering,
 * so back steps out of whatever is open, pauses a live fight, and only leaves the
 * app from the main menu.
 */
export type BackAction =
  /** Nothing is open and no run is live: let Android leave the app. */
  | { kind: 'exit' }
  /** Close the sector list or a story screen and return to the main menu. */
  | { kind: 'closeStory' }
  /** End the credits roll, as its own Done does. */
  | { kind: 'endCredits' }
  /** Step back to this panel ('none' closes the last one). */
  | { kind: 'ui'; to: UiMode }
  | { kind: 'pause' }
  /** From the game-over screen back to the main menu. */
  | { kind: 'menu' };

export interface BackContext {
  ui: UiMode;
  campaignScreen: 'intro' | 'transmission' | 'prologue' | 'select' | 'credits' | null;
  mode: 'ready' | 'playing' | 'over' | undefined;
  /** Where the open panel's own Close or Back button returns to. */
  returnTo: UiMode;
  /** Where the feedback form returns to. */
  feedbackBack: UiMode;
}

export function backAction(context: BackContext): BackAction {
  if (context.campaignScreen === 'credits') return { kind: 'endCredits' };
  if (context.campaignScreen != null) return { kind: 'closeStory' };
  if (context.ui === 'editor' || context.ui === 'buttons') return { kind: 'ui', to: 'settings' };
  if (context.ui === 'feedback') return { kind: 'ui', to: context.feedbackBack };
  if (context.ui !== 'none') return { kind: 'ui', to: context.returnTo };
  if (context.mode === 'playing') return { kind: 'pause' };
  if (context.mode === 'over') return { kind: 'menu' };
  return { kind: 'exit' };
}
