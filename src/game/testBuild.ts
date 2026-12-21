/** Release defaults. Campaign opens at the intro and progress unlocks later sectors. */
export const TEST_BUILD_UNLOCK_CAMPAIGN = false;
export const TEST_BUILD_UNLOCK_SHIPS = false;

/** Only the local Playwright harness installs this marker, before the app boots. */
export function localQaEnabled(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const host = window.location.hostname;
  return (host === '127.0.0.1' || host === 'localhost' || host === '[::1]') &&
    (window as Window & { __AZHUREL_QA__?: boolean }).__AZHUREL_QA__ === true;
}
