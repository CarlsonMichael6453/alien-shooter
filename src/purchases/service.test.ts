import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PREMIUM_ENTITLEMENTS, PREMIUM_PRODUCTS } from '../game/premium';
import { memoryStore } from '../ui/kv';
import { OWNED_CACHE_KEY, createPurchasesService } from './service';
import { PurchaseSdkError, type CustomerSnapshot, type PurchasesSdk } from './types';

/** A stand-in for RevenueCat: a tiny store that remembers purchases and grants entitlements like the dashboard setup does. */
function mockSdk(options: { owned?: string[]; failNext?: PurchaseSdkError; offline?: boolean; configureThrows?: boolean } = {}) {
  const entitlements = new Set<string>(options.owned ?? []);
  const listeners = new Set<(snapshot: CustomerSnapshot) => void>();
  const calls = { configure: 0, purchase: [] as string[], restore: 0 };
  let failNext = options.failNext;
  let offline = options.offline ?? false;
  const snap = (): CustomerSnapshot => ({ activeEntitlements: [...entitlements] });
  const GRANTS: Record<string, string[]> = {
    [PREMIUM_PRODUCTS.superpink]: [PREMIUM_ENTITLEMENTS.superpink],
    [PREMIUM_PRODUCTS.festive]: [PREMIUM_ENTITLEMENTS.festive],
    [PREMIUM_PRODUCTS.megadark]: [PREMIUM_ENTITLEMENTS.megadark],
    [PREMIUM_PRODUCTS.bundle]: [PREMIUM_ENTITLEMENTS.superpink, PREMIUM_ENTITLEMENTS.festive, PREMIUM_ENTITLEMENTS.megadark, PREMIUM_ENTITLEMENTS.all],
  };
  const sdk: PurchasesSdk = {
    configure() {
      calls.configure += 1;
      if (options.configureThrows) throw new Error('bad key');
    },
    async getCustomerSnapshot() {
      if (offline) throw new PurchaseSdkError('network');
      return snap();
    },
    async getProducts() {
      return [
        { id: PREMIUM_PRODUCTS.superpink, priceString: '€1,99' },
        { id: PREMIUM_PRODUCTS.bundle, priceString: '€3,99' },
        { id: PREMIUM_PRODUCTS.festive, priceString: '€1,99' },
      ];
    },
    async purchase(id) {
      calls.purchase.push(id);
      if (failNext) {
        const error = failNext;
        failNext = undefined;
        throw error;
      }
      for (const name of GRANTS[id] ?? []) entitlements.add(name);
      return snap();
    },
    async restore() {
      calls.restore += 1;
      return snap();
    },
    onCustomerUpdate(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    sdk,
    calls,
    setOffline: (value: boolean) => {
      offline = value;
    },
    /** A refund or a purchase on another device reaches the app through this. */
    pushUpdate: (active: string[]) => {
      entitlements.clear();
      for (const name of active) entitlements.add(name);
      for (const listener of listeners) listener(snap());
    },
  };
}

async function started(mock: ReturnType<typeof mockSdk>, kv = memoryStore()) {
  const service = createPurchasesService({ sdk: mock.sdk, apiKey: 'test_key' });
  await service.init(kv);
  // The store answers in the background. A restore or buy waits for it, so ask for the state through a no-op restore.
  return { service, kv };
}

async function settle(service: ReturnType<typeof createPurchasesService>) {
  for (let i = 0; i < 20 && service.getState().status === 'loading'; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('purchases service', () => {
  it('buys a single ship and grants only that ship', async () => {
    const mock = mockSdk();
    const { service } = await started(mock);
    await settle(service);
    assert.equal(service.getState().status, 'ready');
    const seen: string[][] = [];
    service.subscribe((state) => seen.push(state.owned));
    const outcome = await service.buy(PREMIUM_PRODUCTS.festive);
    assert.equal(outcome.kind, 'purchased');
    assert.deepEqual(service.getState().owned, [PREMIUM_PRODUCTS.festive]);
    assert.deepEqual(mock.calls.purchase, [PREMIUM_PRODUCTS.festive]);
    // Ownership is published before buy() resolves, so the screen can select the ship right away.
    assert.deepEqual(seen.at(-1), [PREMIUM_PRODUCTS.festive]);
  });

  it('buys the bundle and unlocks all three ships', async () => {
    const mock = mockSdk();
    const { service } = await started(mock);
    const outcome = await service.buy(PREMIUM_PRODUCTS.bundle);
    assert.equal(outcome.kind, 'purchased');
    const owned = service.getState().owned;
    assert.ok(owned.includes(PREMIUM_PRODUCTS.bundle));
    assert.ok(owned.includes(PREMIUM_PRODUCTS.superpink));
    assert.ok(owned.includes(PREMIUM_PRODUCTS.festive));
    assert.ok(owned.includes(PREMIUM_PRODUCTS.megadark));
  });

  it('treats a bundle with only the bundle entitlement as owning every ship', async () => {
    const mock = mockSdk({ owned: [PREMIUM_ENTITLEMENTS.all] });
    const { service } = await started(mock);
    await settle(service);
    assert.deepEqual(service.getState().owned, [PREMIUM_PRODUCTS.bundle]);
    assert.equal((await service.buy(PREMIUM_PRODUCTS.megadark)).kind, 'already-owned');
    assert.equal(mock.calls.purchase.length, 0);
  });

  it('restores earlier purchases', async () => {
    const mock = mockSdk({ owned: [PREMIUM_ENTITLEMENTS.superpink, PREMIUM_ENTITLEMENTS.megadark] });
    const service = createPurchasesService({ sdk: mock.sdk, apiKey: 'k' });
    // No saved ownership, like a fresh install on a new phone.
    await service.init(null);
    const outcome = await service.restore();
    assert.equal(outcome.kind, 'restored');
    assert.equal(outcome.kind === 'restored' ? outcome.count : -1, 2);
    assert.equal(mock.calls.restore, 1);
    assert.deepEqual(service.getState().owned.sort(), [PREMIUM_PRODUCTS.megadark, PREMIUM_PRODUCTS.superpink].sort());
  });

  it('says so when there is nothing to restore', async () => {
    const mock = mockSdk();
    const service = createPurchasesService({ sdk: mock.sdk, apiKey: 'k' });
    await service.init(null);
    const outcome = await service.restore();
    assert.equal(outcome.kind, 'nothing');
    assert.equal(outcome.message, 'No purchases to restore.');
  });

  it('declines checkout with no keys and grants nothing', async () => {
    const mock = mockSdk();
    const service = createPurchasesService({ sdk: mock.sdk, apiKey: null });
    await service.init(memoryStore());
    assert.equal(service.getState().status, 'off');
    assert.deepEqual(await service.buy(PREMIUM_PRODUCTS.superpink), { kind: 'unavailable', message: 'Purchases are unavailable.' });
    assert.deepEqual(await service.restore(), { kind: 'unavailable', message: 'Purchases are unavailable.' });
    assert.equal(mock.calls.configure, 0);
    assert.equal(mock.calls.purchase.length, 0);
    assert.deepEqual(service.getState().owned, []);
  });

  it('declines checkout when there is no native store (web)', async () => {
    const service = createPurchasesService({ sdk: null, apiKey: 'k' });
    await service.init(memoryStore({ [OWNED_CACHE_KEY]: JSON.stringify([PREMIUM_PRODUCTS.festive]) }));
    assert.equal(service.getState().status, 'off');
    assert.deepEqual(service.getState().owned, []);
    assert.equal((await service.buy(PREMIUM_PRODUCTS.festive)).message, 'Purchases are unavailable.');
    assert.equal((await service.restore()).message, 'Purchases are unavailable.');
  });

  it('shows store prices once known and the default label before', async () => {
    const mock = mockSdk();
    const { service } = await started(mock);
    assert.equal(service.priceLabel(PREMIUM_PRODUCTS.superpink, '$1.99'), '$1.99');
    await settle(service);
    await service.restore();
    assert.equal(service.priceLabel(PREMIUM_PRODUCTS.superpink, '$1.99'), '€1,99');
    assert.equal(service.priceLabel(PREMIUM_PRODUCTS.bundle, '$3.99'), '€3,99');
    assert.equal(service.priceLabel(PREMIUM_PRODUCTS.megadark, '$1.99'), '$1.99');
  });

  it('stays quiet when the player cancels, and keeps ownership unchanged', async () => {
    const mock = mockSdk({ failNext: new PurchaseSdkError('cancelled') });
    const { service } = await started(mock);
    const outcome = await service.buy(PREMIUM_PRODUCTS.superpink);
    assert.equal(outcome.kind, 'cancelled');
    assert.equal(outcome.message, '');
    assert.deepEqual(service.getState().owned, []);
  });

  it('reports pending approval and failures without unlocking', async () => {
    const mock = mockSdk({ failNext: new PurchaseSdkError('pending') });
    const { service } = await started(mock);
    assert.equal((await service.buy(PREMIUM_PRODUCTS.superpink)).kind, 'pending');
    mock.calls.purchase.length = 0;
    const failing = mockSdk({ failNext: new PurchaseSdkError('other') });
    const second = (await started(failing)).service;
    assert.equal((await second.buy(PREMIUM_PRODUCTS.superpink)).kind, 'failed');
    assert.deepEqual(second.getState().owned, []);
  });

  it('turns an "already purchased" store answer into a restore', async () => {
    const mock = mockSdk({ owned: [], failNext: new PurchaseSdkError('already-owned') });
    // The store knows the purchase, the first snapshot did not: simulate by granting on restore.
    const original = mock.sdk.restore;
    mock.sdk.restore = async () => {
      mock.pushUpdate([PREMIUM_ENTITLEMENTS.superpink]);
      return original();
    };
    const { service } = await started(mock);
    const outcome = await service.buy(PREMIUM_PRODUCTS.superpink);
    assert.equal(outcome.kind, 'purchased');
    assert.deepEqual(service.getState().owned, [PREMIUM_PRODUCTS.superpink]);
  });

  it('does not double charge: a second buy while one is running is ignored', async () => {
    const mock = mockSdk();
    const { service } = await started(mock);
    const [a, b] = await Promise.all([service.buy(PREMIUM_PRODUCTS.superpink), service.buy(PREMIUM_PRODUCTS.superpink)]);
    assert.deepEqual([a.kind, b.kind].sort(), ['busy', 'purchased']);
    assert.equal(mock.calls.purchase.length, 1);
  });

  it('flags a purchase that did not grant an entitlement so the player can restore', async () => {
    const mock = mockSdk();
    const grant = mock.sdk.purchase;
    mock.sdk.purchase = async (id) => {
      await grant(id);
      return { activeEntitlements: [] };
    };
    const { service } = await started(mock);
    const outcome = await service.buy(PREMIUM_PRODUCTS.superpink);
    assert.equal(outcome.kind, 'failed');
    assert.match(outcome.message, /Restore purchases/);
  });

  it('keeps owned ships offline from the saved copy, and follows the store when it answers', async () => {
    const kv = memoryStore({ [OWNED_CACHE_KEY]: JSON.stringify([PREMIUM_PRODUCTS.megadark, 'junk']) });
    const mock = mockSdk({ offline: true });
    const service = createPurchasesService({ sdk: mock.sdk, apiKey: 'k' });
    await service.init(kv);
    assert.deepEqual(service.getState().owned, [PREMIUM_PRODUCTS.megadark]);
    await settle(service);
    assert.equal(service.getState().status, 'error');
    assert.deepEqual(service.getState().owned, [PREMIUM_PRODUCTS.megadark]);
    // Back online: a buy tries the store again and the store's answer wins.
    mock.setOffline(false);
    assert.equal((await service.buy(PREMIUM_PRODUCTS.superpink)).kind, 'purchased');
    assert.deepEqual(service.getState().owned, [PREMIUM_PRODUCTS.superpink]);
    assert.deepEqual(JSON.parse((await kv.getItem(OWNED_CACHE_KEY)) ?? '[]'), [PREMIUM_PRODUCTS.superpink]);
  });

  it('reports an unreachable store and a bad key without throwing', async () => {
    const offline = mockSdk({ offline: true });
    const service = createPurchasesService({ sdk: offline.sdk, apiKey: 'k' });
    await service.init(memoryStore());
    const outcome = await service.buy(PREMIUM_PRODUCTS.festive);
    assert.equal(outcome.kind, 'failed');
    const bad = mockSdk({ configureThrows: true });
    const second = createPurchasesService({ sdk: bad.sdk, apiKey: 'wrong' });
    await second.init(memoryStore());
    assert.equal((await second.restore()).kind, 'failed');
    assert.equal(second.getState().status, 'error');
  });

  it('blocks stale bundles, unknown products and items without a store price before checkout', async () => {
    const mock = mockSdk();
    const { service } = await started(mock);
    await settle(service);
    mock.pushUpdate([PREMIUM_ENTITLEMENTS.superpink]);
    for (const id of [PREMIUM_PRODUCTS.bundle, PREMIUM_PRODUCTS.megadark, 'unknown']) {
      assert.equal((await service.buy(id)).kind, 'unavailable');
    }
    assert.equal((await service.buy(PREMIUM_PRODUCTS.superpink)).kind, 'already-owned');
    assert.deepEqual(mock.calls.purchase, []);
  });

  it('a free native update keeps cached ownership without loading the store or test receipts', async () => {
    const kv = memoryStore({ [OWNED_CACHE_KEY]: JSON.stringify([PREMIUM_PRODUCTS.festive]) });
    const mock = mockSdk({ owned: [PREMIUM_ENTITLEMENTS.all] });
    const sandbox = createPurchasesService({ sdk: mock.sdk, apiKey: 'test_x', testStore: true });
    await sandbox.init(kv);
    await settle(sandbox);
    const free = createPurchasesService({ sdk: null, apiKey: null, keepNativeOwnership: true });
    await free.init(kv);
    assert.equal(free.getState().status, 'off');
    assert.deepEqual(free.getState().owned, [PREMIUM_PRODUCTS.festive]);
    assert.equal((await free.buy(PREMIUM_PRODUCTS.bundle)).kind, 'unavailable');
  });

  it('follows store updates such as a refund', async () => {
    const mock = mockSdk();
    const { service } = await started(mock);
    await service.buy(PREMIUM_PRODUCTS.festive);
    assert.deepEqual(service.getState().owned, [PREMIUM_PRODUCTS.festive]);
    mock.pushUpdate([]);
    assert.deepEqual(service.getState().owned, []);
    mock.pushUpdate([PREMIUM_ENTITLEMENTS.all]);
    assert.deepEqual(service.getState().owned, [PREMIUM_PRODUCTS.bundle]);
  });
});
