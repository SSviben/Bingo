import { CategoryPlan, ChallengeStatus } from '../interfaces';
import { AppleInAppPurchase } from './appleIap.service';
import { getPaymentByStripePaymentId } from './database.service/payment.service';
import {
  ApplePurchaseMatch,
  listApplePurchaseMatches,
} from './pricingTier.service';

interface PayableChallenge {
  id: string;
  plan: CategoryPlan;
  status: string;
}

export interface ApplePurchaseSelection {
  match?: ApplePurchaseMatch;
  alreadyApplied: boolean;
  usedElsewhere: boolean;
}

const purchasedAt = (match: ApplePurchaseMatch) =>
  Number(match.purchase.purchase_date_ms ?? 0);

// See docs/features/challenge-payments.md § "Choosing the receipt entry".
export const selectApplePurchase = async (
  purchases: AppleInAppPurchase[],
  challenge: PayableChallenge
): Promise<ApplePurchaseSelection> => {
  const isUnpaid = challenge.status === ChallengeStatus.UNPAID;
  const canUpgrade = challenge.plan === CategoryPlan.PREMIUM && !isUnpaid;

  const matches = listApplePurchaseMatches(purchases, challenge.plan).sort(
    (a, b) => purchasedAt(b) - purchasedAt(a)
  );

  const selection: ApplePurchaseSelection = {
    alreadyApplied: false,
    usedElsewhere: false,
  };

  for (const match of matches) {
    const prior = await getPaymentByStripePaymentId(
      match.purchase.transaction_id
    );

    if (prior) {
      if (prior.challenge_id === challenge.id) {
        selection.alreadyApplied = true;
      } else {
        selection.usedElsewhere = true;
      }
      continue;
    }

    const isEligible = match.isUpgrade ? canUpgrade : isUnpaid;
    if (isEligible && !selection.match) {
      selection.match = match;
    }
  }

  return selection;
};
