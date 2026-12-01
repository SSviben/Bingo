import { useCallback, useState } from 'react';
import { Platform } from 'react-native';
import type { Purchase } from 'react-native-iap';
import {
  APPLE_IAP_PLAN_BY_PRODUCT_ID,
  APPLE_IAP_UPGRADE_PRODUCT_IDS,
} from '../config';
import {
  completePurchase,
  getPendingPurchases,
  initIapConnection,
  verifyApplePayment,
} from '../services';
import { useChallengesStore } from '../store';
import { Challenge } from '../types/challenge.type';

export interface RestoreResult {
  restored: number;
  unresolved: number;
}

// See docs/features/challenge-payments.md § "Restore purchases".
const findChallengeFor = (
  purchase: Purchase,
  challenges: Challenge[]
): Challenge | undefined => {
  const organized = challenges.filter(challenge => challenge.is_organizer);
  const candidates =
    APPLE_IAP_UPGRADE_PRODUCT_IDS.includes(purchase.productId)
      ? organized.filter(
          challenge =>
            challenge.plan === 'premium' && challenge.status !== 'unpaid'
        )
      : organized.filter(
          challenge =>
            challenge.status === 'unpaid' &&
            challenge.plan === APPLE_IAP_PLAN_BY_PRODUCT_ID[purchase.productId]
        );
  return candidates.length === 1 ? candidates[0] : undefined;
};

export const useRestorePurchases = () => {
  const { activeChallenges, fetchChallenges } = useChallengesStore();
  const [restoring, setRestoring] = useState(false);

  const restore = useCallback(async (): Promise<RestoreResult> => {
    if (Platform.OS !== 'ios') {
      return { restored: 0, unresolved: 0 };
    }

    setRestoring(true);
    try {
      await initIapConnection();
      const pending = (await getPendingPurchases()).filter(
        purchase => purchase.transactionReceipt
      );

      let restored = 0;
      const usedChallengeIds = new Set<string>();
      for (const purchase of pending) {
        const challenge = findChallengeFor(
          purchase,
          activeChallenges.filter(item => !usedChallengeIds.has(item.id))
        );
        if (!challenge) {
          continue;
        }
        const result = await verifyApplePayment(
          challenge.id,
          purchase.transactionReceipt
        );
        if (result.success) {
          usedChallengeIds.add(challenge.id);
          await completePurchase(purchase);
          restored += 1;
        }
      }

      fetchChallenges(true);
      return { restored, unresolved: pending.length - restored };
    } finally {
      setRestoring(false);
    }
  }, [activeChallenges, fetchChallenges]);

  return { restore, restoring };
};
