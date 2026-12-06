import Purchases, { PURCHASES_ERROR_CODE, PRODUCT_CATEGORY, type CustomerInfo, type PurchasesStoreProduct } from 'react-native-purchases';
import { PurchaseSdkError, type CustomerSnapshot, type PurchasesSdk } from './types';

function snapshot(info: CustomerInfo): CustomerSnapshot {
  return { activeEntitlements: Object.keys(info.entitlements.active) };
}

function toSdkError(error: unknown): PurchaseSdkError {
  const e = error as { code?: unknown; userCancelled?: boolean | null; message?: string } | null;
  const message = e?.message ?? 'Purchase failed';
  if (e?.userCancelled || e?.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return new PurchaseSdkError('cancelled', message);
  if (e?.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return new PurchaseSdkError('pending', message);
  if (e?.code === PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR) return new PurchaseSdkError('already-owned', message);
  if (e?.code === PURCHASES_ERROR_CODE.NETWORK_ERROR) return new PurchaseSdkError('network', message);
  return new PurchaseSdkError('other', message);
}

/** The RevenueCat adapter. Ships are one-time (non-consumable) products, so they are read as NON_SUBSCRIPTION. */
export function createSdk(): PurchasesSdk {
  const products = new Map<string, PurchasesStoreProduct>();

  async function fetchProducts(ids: readonly string[]): Promise<PurchasesStoreProduct[]> {
    const found = await Purchases.getProducts([...ids], PRODUCT_CATEGORY.NON_SUBSCRIPTION);
    for (const product of found) products.set(product.identifier, product);
    return found;
  }

  return {
    configure(apiKey) {
      Purchases.configure({ apiKey });
    },
    async getCustomerSnapshot() {
      return snapshot(await Purchases.getCustomerInfo());
    },
    async getProducts(ids) {
      const found = await fetchProducts(ids);
      return found.map((product) => ({ id: product.identifier, priceString: product.priceString }));
    },
    async purchase(productId) {
      try {
        const product = products.get(productId) ?? (await fetchProducts([productId])).find((item) => item.identifier === productId);
        if (!product) throw new PurchaseSdkError('other', `Product ${productId} is not available in the store`);
        const result = await Purchases.purchaseStoreProduct(product);
        return snapshot(result.customerInfo);
      } catch (error) {
        throw error instanceof PurchaseSdkError ? error : toSdkError(error);
      }
    },
    async restore() {
      try {
        return snapshot(await Purchases.restorePurchases());
      } catch (error) {
        throw toSdkError(error);
      }
    },
    onCustomerUpdate(listener) {
      const handler = (info: CustomerInfo) => listener(snapshot(info));
      Purchases.addCustomerInfoUpdateListener(handler);
      return () => {
        Purchases.removeCustomerInfoUpdateListener(handler);
      };
    },
  };
}
