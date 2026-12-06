import type { PurchasesSdk } from './types';

/** Web and any platform without a native store module. Purchases stay off here. */
export function createSdk(): PurchasesSdk | null {
  return null;
}
