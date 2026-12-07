type Vibrating = { vibrate?: (pattern: number) => boolean };

/**
 * Short pulse when the ship is hit, on the web: the Vibration API (Android browsers;
 * Safari on iPhone has none, so it stays still there). iOS and Android apps use
 * haptics.native.ts. `nav` is for tests.
 */
export function pulseHaptic(enabled: boolean, nav: Vibrating | undefined = typeof navigator === 'undefined' ? undefined : (navigator as Vibrating)): void {
  if (!enabled || !nav || typeof nav.vibrate !== 'function') return;
  try {
    // Called on navigator itself: a detached `vibrate` throws "Illegal invocation".
    nav.vibrate(18);
  } catch {
    // A refused vibration must never cancel a shot.
  }
}
