/**
 * Optional premium ships. There are no ads and no product that removes ads.
 * These are the store product ids. Create the same ids in App Store Connect and Play Console
 * (non-consumable / one-time in-app products). See docs/PURCHASES.md.
 */
export const PREMIUM_PRODUCTS = {
  superpink: 'com.koiflame.azhurel.ship.superpink',
  festive: 'com.koiflame.azhurel.ship.festive',
  megadark: 'com.koiflame.azhurel.ship.megadark',
  bundle: 'com.koiflame.azhurel.bundle.allships',
} as const;

/**
 * RevenueCat entitlement ids. Each single product unlocks its own entitlement.
 * The bundle product is attached to all four, so it unlocks every ship.
 */
export const PREMIUM_ENTITLEMENTS = {
  superpink: 'ship_superpink',
  festive: 'ship_festive',
  megadark: 'ship_megadark',
  all: 'ship_all',
} as const;

export const SHIP_PRICE_LABEL = '$1.99';
export const BUNDLE_PRICE_LABEL = '$3.99';
export const BUNDLE_NAME = 'All three';

const SHIP_PRODUCTS = new Set<string>([PREMIUM_PRODUCTS.superpink, PREMIUM_PRODUCTS.festive, PREMIUM_PRODUCTS.megadark]);

/** Maps the active RevenueCat entitlement ids to the product ids the game checks. */
export function ownedFromEntitlements(active: readonly string[]): string[] {
  const owned: string[] = [];
  if (active.includes(PREMIUM_ENTITLEMENTS.superpink)) owned.push(PREMIUM_PRODUCTS.superpink);
  if (active.includes(PREMIUM_ENTITLEMENTS.festive)) owned.push(PREMIUM_PRODUCTS.festive);
  if (active.includes(PREMIUM_ENTITLEMENTS.megadark)) owned.push(PREMIUM_PRODUCTS.megadark);
  if (active.includes(PREMIUM_ENTITLEMENTS.all)) owned.push(PREMIUM_PRODUCTS.bundle);
  return owned;
}

export interface Entitlements {
  /** Product ids the player owns. Empty until a store purchase is recorded. */
  owned: readonly string[];
  /** Dev-only. Set from `?unlockAll=1`. A Buy button never sets this. */
  unlockAll: boolean;
}

export const EMPTY_ENTITLEMENTS: Entitlements = { owned: [], unlockAll: false };

export function hasEntitlement(entitlements: Entitlements, productId: string): boolean {
  if (entitlements.unlockAll) return true;
  if (entitlements.owned.includes(productId)) return true;
  return entitlements.owned.includes(PREMIUM_PRODUCTS.bundle) && SHIP_PRODUCTS.has(productId);
}

/** How many single ships a player owns by purchase. The bundle counts as all three. */
export function ownedShipCount(owned: readonly string[]): number {
  if (owned.includes(PREMIUM_PRODUCTS.bundle)) return SHIP_PRODUCTS.size;
  return [...SHIP_PRODUCTS].filter((id) => owned.includes(id)).length;
}

/**
 * The bundle is only offered while the player owns no premium ship. Stores have no upgrade pricing for
 * a non-consumable bundle, so after one ship the remaining two cost less or the same bought one by one.
 */
export function bundleOffered(entitlements: Entitlements): boolean {
  return ownedShipCount(entitlements.owned) === 0;
}

export function devUnlockAllFromLocation(search: string): boolean {
  return new URLSearchParams(search).get('unlockAll') === '1';
}

/** Dev hook. `?startScore=20000` begins an endless run at that score. */
export function startScoreFromLocation(search: string): number {
  const raw = new URLSearchParams(search).get('startScore');
  if (raw == null || raw.trim() === '') return 0;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(999999, Math.floor(value));
}

const TEST_MODE_KEY = 'alien-shooter:test-mode';

/** Remember unlockAll for this browser tab so menus and restarts keep it. A new tab does not. */
export function rememberTestMode(active: boolean): void {
  if (!active || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(TEST_MODE_KEY, '1');
  } catch {
    // Private mode can refuse storage. The query string still applies.
  }
}

export function testModeActive(search: string): boolean {
  if (devUnlockAllFromLocation(search)) return true;
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(TEST_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Should the "All three $3.99" bundle be shown? Only while it still sells something: no premium ship
 * owned (the existing rule) and at least one premium ship still locked, ignoring the test build's
 * unlock-everything flag. A dev unlock (`?unlockAll=1`) opens every ship, so the bundle is hidden.
 */
export function bundleShown(
  entitlements: Entitlements,
  premium: readonly { premium?: boolean; productId?: string | undefined }[],
  owned: (productId: string) => boolean,
): boolean {
  if (!bundleOffered(entitlements)) return false;
  if (entitlements.unlockAll) return false;
  return premium.some((ship) => ship.premium && ship.productId != null && !owned(ship.productId));
}
