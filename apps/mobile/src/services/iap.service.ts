import type { EmitterSubscription } from 'react-native';
import {
  endConnection,
  finishTransaction,
  getPendingPurchasesIOS,
  getProducts,
  initConnection,
  type Product,
  type Purchase,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
} from 'react-native-iap';

// iOS-only StoreKit helper — the Android native module is deliberately unlinked in react-native.config.js.

export const initIapConnection = async (): Promise<void> => {
  await initConnection();
};

export const endIapConnection = async (): Promise<void> => {
  try {
    await endConnection();
  } catch {
    // ignore
  }
};

// Transactions Apple completed that the app never finished (verify call
// failed, app killed mid-purchase). They stay in the queue until finished.
export const getPendingPurchases = (): Promise<Purchase[]> =>
  getPendingPurchasesIOS();

// Fetches a single product's StoreKit metadata, including `localizedPrice` —
// Apple's price for the user's actual storefront (e.g. "$39.99" in AUD),
// which is what the native purchase sheet will show.
export const getProduct = async (sku: string): Promise<Product | undefined> => {
  const products = await getProductList([sku]);
  return products[0];
};

let productFetchQueue: Promise<unknown> = Promise.resolve();

// One StoreKit request at a time: the native module rejects an in-flight
// getItems with E_CANCELED as soon as a newer one starts.
export const getProductList = (skus: string[]): Promise<Product[]> => {
  const run = productFetchQueue.then(() => getProducts({ skus }));
  productFetchQueue = run.catch(() => undefined);
  return run;
};

// Promise-wraps a single consumable purchase. Resolves with the StoreKit
// purchase (whose `transactionReceipt` we send to the backend for validation),
// or rejects on error/cancellation.
export const purchaseProduct = async (sku: string): Promise<Purchase> => {
  // iOS's requestPurchase only recognizes a SKU already cached by a prior
  // getProducts call (react-native-iap RNIapIos.swift, StoreKit 1 mode) —
  // otherwise it rejects with E_DEVELOPER_ERROR "Invalid product ID."
  await getProduct(sku);

  return new Promise<Purchase>((resolve, reject) => {
    let purchaseSub: EmitterSubscription | undefined;
    let errorSub: EmitterSubscription | undefined;

    const cleanup = () => {
      purchaseSub?.remove();
      errorSub?.remove();
    };

    purchaseSub = purchaseUpdatedListener((purchase: Purchase) => {
      cleanup();
      resolve(purchase);
    });

    errorSub = purchaseErrorListener(error => {
      cleanup();
      reject(error);
    });

    requestPurchase({ sku }).catch(error => {
      cleanup();
      reject(error);
    });
  });
};

// Marks the transaction finished so StoreKit stops re-delivering it.
export const completePurchase = async (purchase: Purchase): Promise<void> => {
  await finishTransaction({ purchase, isConsumable: true });
};
