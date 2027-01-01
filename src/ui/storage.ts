import { Platform } from 'react-native';
import type { Kv } from './kv';

/**
 * Web keeps settings in localStorage. Native uses AsyncStorage.
 * Storage can be blocked (Safari privacy settings, some in-app browsers, a full disk): a read that
 * throws answers "nothing saved", and a write that throws is dropped. The game then plays with its
 * defaults instead of showing a blank page.
 */
export function createAppStore(onWriteFailure: () => void = () => {}): Kv {
  if (Platform.OS === 'web') {
    return {
      async getItem(key) {
        try {
          return window.localStorage.getItem(key);
        } catch {
          return null;
        }
      },
      async setItem(key, value) {
        try {
          window.localStorage.setItem(key, value);
        } catch {
          // Not saved. The run carries on, but tells the pilot.
          onWriteFailure();
        }
      },
    };
  }
  return {
    async getItem(key) {
      try {
        const store = (await import('@react-native-async-storage/async-storage')).default;
        return await store.getItem(key);
      } catch {
        return null;
      }
    },
    async setItem(key, value) {
      try {
        const store = (await import('@react-native-async-storage/async-storage')).default;
        await store.setItem(key, value);
      } catch {
        // Not saved. The run carries on, but tells the pilot.
        onWriteFailure();
      }
    },
  };
}
