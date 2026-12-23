import { usePaymentSheet } from '@stripe/stripe-react-native';
import React, { useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';

import { splitPriceLabel, useToast, useUpgradePrice } from '../../hooks';

import {
  activateComplimentary,
  completePurchase,
  initIapConnection,
  purchaseProduct,
  verifyApplePayment,
} from '../../services';
import {
  confirmChallengeUpgrade,
  upgradeChallengeToPro,
} from '../../services/challenge.service';
import { useChallengesStore } from '../../store';
import { COLORS, FONTS } from '../../theme';
import { CustomButton, Modal } from '../common';

interface UpgradeToProModalProps {
  visible: boolean;
  onClose: () => void;
  onUpgradeSuccess: () => void;
}

export const UpgradeToProModal: React.FC<UpgradeToProModalProps> = ({
  visible,
  onClose,
  onUpgradeSuccess,
}) => {
  const { selectedChallenge, fetchChallenges, selectChallenge } =
    useChallengesStore();
  const { showToast } = useToast();
  const {
    initPaymentSheet,
    presentPaymentSheet,
    loading: paymentLoading,
  } = usePaymentSheet();

  const [isProcessing, setIsProcessing] = useState(false);

  const {
    pricing,
    pricingFailed,
    reloadPricing,
    isComplimentary,
    sku: upgradeSku,
    priceLabel,
    isPricePending,
  } = useUpgradePrice(visible);
  const [priceAmount, priceCurrency] = splitPriceLabel(priceLabel ?? '');

  const initializePaymentSheet = async (
    clientSecret: string,
    currencyCode: string
  ) => {
    const { error } = await initPaymentSheet({
      merchantDisplayName: 'Health Bingo',
      paymentIntentClientSecret: clientSecret,
      allowsDelayedPaymentMethods: true,
      defaultBillingDetails: { name: 'Plan Upgrade' },
      googlePay: {
        merchantCountryCode: 'AU',
        testEnv: __DEV__,
        currencyCode,
      },
    });

    if (error) {
      showToast(`Failed to initialise payment: ${error.message || error.code}`, 'error');
      return false;
    }
    return true;
  };

  const handleUpgrade = async () => {
    if (!selectedChallenge) return;

    setIsProcessing(true);
    try {
      if (isComplimentary) {
        const result = await activateComplimentary(
          selectedChallenge.id,
          'upgrade'
        );

        if (result.success) {
          await fetchChallenges();
          selectChallenge(selectedChallenge.id);
          onUpgradeSuccess();
        } else {
          showToast(result.error || 'Upgrade failed', 'error');
          reloadPricing();
        }
        return;
      }

      if (Platform.OS === 'ios') {
        if (!upgradeSku) {
          showToast('This upgrade is not available for purchase', 'error');
          return;
        }

        await initIapConnection();
        const purchase = await purchaseProduct(upgradeSku);

        const receipt = purchase.transactionReceipt;
        if (!receipt) {
          showToast('No purchase receipt received', 'error');
          setIsProcessing(false);
          return;
        }

        const appleResult = await verifyApplePayment(
          selectedChallenge.id,
          receipt
        );

        if (appleResult.success) {
          await completePurchase(purchase);
          showToast('Upgraded to Pro!', 'success');
          await fetchChallenges();
          selectChallenge(selectedChallenge.id);
          onUpgradeSuccess();
        } else {
          showToast(appleResult.error || 'Upgrade verification failed', 'error');
        }
        setIsProcessing(false);
        return;
      }

      const { payment_intent_id, client_secret, currency } =
        await upgradeChallengeToPro(selectedChallenge.id);

      const isInitialized = await initializePaymentSheet(
        client_secret,
        currency
      );
      if (!isInitialized) {
        setIsProcessing(false);
        return;
      }

      const { error } = await presentPaymentSheet();
      if (error) {
        if (error.code !== 'Canceled') {
          showToast(`Payment failed: ${error.message || error.code}`, 'error');
        }
        setIsProcessing(false);
        return;
      }

      const result = await confirmChallengeUpgrade(
        selectedChallenge.id,
        payment_intent_id
      );

      if (result.success) {
        showToast('Upgraded to Pro!', 'success');
        await fetchChallenges();
        selectChallenge(selectedChallenge.id);
        onUpgradeSuccess();
      } else {
        showToast(result.error || 'Upgrade confirmation failed', 'error');
      }
    } catch (error: any) {
      if (error?.code === 'E_USER_CANCELLED') {
        return;
      }
      console.error('Upgrade error:', error);
      onClose();
      showToast('An error occurred during upgrade', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  if (!selectedChallenge) return null;

  const features = [
    { icon: 'people', text: 'Up to 20 players, 16-week max' },
    { icon: 'monitor-weight', text: 'Weight tracking & % progress' },
    { icon: 'military-tech', text: 'Weight loss badges' },
  ];

  return (
    <Modal visible={visible} onClose={onClose} widthPercentage={90}>
      <View style={styles.hero}>
        <View style={styles.iconCircle}>
          <Icon name="workspace-premium" size={32} color={COLORS.primary.blue} />
        </View>
        <Text style={styles.title}>Upgrade to Pro</Text>
        <Text style={styles.subtitle}>Unlock the full weight loss experience</Text>
      </View>

      <View style={styles.priceCard}>
        <View style={styles.planInfo}>
          <Text style={styles.planName}>Pro Plan</Text>
          <Text style={styles.planSub}>Best for weight loss challenges</Text>
        </View>
        {!!priceLabel && (
          <View style={styles.priceTag}>
            <Text
              style={styles.priceAmount}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {priceAmount}
            </Text>
            {!!priceCurrency && (
              <Text style={styles.priceCurrency}>{priceCurrency}</Text>
            )}
          </View>
        )}
      </View>

      <View style={styles.featureList}>
        {features.map(({ icon, text }) => (
          <View key={text} style={styles.featureRow}>
            <View style={styles.featureIconWrap}>
              <Icon name={icon} size={16} color={COLORS.primary.blue} />
            </View>
            <Text style={styles.featureText}>{text}</Text>
          </View>
        ))}
      </View>

      {!isComplimentary && !pricingFailed && (
        <Text style={styles.note}>
          {!isPricePending
            ? `Pay only the ${priceAmount} difference from your current Premium plan.`
            : 'Pay only the difference from your current Premium plan.'}
        </Text>
      )}

      <CustomButton
        text={pricingFailed ? 'Try Again' : 'Upgrade Now'}
        onPress={pricingFailed ? reloadPricing : handleUpgrade}
        variant="primary"
        buttonStyle={styles.upgradeButton}
        loading={isProcessing || paymentLoading || (!pricing && !pricingFailed)}
      />
      <TouchableOpacity onPress={onClose} style={styles.cancelLink}>
        <Text style={styles.cancelText}>Maybe later</Text>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    marginBottom: 20,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.gray.light,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontFamily: FONTS.family.poppinsBold,
    color: COLORS.text.primary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.text.secondary,
    textAlign: 'center',
    marginTop: 4,
  },
  priceCard: {
    backgroundColor: COLORS.gray.light,
    borderColor: COLORS.gray.lightMedium,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  planName: {
    fontSize: 16,
    fontFamily: FONTS.family.poppinsBold,
    color: COLORS.primary.blue,
  },
  planSub: {
    fontSize: 12,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.gray.mediumDark,
    fontStyle: 'italic',
    marginTop: 2,
  },
  planInfo: {
    flex: 1,
    marginRight: 12,
  },
  priceTag: {
    alignItems: 'flex-end',
    maxWidth: '50%',
  },
  priceAmount: {
    fontSize: 26,
    fontFamily: FONTS.family.poppinsBold,
    color: COLORS.primary.blue,
    lineHeight: 30,
  },
  priceCurrency: {
    fontSize: 11,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.gray.mediumDark,
  },
  featureList: {
    marginBottom: 16,
    gap: 10,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  featureIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.gray.light,
    justifyContent: 'center',
    alignItems: 'center',
  },
  featureText: {
    fontSize: 14,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.text.primary,
    flex: 1,
  },
  note: {
    fontSize: 12,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.text.secondary,
    marginBottom: 20,
    lineHeight: 17,
    textAlign: 'center',
  },
  upgradeButton: {
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.primary.blue,
    marginBottom: 4,
  },
  cancelLink: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontFamily: FONTS.family.poppinsMedium,
    color: COLORS.text.secondary,
  },
});
