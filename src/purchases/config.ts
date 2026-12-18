/**
 * RevenueCat public SDK keys. Never committed. Set them in .env.local for local builds and as
 * EAS environment variables (or eas secrets) for store builds. Expo inlines EXPO_PUBLIC_ values at bundle time.
 * Each name below must be written out in full so Expo can find it.
 *
 * EXPO_PUBLIC_REVENUECAT_IOS_KEY      the Apple app key, appl_...
 * EXPO_PUBLIC_REVENUECAT_ANDROID_KEY  the Google app key, goog_...
 * EXPO_PUBLIC_REVENUECAT_TEST_KEY     optional Test Store key, development only
 * EXPO_PUBLIC_AZHUREL_STORE          off (default), live, or test
 */
export interface RevenueCatKeys {
  ios?: string;
  android?: string;
  test?: string;
}

export function readKeysFromEnv(): RevenueCatKeys {
  return {
    ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
    test: process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY,
  };
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

// A key alone cannot switch on sales. Never substitute a test key in a release.
export function pickApiKey(os: string, keys: RevenueCatKeys, mode = 'off', development = false): string | null {
  if (os !== 'ios' && os !== 'android') return null;
  if (mode === 'test' && development) {
    const key = clean(keys.test);
    return key?.startsWith('test_') ? key : null;
  }
  if (mode !== 'live') return null;
  const key = clean(os === 'ios' ? keys.ios : keys.android);
  return key?.startsWith(os === 'ios' ? 'appl_' : 'goog_') ? key : null;
}
