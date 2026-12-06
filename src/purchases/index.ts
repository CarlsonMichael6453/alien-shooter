import { Platform } from 'react-native';
import { pickApiKey, readKeysFromEnv } from './config';
import { createSdk } from './sdk';
import { createPurchasesService } from './service';

const apiKey = pickApiKey(Platform.OS, readKeysFromEnv());

/**
 * The app's purchases service. It is off (Buy says "Coming soon") on web and in any build without a RevenueCat key.
 * The native module is only created when a key exists, so a keyless build never touches the store.
 */
export const purchases = createPurchasesService({ sdk: apiKey ? createSdk() : null, apiKey });
