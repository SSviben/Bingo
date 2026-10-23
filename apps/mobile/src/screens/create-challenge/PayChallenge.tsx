import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { usePaymentSheet } from '@stripe/stripe-react-native';
import React, { useCallback, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CustomButton, PromoCodeField } from '../../components/common';
import { DashboardHeader } from '../../components/dashboard';
import { APPLE_IAP_PRODUCT_IDS } from '../../config';
import { SCREEN_NAMES } from '../../constants';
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
  initIapConnection,
  payWithPromoCode,
  purchaseProduct,
  verifyApplePayment,
} from '../../services';
import { COLORS, FONTS } from '../../theme';
import { CreateChallengeStackParamList } from '../../types/navigation.type';

type ChallengePublishedRouteProp = RouteProp<
  CreateChallengeStackParamList,
  typeof SCREEN_NAMES._CREATE_CHALLENGE.PAY_CHALLENGE
>;

export const PayChallenge: React.FC = () => {
  const route = useRoute<ChallengePublishedRouteProp>();
  const { challenge } = route.params;
  const { showToast } = useToast();
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const navigation = useNavigation();
  const { initPaymentSheet, presentPaymentSheet, loading } = usePaymentSheet();
  const { getPlanById } = usePlans();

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
  } = usePromoCode({ onInvalid: handleInvalidPromo });

  const planDetails = getPlanById(challenge.plan as string);

  const applePlanSku =
    Platform.OS === 'ios'
      ? APPLE_IAP_PRODUCT_IDS[challenge.plan as string]
      : undefined;
  const { prices: applePrices, failed: applePricesFailed } = useApplePrices(
    applePlanSku ? [applePlanSku] : []
  );
  const applePrice = applePlanSku
    ? applePriceLabel(applePrices[applePlanSku], applePricesFailed)
    : undefined;

  const initializePaymentSheet = async () => {
    if (!challenge?.client_secret) {
      showToast('Payment information not available', 'error');
      return false;
    }

    const { error } = await initPaymentSheet({
      merchantDisplayName: 'Health Bingo',
      paymentIntentClientSecret: challenge.client_secret,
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
      console.log('Payment sheet initialization error:', error);
      showToast(
        `Failed to initialize payment: ${error.message || error.code}`,
        'error'
      );
      return false;
    }

    console.log('Payment sheet initialized successfully');
    return true;
  };

  const handleApplePurchase = async () => {
    const productId = APPLE_IAP_PRODUCT_IDS[challenge.plan as string];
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

      const result = await verifyApplePayment(challenge.id, receipt);
      if (result.success) {
        await completePurchase(purchase);
        showToast('Payment successful!', 'success');
        navigation.navigate(SCREEN_NAMES.DASHBOARD as never);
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
    // Promo codes bypass Apple IAP, which App Store Guideline 3.1.1 does not
    // allow — restricted to Android until an App Store-compliant offer-code
    // flow is implemented for iOS (see docs/features/promo-codes.md).
    if (Platform.OS !== 'ios' && isValidatePromoCode) {
      // Pay with promo code
      if (!promoCode.trim()) {
        showToast('Please enter a promo code', 'error');
        return;
      }

      setIsProcessingPayment(true);
      try {
        const result = await payWithPromoCode(challenge.id, promoCode);

        if (result.success) {
          showToast(`Payment successful!`, 'success');
          navigation.navigate(SCREEN_NAMES.DASHBOARD as never);
        } else {
          showToast(result.error || 'Payment failed', 'error');
        }
      } catch (error) {
        showToast('An error occurred during payment', 'error');
      } finally {
        setIsProcessingPayment(false);
      }
    } else if (Platform.OS === 'ios') {
      // iOS uses Apple In-App Purchase (StoreKit) instead of Stripe.
      await handleApplePurchase();
    } else {
      // Pay with Stripe (Android)
      setIsProcessingPayment(true);

      try {
        const isInitialized = await initializePaymentSheet();

        if (!isInitialized) {
          console.log('Payment sheet initialization failed');
          return;
        }

        const { error } = await presentPaymentSheet();

        if (error) {
          console.log('Stripe Payment Error:', error);
          if (error.code !== 'Canceled') {
            showToast(
              `Payment failed: ${error.message || error.code
              }. Please try again.`,
              'error'
            );
          }
        } else {
          // Payment succeeded, confirm with backend
          try {
            if (challenge?.payment_intent_id) {
              const confirmResult = await confirmPayment(
                challenge.id,
                challenge.payment_intent_id
              );

              if (confirmResult.success) {
                showToast('Payment successful!', 'success');
                navigation.navigate(SCREEN_NAMES.DASHBOARD as never);
              } else {
                showToast(
                  'Payment processed but failed to update status. Please contact support.',
                  'info'
                );
              }
            } else {
              showToast('Payment successful!', 'success');
              navigation.navigate(SCREEN_NAMES.DASHBOARD as never);
            }
          } catch (confirmError) {
            showToast(
              'Payment processed but failed to update status. Please contact support.',
              'info'
            );
          }
        }
      } catch (error) {
        showToast('An error occurred during payment', 'error');
      } finally {
        setIsProcessingPayment(false);
      }
    }
  };

  return (
    <>
      <DashboardHeader title="Challenge Published" showProfileIcon={false} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
      >
        <View style={styles.planContainer}>
          <View style={styles.planHeader}>
            <Text style={styles.planTitle}>{planDetails?.name || 'Plan'}</Text>
            <View style={styles.priceContainer}>
              {isValidatePromoCode ? (
                <>
                  <Text style={styles.originalPrice}>
                    ${((planDetails?.price ?? 0) / 100).toFixed(2)} USD
                  </Text>
                  <Text style={styles.discountedPrice}>$0.00 USD</Text>
                </>
              ) : (
                <Text style={styles.planPrice}>
                  {applePrice ??
                    `$${((planDetails?.price ?? 0) / 100).toFixed(2)} USD`}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.featuresContainer}>
            {planDetails?.features?.map((feature, index) => (
              <Text key={index} style={styles.featureText}>
                • {feature}
              </Text>
            ))}
          </View>
        </View>

        {challenge?.status === 'unpaid' && Platform.OS !== 'ios' && (
          <PromoCodeField
            value={promoCode}
            onChangeText={setPromoCode}
            onValidate={validateNow}
            isValid={isValidatePromoCode}
            isValidating={isValidatingPromo}
          />
        )}

        <View style={styles.buttonContainer}>
          <View style={styles.buttonRow}>
            {challenge?.status === 'unpaid' ? (
              <CustomButton
                text={isValidatePromoCode ? 'Apply Promo & Pay' : 'Pay Now'}
                onPress={handlePayNow}
                variant="primary"
                buttonStyle={styles.button}
                textStyle={styles.buttonText}
                loading={isProcessingPayment || loading}
              />
            ) : (
              <CustomButton
                text="Start Challenge"
                onPress={() =>
                  navigation.navigate(SCREEN_NAMES.DASHBOARD as never)
                }
                variant="primary"
                buttonStyle={styles.button}
                textStyle={{
                  ...styles.buttonText,
                  color: COLORS.primary.white,
                }}
              />
            )}
          </View>
        </View>
      </ScrollView>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 20,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    marginBottom: 30,
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 24,
    fontFamily: FONTS.family.poppinsBold,
    color: COLORS.text.primary,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.text.secondary,
    textAlign: 'center',
  },
  planContainer: {
    backgroundColor: '#E8F5E8',
    borderColor: '#C8E6C9',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 24,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  planTitle: {
    fontSize: 22,
    fontFamily: FONTS.family.poppinsBold,
    fontWeight: 'bold',
    color: '#166534',
    textAlign: 'left',
    flex: 1,
  },
  priceContainer: {
    alignItems: 'flex-end',
    marginLeft: 12,
  },
  planPrice: {
    color: '#1E3A8A',
    fontSize: 16,
    fontWeight: 'bold',
  },
  originalPrice: {
    color: '#9CA3AF',
    fontSize: 14,
    fontFamily: FONTS.family.poppinsRegular,
    fontWeight: 'bold',
    textDecorationLine: 'line-through',
    marginBottom: 2,
  },
  discountedPrice: {
    color: '#22C55E',
    fontSize: 16,
    fontFamily: FONTS.family.poppinsBold,
    fontWeight: 'bold',
  },
  featuresContainer: {
    marginBottom: 10,
  },
  featureRow: {
    marginBottom: 8,
  },
  featureBullet: {
    fontSize: 16,
    color: '#374151',
    marginBottom: 8,
    textAlign: 'left',
    lineHeight: 20,
  },
  featureText: {
    fontSize: 16,
    color: '#374151',
    marginBottom: 8,
    textAlign: 'left',
    lineHeight: 20,
  },
  buttonContainer: {
    width: '100%',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
  },
  buttonText: {
    fontSize: 14,
    fontFamily: FONTS.family.poppinsBold,
  },
});
