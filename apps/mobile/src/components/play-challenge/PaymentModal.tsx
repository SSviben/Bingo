import { usePaymentSheet } from '@stripe/stripe-react-native';
import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { usePlanPrice, usePlans, useToast } from '../../hooks';
import {
  activateComplimentary,
  completePurchase,
  confirmPayment,
  getClientSecret,
  initIapConnection,
  purchaseProduct,
  verifyApplePayment,
} from '../../services';
import { useChallengesStore } from '../../store';
import { COLORS, FONTS } from '../../theme';
import { CustomButton, Modal } from '../common';

interface PaymentModalProps {
  visible: boolean;
  onClose: () => void;
  onPaymentSuccess: () => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  visible,
  onClose,
  onPaymentSuccess,
}) => {
  const { selectedChallenge, fetchChallenges, selectChallenge } =
    useChallengesStore();
  const { getPlanById } = usePlans();
  const { showToast } = useToast();
  const {
    initPaymentSheet,
    presentPaymentSheet,
    loading: paymentLoading,
  } = usePaymentSheet();

  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const planDetails = getPlanById(selectedChallenge?.plan || '');

  const {
    pricing,
    pricingFailed,
    reloadPricing,
    isComplimentary,
    sku: applePlanSku,
    priceLabel,
  } = usePlanPrice(selectedChallenge?.plan, planDetails?.price, visible);

  const initializePaymentSheet = async (
    client_secret: string,
    currencyCode: string
  ) => {
    const { error } = await initPaymentSheet({
      merchantDisplayName: 'Health Bingo',
      paymentIntentClientSecret: client_secret,
      allowsDelayedPaymentMethods: true,
      defaultBillingDetails: {
        name: 'Challenge Payment',
      },
      googlePay: {
        merchantCountryCode: 'AU',
        testEnv: __DEV__,
        currencyCode,
      },
    });

    if (error) {
      showToast(
        `Failed to initialize payment: ${error.message || error.code}`,
        'error'
      );
      return false;
    }

    return true;
  };

  const handleApplePurchase = async () => {
    if (!selectedChallenge) return;

    const productId = applePlanSku;
    if (!productId) {
      showToast('This plan is not available for purchase', 'error');
      return;
    }

    setIsProcessingPayment(true);
    try {
      await initIapConnection();
      const purchase = await purchaseProduct(productId);

      const receipt = purchase.transactionReceipt;
      if (!receipt) {
        showToast('No purchase receipt received', 'error');
        return;
      }

      const result = await verifyApplePayment(selectedChallenge.id, receipt);
      if (result.success) {
        await completePurchase(purchase);
        showToast('Payment successful!', 'success');
        await fetchChallenges();
        selectChallenge(selectedChallenge.id);
        onPaymentSuccess();
      } else {
        showToast(result.error || 'Payment verification failed', 'error');
      }
    } catch (error: any) {
      if (error?.code !== 'E_USER_CANCELLED') {
        showToast('Payment failed. Please try again.', 'error');
      }
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const handlePayNow = async () => {
    if (!selectedChallenge) return;

    if (isComplimentary) {
      setIsProcessingPayment(true);
      try {
        const result = await activateComplimentary(
          selectedChallenge.id,
          'purchase'
        );

        if (result.success) {
          await fetchChallenges();
          selectChallenge(selectedChallenge.id);
          onPaymentSuccess();
        } else {
          showToast(result.error || 'Could not activate the challenge', 'error');
          reloadPricing();
        }
      } finally {
        setIsProcessingPayment(false);
      }
    } else if (Platform.OS === 'ios') {
      // iOS uses Apple In-App Purchase (StoreKit) instead of Stripe — App Store
      // Guideline 3.1.1 requires IAP for all digital-content purchases on iOS.
      await handleApplePurchase();
    } else {
      setIsProcessingPayment(true);

      try {
        const intent = await getClientSecret(selectedChallenge.id);

        if (!intent) {
          showToast('Payment information not available', 'error');
          reloadPricing();
          setIsProcessingPayment(false);
          return;
        }

        const isInitialized = await initializePaymentSheet(
          intent.client_secret,
          intent.currency
        );

        if (!isInitialized) {
          setIsProcessingPayment(false);
          return;
        }

        const { error } = await presentPaymentSheet();

        if (error) {
          if (error.code !== 'Canceled') {
            showToast(
              `Payment failed: ${error.message || error.code
              }. Please try again.`,
              'error'
            );
          }
          setIsProcessingPayment(false);
          return;
        }

        try {
          if (intent.payment_intent_id) {
            const confirmResult = await confirmPayment(
              selectedChallenge.id,
              intent.payment_intent_id
            );

            if (confirmResult.success) {
              showToast('Payment successful!', 'success');
              await fetchChallenges();
              selectChallenge(selectedChallenge.id);
              onPaymentSuccess();
            } else {
              showToast(
                'Payment processed but failed to update status. Please contact support.',
                'info'
              );
            }
          } else {
            showToast('Payment successful!', 'success');
            await fetchChallenges();
            selectChallenge(selectedChallenge.id);
            onPaymentSuccess();
          }
        } catch (confirmError) {
          showToast(
            'Payment processed but failed to update status. Please contact support.',
            'info'
          );
        }
      } catch (error) {
        showToast('An error occurred during payment', 'error');
      } finally {
        setIsProcessingPayment(false);
      }
    }
  };

  if (!selectedChallenge) return null;

  let payButtonText = 'Pay Now';
  if (pricingFailed) {
    payButtonText = 'Try Again';
  } else if (isComplimentary) {
    payButtonText = 'Activate';
  }

  return (
    <Modal visible={visible} onClose={onClose} widthPercentage={90}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.modalContent}
      >
        <Text style={styles.modalTitle}>Payment</Text>

        <View style={styles.planContainerPayment}>
          <Text style={styles.planNameText}>{planDetails?.name || 'Plan'}</Text>
          <View style={styles.priceContainer}>
            {!!priceLabel && <Text style={styles.planPrice}>{priceLabel}</Text>}
          </View>
        </View>

        <View style={styles.modalButtonGroup}>
          <CustomButton
            text={payButtonText}
            onPress={pricingFailed ? reloadPricing : handlePayNow}
            variant="primary"
            buttonStyle={styles.payButton}
            loading={
              isProcessingPayment ||
              paymentLoading ||
              (!pricing && !pricingFailed)
            }
          />
          <CustomButton
            text="Cancel"
            onPress={onClose}
            variant="outline"
            buttonStyle={styles.cancelButton}
          />
        </View>
      </ScrollView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContent: {
    padding: 0,
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: FONTS.family.poppinsBold,
    color: COLORS.text.primary,
    marginBottom: 20,
    textAlign: 'center',
  },
  planContainerPayment: {
    backgroundColor: '#E8F5E8',
    borderColor: '#C8E6C9',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 24,
    position: 'relative',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  planNameText: {
    fontSize: 18,
    fontFamily: FONTS.family.poppinsBold,
    color: '#166534',
    flex: 1,
  },
  priceContainer: {
    alignItems: 'flex-end',
  },
  planPrice: {
    color: '#1E3A8A',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalButtonGroup: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  payButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
  },
  cancelButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
  },
});
