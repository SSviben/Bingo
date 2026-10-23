import { usePaymentSheet } from '@stripe/stripe-react-native';
import React, { useCallback, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { APPLE_IAP_PRODUCT_IDS } from '../../config';
import {
  applePriceLabel,
  useApplePrices,
  usePlans,
  usePromoCode,
  useToast,
} from '../../hooks';
import {
  completePurchase,
  confirmPayment,
  getClientSecret,
  initIapConnection,
  payWithPromoCode,
  purchaseProduct,
  verifyApplePayment,
} from '../../services';
import { useChallengesStore } from '../../store';
import { COLORS, FONTS } from '../../theme';
import { CustomButton, Modal, PromoCodeField } from '../common';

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

  const handleInvalidPromo = useCallback(
    (message: string) => showToast(message, 'error'),
    [showToast]
  );

  const {
    promoCode,
    setPromoCode,
    isValid: isValidatePromoCode,
    isValidating: isValidatingPromo,
    validateNow,
    reset: resetPromoCode,
  } = usePromoCode({ onInvalid: handleInvalidPromo });

  const planDetails = getPlanById(selectedChallenge?.plan || '');

  const applePlanSku =
    Platform.OS === 'ios'
      ? APPLE_IAP_PRODUCT_IDS[selectedChallenge?.plan as string]
      : undefined;
  const { prices: applePrices, failed: applePricesFailed } = useApplePrices(
    applePlanSku ? [applePlanSku] : []
  );
  const applePrice = applePlanSku
    ? applePriceLabel(applePrices[applePlanSku], applePricesFailed)
    : undefined;

  const initializePaymentSheet = async (client_secret: string) => {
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
        currencyCode: 'usd',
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

    const productId = APPLE_IAP_PRODUCT_IDS[selectedChallenge.plan as string];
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

    // Promo codes bypass Apple IAP, which App Store Guideline 3.1.1 does not
    // allow — restricted to Android until an App Store-compliant offer-code
    // flow is implemented for iOS (see docs/features/promo-codes.md).
    if (Platform.OS !== 'ios' && isValidatePromoCode) {
      if (!promoCode.trim()) {
        showToast('Please enter a promo code', 'error');
        return;
      }

      setIsProcessingPayment(true);
      try {
        const result = await payWithPromoCode(selectedChallenge.id, promoCode);

        if (result.success) {
          showToast('Payment successful!', 'success');
          await fetchChallenges();
          selectChallenge(selectedChallenge.id);
          onPaymentSuccess();
          resetPromoCode();
        } else {
          showToast(result.error || 'Payment failed', 'error');
        }
      } catch (error) {
        showToast('An error occurred during payment', 'error');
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
        const clientSecret = await getClientSecret(
          selectedChallenge.payment_intent_id as string
        );

        if (!clientSecret) {
          showToast('Payment information not available', 'error');
          setIsProcessingPayment(false);
          return;
        }

        const isInitialized = await initializePaymentSheet(clientSecret);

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
          if (selectedChallenge?.payment_intent_id) {
            const confirmResult = await confirmPayment(
              selectedChallenge.id,
              selectedChallenge.payment_intent_id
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

  const handleClose = () => {
    resetPromoCode();
    onClose();
  };

  if (!selectedChallenge) return null;

  return (
    <Modal visible={visible} onClose={handleClose} widthPercentage={90}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.modalContent}
      >
        <Text style={styles.modalTitle}>Payment</Text>

        <View style={styles.planContainerPayment}>
          <Text style={styles.planNameText}>{planDetails?.name || 'Plan'}</Text>
          <View style={styles.priceContainer}>
            {isValidatePromoCode ? (
              <>
                <Text style={styles.originalPrice}>
                  $
                  {planDetails?.price
                    ? (planDetails.price / 100).toFixed(2)
                    : '0.00'}{' '}
                  USD
                </Text>
                <Text style={styles.discountedPrice}>$0.00 USD</Text>
              </>
            ) : (
              <Text style={styles.planPrice}>
                {applePrice ??
                  `$${
                    planDetails?.price
                      ? (planDetails.price / 100).toFixed(2)
                      : '0.00'
                  } USD`}
              </Text>
            )}
          </View>
        </View>

        {Platform.OS !== 'ios' && (
          <PromoCodeField
            value={promoCode}
            onChangeText={setPromoCode}
            onValidate={validateNow}
            isValid={isValidatePromoCode}
            isValidating={isValidatingPromo}
          />
        )}

        <View style={styles.modalButtonGroup}>
          <CustomButton
            text={isValidatePromoCode ? 'Apply Promo & Pay' : 'Pay Now'}
            onPress={handlePayNow}
            variant="primary"
            buttonStyle={styles.payButton}
            loading={isProcessingPayment || paymentLoading}
          />
          <CustomButton
            text="Cancel"
            onPress={handleClose}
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
  originalPrice: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: 'bold',
    textDecorationLine: 'line-through',
    marginBottom: 2,
  },
  discountedPrice: {
    color: '#22C55E',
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
