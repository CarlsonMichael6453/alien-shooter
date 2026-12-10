import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SHIPS, shipUnlocked } from './ships';
import { TEST_BUILD_UNLOCK_SHIPS } from './testBuild';
import { BUNDLE_PRICE_LABEL, EMPTY_ENTITLEMENTS, PREMIUM_PRODUCTS, SHIP_PRICE_LABEL, devUnlockAllFromLocation, bundleOffered, bundleShown, hasEntitlement, ownedFromEntitlements, ownedShipCount, startScoreFromLocation, testModeActive } from './premium';

describe('premium ships', () => {
  it('keeps score ships free and locks the three themes until an entitlement exists', () => {
    const gold = SHIPS.find((ship) => ship.id === 'gold')!;
    const pink = SHIPS.find((ship) => ship.id === 'superpink')!;
    assert.equal(gold.premium, false);
    assert.equal(shipUnlocked(gold, 15000, 1, EMPTY_ENTITLEMENTS, false), true);
    assert.equal(shipUnlocked(gold, 0, 1, EMPTY_ENTITLEMENTS, false), false);
    assert.equal(shipUnlocked(gold, 0, 1, { owned: [], unlockAll: true }, false), true);
    assert.equal(shipUnlocked(pink, 999999, 99, EMPTY_ENTITLEMENTS, false), false);
    assert.equal(shipUnlocked(pink, 0, 1, { owned: [], unlockAll: true }, false), true);
    assert.equal(pink.productId, PREMIUM_PRODUCTS.superpink);
    assert.equal(pink.priceLabel, SHIP_PRICE_LABEL);
    assert.equal(hasEntitlement({ owned: [PREMIUM_PRODUCTS.superpink], unlockAll: false }, PREMIUM_PRODUCTS.superpink), true);
    assert.equal(hasEntitlement({ owned: [PREMIUM_PRODUCTS.bundle], unlockAll: false }, PREMIUM_PRODUCTS.megadark), true);
    assert.equal(hasEntitlement({ owned: [], unlockAll: true }, PREMIUM_PRODUCTS.festive), true);
    assert.equal(TEST_BUILD_UNLOCK_SHIPS, true);
    for (const ship of SHIPS) assert.equal(shipUnlocked(ship, 0, 1, EMPTY_ENTITLEMENTS), true);
    assert.equal(BUNDLE_PRICE_LABEL, '$3.99');
    assert.equal(devUnlockAllFromLocation('?debug=1&unlockAll=1'), true);
    assert.equal(devUnlockAllFromLocation('?debug=1'), false);
    assert.equal(testModeActive('?unlockAll=1'), true);
    assert.equal(testModeActive(''), false);
    assert.equal(startScoreFromLocation('?startScore=20000&unlockAll=1'), 20000);
    assert.equal(startScoreFromLocation('?startScore=19990.8'), 19990);
    assert.equal(startScoreFromLocation('?startScore=-4'), 0);
    assert.equal(startScoreFromLocation(''), 0);
  });

  it('uses the koiflame store product ids and maps entitlements to owned products', () => {
    assert.equal(PREMIUM_PRODUCTS.superpink, 'com.koiflame.azhurel.ship.superpink');
    assert.equal(PREMIUM_PRODUCTS.bundle, 'com.koiflame.azhurel.bundle.allships');
    assert.deepEqual(ownedFromEntitlements(['ship_festive']), [PREMIUM_PRODUCTS.festive]);
    assert.deepEqual(ownedFromEntitlements(['ship_all']), [PREMIUM_PRODUCTS.bundle]);
    assert.deepEqual(ownedFromEntitlements(['something_else']), []);
  });

  it('offers the bundle only while no premium ship is owned', () => {
    assert.equal(bundleOffered(EMPTY_ENTITLEMENTS), true);
    assert.equal(bundleOffered({ owned: [PREMIUM_PRODUCTS.festive], unlockAll: false }), false);
    assert.equal(bundleOffered({ owned: [PREMIUM_PRODUCTS.bundle], unlockAll: false }), false);
    assert.equal(ownedShipCount([PREMIUM_PRODUCTS.bundle]), 3);
    assert.equal(ownedShipCount([PREMIUM_PRODUCTS.superpink, PREMIUM_PRODUCTS.megadark]), 2);
  });
});

describe('bundle shown', () => {
  it('shows the bundle when no premium ship is owned, even if the test build unlocks every ship', async () => {
    assert.equal(bundleShown(EMPTY_ENTITLEMENTS, SHIPS, (id) => hasEntitlement(EMPTY_ENTITLEMENTS, id)), true);
  });

  it('hides the bundle when every premium ship is owned', async () => {
    const all = { owned: [PREMIUM_PRODUCTS.superpink, PREMIUM_PRODUCTS.festive, PREMIUM_PRODUCTS.megadark], unlockAll: false };
    assert.equal(bundleShown(all, SHIPS, (id) => hasEntitlement(all, id)), false);
    const bundle = { owned: [PREMIUM_PRODUCTS.bundle], unlockAll: false };
    assert.equal(bundleShown(bundle, SHIPS, (id) => hasEntitlement(bundle, id)), false);
  });

  it('hides the bundle for the dev unlock-all flag', async () => {
    const dev = { owned: [], unlockAll: true };
    assert.equal(bundleShown(dev, SHIPS, (id) => hasEntitlement(dev, id)), false);
  });
});
