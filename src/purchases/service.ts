import { PREMIUM_PRODUCTS, hasEntitlement, ownedFromEntitlements, ownedShipCount } from '../game/premium';
import { PurchaseSdkError, type BuyOutcome, type CustomerSnapshot, type PurchasesSdk, type PurchasesService, type PurchasesState, type RestoreOutcome } from './types';

export const OWNED_CACHE_KEY = 'alien-shooter:purchases-owned';
const UNAVAILABLE = 'Purchases are unavailable.';
export const ALL_PRODUCT_IDS: readonly string[] = [PREMIUM_PRODUCTS.superpink, PREMIUM_PRODUCTS.festive, PREMIUM_PRODUCTS.megadark, PREMIUM_PRODUCTS.bundle];

const KNOWN = new Set<string>(ALL_PRODUCT_IDS);

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

function parseCache(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && KNOWN.has(item)) : [];
  } catch {
    return [];
  }
}

export interface PurchasesServiceOptions {
  /** Null on web and anywhere there is no native store module. */
  sdk: PurchasesSdk | null;
  /** Null when no key is configured. */
  apiKey: string | null;
  /** A free native update can still honor previously cached purchases. */
  keepNativeOwnership?: boolean;
  /** Isolate development receipts from real purchases. */
  testStore?: boolean;
}

/**
 * Purchases for the three premium ships and the bundle. With no SDK or no API key the service is "off":
 * A disabled store cannot buy, restore or grant new ownership.
 */
export function createPurchasesService({ sdk, apiKey, keepNativeOwnership, testStore }: PurchasesServiceOptions): PurchasesService {
  const cacheKey = testStore ? OWNED_CACHE_KEY + ':test' : OWNED_CACHE_KEY;
  const enabled = sdk != null && apiKey != null && apiKey !== '';
  let state: PurchasesState = { status: 'off', owned: [], prices: {} };
  const listeners = new Set<(next: PurchasesState) => void>();
  let cache: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> } | null = null;
  let initPromise: Promise<void> | null = null;
  let connecting: Promise<void> | null = null;
  let configured = false;
  let busy = false;

  function setState(patch: Partial<PurchasesState>): void {
    const next = { ...state, ...patch };
    if (next.status === state.status && next.prices === state.prices && sameList(next.owned, state.owned)) return;
    state = next;
    for (const listener of [...listeners]) listener(state);
  }

  function apply(snapshot: CustomerSnapshot): void {
    const owned = ownedFromEntitlements(snapshot.activeEntitlements);
    setState({ owned });
    if (cache) void cache.setItem(cacheKey, JSON.stringify(owned)).catch(() => {});
  }

  async function connect(): Promise<void> {
    if (!sdk || !apiKey) return;
    try {
      if (!configured) {
        await sdk.configure(apiKey);
        configured = true;
        sdk.onCustomerUpdate(apply);
      }
      apply(await sdk.getCustomerSnapshot());
    } catch {
      setState({ status: 'error' });
      return;
    }
    try {
      const products = await sdk.getProducts(ALL_PRODUCT_IDS);
      const prices: Record<string, string> = {};
      for (const product of products) if (KNOWN.has(product.id) && product.priceString.trim()) prices[product.id] = product.priceString;
      setState({ prices });
    } catch {
      // Existing ownership and restore remain available even without product prices.
    }
    setState({ status: 'ready' });
  }

  function ensureConnected(): Promise<void> {
    if (!connecting) {
      connecting = connect().finally(() => {
        connecting = null;
      });
    }
    return connecting;
  }

  async function ready(): Promise<boolean> {
    if (state.status === 'ready') return true;
    setState({ status: 'loading' });
    await ensureConnected();
    return (state.status as string) === 'ready';
  }

  function owns(productId: string): boolean {
    return hasEntitlement({ owned: state.owned, unlockAll: false }, productId);
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    init(store) {
      if (initPromise) return initPromise;
      initPromise = (async () => {
        if (!enabled && !keepNativeOwnership) return;
        cache = store;
        if (enabled) setState({ status: 'loading' });
        if (store) {
          try {
            setState({ owned: parseCache(await store.getItem(cacheKey)) });
          } catch {
            // A broken cache just means we wait for the store.
          }
        }
        if (enabled) void ensureConnected();
      })();
      return initPromise;
    },
    priceLabel(productId, fallback) {
      return state.prices[productId] ?? fallback;
    },
    async buy(productId): Promise<BuyOutcome> {
      if (!enabled || !sdk) return { kind: 'unavailable', message: UNAVAILABLE };
      if (busy) return { kind: 'busy', message: '' };
      busy = true;
      try {
        if (!(await ready())) return { kind: 'failed', message: "Can't reach the store right now. Try again in a moment." };
        if (owns(productId)) return { kind: 'already-owned', message: 'You already own this.' };
        // Recheck after the sheet opens. A restore or a purchase on another device
        // can make an offer ineligible while it is still on screen.
        if (!KNOWN.has(productId) || !state.prices[productId] ||
            (productId === PREMIUM_PRODUCTS.bundle && ownedShipCount(state.owned) > 0)) {
          return { kind: 'unavailable', message: UNAVAILABLE };
        }
        try {
          apply(await sdk.purchase(productId));
        } catch (error) {
          const kind = error instanceof PurchaseSdkError ? error.kind : 'other';
          if (kind === 'cancelled') return { kind: 'cancelled', message: '' };
          if (kind === 'pending') return { kind: 'pending', message: 'Your purchase is waiting for approval. The ship unlocks when it clears.' };
          if (kind === 'already-owned') {
            const restored = await sdk.restore().catch(() => null);
            if (restored) apply(restored);
            return owns(productId) ? { kind: 'purchased', message: 'Restored. This ship is yours.' } : { kind: 'failed', message: 'Tap Restore purchases to unlock it.' };
          }
          if (kind === 'network') return { kind: 'failed', message: 'No connection. Check your internet and try again.' };
          return { kind: 'failed', message: "That purchase didn't go through. Try again." };
        }
        if (!owns(productId)) return { kind: 'failed', message: 'Purchase received. If the ship is still locked, tap Restore purchases.' };
        return { kind: 'purchased', message: 'Unlocked. Thank you!' };
      } finally {
        busy = false;
      }
    },
    async restore(): Promise<RestoreOutcome> {
      if (!enabled || !sdk) return { kind: 'unavailable', message: UNAVAILABLE };
      if (busy) return { kind: 'busy', message: '' };
      busy = true;
      try {
        if (!(await ready())) return { kind: 'failed', message: "Can't reach the store right now. Try again in a moment." };
        try {
          apply(await sdk.restore());
        } catch (error) {
          if (error instanceof PurchaseSdkError && error.kind === 'cancelled') return { kind: 'failed', message: 'Restore was canceled.' };
          return { kind: 'failed', message: "Couldn't restore purchases. Try again in a moment." };
        }
        const count = ownedShipCount(state.owned);
        if (count === 0) return { kind: 'nothing', message: 'No purchases to restore.', count: 0 };
        return { kind: 'restored', message: count === 1 ? 'Restored 1 ship.' : `Restored ${count} ships.`, count };
      } finally {
        busy = false;
      }
    },
  };
}
