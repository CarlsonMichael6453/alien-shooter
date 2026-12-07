import * as Haptics from 'expo-haptics';

/** Short pulse when the ship is hit: the Taptic Engine on iPhone, the vibration motor on Android. */
export function pulseHaptic(enabled: boolean): void {
  if (!enabled) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {
    // No haptics hardware, or the system turned them off: nothing to do.
  });
}
