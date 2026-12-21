import { Platform } from 'react-native';
import { pickApiKey, readKeysFromEnv } from './config';
import { createPurchasesService } from './service';

const apiKey = pickApiKey(Platform.OS, readKeysFromEnv(), process.env.EXPO_PUBLIC_AZHUREL_STORE, __DEV__);

/**
 * Web and free builds have no checkout or store network activity.
 * The native module is only created when a key exists, so a keyless build never touches the store.
 */
export const purchases = createPurchasesService({
  sdk: apiKey ? (require('./sdk') as typeof import('./sdk')).createSdk() : null,
  apiKey,
  keepNativeOwnership: Platform.OS === 'ios' || Platform.OS === 'android',
  testStore: apiKey?.startsWith('test_') === true,
});
