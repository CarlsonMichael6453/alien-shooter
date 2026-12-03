import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { isSkipKey } from './skipRules';

export { isSkipKey, skipAction } from './skipRules';

/**
 * While `enabled`, Space or Enter calls `onSkip`. The key is swallowed (capture phase) so the
 * same press cannot also fire a shot.
 */
export function useSkipKeys(onSkip: () => void, enabled = true): void {
  const handler = useRef(onSkip);
  handler.current = onSkip;
  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      if (!isSkipKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      handler.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [enabled]);
}
