export const PAYMENT_EVENT_TYPES = new Set([
  'charge.succeeded',
  'charge.failed',
  'charge.updated',
  'payment_intent.succeeded',
  'payment_intent.payment_failed',
]);

// Payment rows that represent money actually taken, one row per purchase.
// Stripe writes several rows for a single purchase (charge.succeeded plus
// payment_intent.succeeded and charge.updated), so only charge.succeeded is
// counted or the totals would multiply. Apple IAP writes exactly one row per
// purchase, under its own type, and both its products are real revenue —
// omitting them is what made every iOS sale invisible in the dashboard.
export const REVENUE_PAYMENT_TYPES = [
  'charge.succeeded',
  'apple_iap.purchase',
  'apple_iap.upgrade',
];
