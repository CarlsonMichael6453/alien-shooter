/** What the purchases service needs from a store SDK. The native adapter wraps react-native-purchases. */
export interface StoreProductInfo {
  id: string;
  /** Price already formatted for the player's store and currency, such as "$1.99". */
  priceString: string;
}

export interface CustomerSnapshot {
  /** Entitlement ids that are active right now. */
  activeEntitlements: string[];
}

export type SdkErrorKind = 'cancelled' | 'pending' | 'already-owned' | 'network' | 'other';

export class PurchaseSdkError extends Error {
  readonly kind: SdkErrorKind;
  constructor(kind: SdkErrorKind, message: string = kind) {
    super(message);
    this.name = 'PurchaseSdkError';
    this.kind = kind;
  }
}

export interface PurchasesSdk {
  configure(apiKey: string): Promise<void> | void;
  getCustomerSnapshot(): Promise<CustomerSnapshot>;
  getProducts(productIds: readonly string[]): Promise<StoreProductInfo[]>;
  /** Throws PurchaseSdkError on cancel, pending payment, and failure. */
  purchase(productId: string): Promise<CustomerSnapshot>;
  restore(): Promise<CustomerSnapshot>;
  /** Called when the store reports a new customer state. Returns an unsubscribe function. */
  onCustomerUpdate(listener: (snapshot: CustomerSnapshot) => void): () => void;
}

export type StoreStatus =
  /** Web, or a native build with no API key. Buy shows "Coming soon". */
  | 'off'
  | 'loading'
  | 'ready'
  | 'error';

export interface PurchasesState {
  status: StoreStatus;
  /** Product ids the player owns by purchase. */
  owned: string[];
  /** Localized prices by product id, once the store has answered. */
  prices: Record<string, string>;
}

export type BuyOutcome =
  | { kind: 'unavailable'; message: string }
  | { kind: 'purchased'; message: string }
  | { kind: 'already-owned'; message: string }
  | { kind: 'cancelled'; message: '' }
  | { kind: 'pending'; message: string }
  | { kind: 'busy'; message: '' }
  | { kind: 'failed'; message: string };

export type RestoreOutcome =
  | { kind: 'unavailable'; message: string }
  | { kind: 'restored'; message: string; count: number }
  | { kind: 'nothing'; message: string; count: 0 }
  | { kind: 'busy'; message: '' }
  | { kind: 'failed'; message: string };

export interface PurchasesService {
  getState(): PurchasesState;
  subscribe(listener: (state: PurchasesState) => void): () => void;
  /**
   * Starts the store. Resolves once saved ownership is loaded, before the network answers,
   * so the menu can show owned ships right away. Safe to call twice.
   */
  init(cache: { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> } | null): Promise<void>;
  /** Shows the store price when known, otherwise the fallback label. */
  priceLabel(productId: string, fallback: string): string;
  buy(productId: string): Promise<BuyOutcome>;
  restore(): Promise<RestoreOutcome>;
}
