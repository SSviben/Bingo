import axios from 'axios';
import { env } from '../config';

const PROD_VERIFY_URL = 'https://buy.itunes.apple.com/verifyReceipt';
const SANDBOX_VERIFY_URL = 'https://sandbox.itunes.apple.com/verifyReceipt';

// Apple status 21007 = a sandbox receipt was sent to the production endpoint.
const SANDBOX_RECEIPT_STATUS = 21007;

export interface AppleInAppPurchase {
  product_id: string;
  transaction_id: string;
  original_transaction_id?: string;
  purchase_date_ms?: string;
}

export interface VerifiedAppleReceipt {
  status: number;
  receipt?: { in_app?: AppleInAppPurchase[] };
  latest_receipt_info?: AppleInAppPurchase[];
}

// Verifies an App Store receipt (base64) against Apple. Tries production first,
// falling back to sandbox per Apple's recommended flow. Returns the verified
// payload; throws on a non-zero (failed) status.
export const verifyAppleReceipt = async (
  receiptData: string
): Promise<VerifiedAppleReceipt> => {
  const body = {
    'receipt-data': receiptData,
    // Required only for auto-renewable subscriptions; harmless to include.
    password: env.appleIapSharedSecret || undefined,
    'exclude-old-transactions': false,
  };

  let { data } = await axios.post<VerifiedAppleReceipt>(PROD_VERIFY_URL, body);

  if (data.status === SANDBOX_RECEIPT_STATUS) {
    ({ data } = await axios.post<VerifiedAppleReceipt>(SANDBOX_VERIFY_URL, body));
  }

  if (data.status !== 0) {
    throw new Error(`Apple receipt validation failed (status ${data.status})`);
  }

  return data;
};

// Flattens the purchases in a verified receipt (both `in_app` and the
// `latest_receipt_info` Apple may return).
export const getReceiptPurchases = (
  receipt: VerifiedAppleReceipt
): AppleInAppPurchase[] => [
  ...(receipt.receipt?.in_app ?? []),
  ...(receipt.latest_receipt_info ?? []),
];
