/**
 * RevenueCat public SDK keys. Never committed. Set them in .env.local for local builds and as
 * EAS environment variables (or eas secrets) for store builds. Expo inlines EXPO_PUBLIC_ values at bundle time.
 * Each name below must be written out in full so Expo can find it.
 *
 * EXPO_PUBLIC_REVENUECAT_IOS_KEY      the Apple app key, appl_...
 * EXPO_PUBLIC_REVENUECAT_ANDROID_KEY  the Google app key, goog_...
 * EXPO_PUBLIC_REVENUECAT_TEST_KEY     optional: the Test Store key, used on both platforms. Expo Go needs it.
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

/** The key for this platform, or null when none is set. The store stays off on web and on null. */
export function pickApiKey(os: string, keys: RevenueCatKeys): string | null {
  if (os !== 'ios' && os !== 'android') return null;
  return clean(os === 'ios' ? keys.ios : keys.android) ?? clean(keys.test);
}
