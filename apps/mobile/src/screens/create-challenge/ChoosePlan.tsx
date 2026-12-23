import { CategoryPlan, PricingTier } from '@healthbingo/domain';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { PriceCard } from '../../components/create-challenge';
import { DashboardHeader } from '../../components/dashboard';
import { SCREEN_NAMES } from '../../constants';
import {
  applePriceLabel,
  PENDING_PRICE_LABEL,
  useApplePrices,
  usePlans,
  usePricing,
} from '../../hooks';
import { useCardsStore, useCreateStore } from '../../store';
import { COLORS, FONTS } from '../../theme';
import { resetToRoot } from '../../navigation/navigationRef';

export const ChoosePlan: React.FC = () => {
  const navigation = useNavigation();
  const { setPlan, reset } = useCreateStore();
  const { setLoading: setCardsLoading } = useCardsStore();
  const { formatPrices } = usePlans();
  const {
    pricing,
    failed: pricingFailed,
    reload: reloadPricing,
  } = usePricing();
  const isComplimentary = pricing?.tier === PricingTier.COMPLIMENTARY;
  const appleSkus =
    Platform.OS === 'ios'
      ? Object.values(pricing?.plans ?? {}).flatMap(
          item => item?.apple_product_id ?? []
        )
      : [];
  const { prices: applePrices, failed: applePricesFailed } =
    useApplePrices(appleSkus);

  useEffect(() => {
    reset();
    setCardsLoading(false);
  }, [reset, setCardsLoading]);

  const handleCancel = () => {
    resetToRoot(SCREEN_NAMES.DASHBOARD);
  };

  return (
    <>
      <DashboardHeader
        title="Create Challenge"
        action={
          <TouchableOpacity onPress={handleCancel}>
            <Text style={{ color: COLORS.primary.green, marginRight: 4 }}>
              Cancel
            </Text>
          </TouchableOpacity>
        }
        showProfileIcon={false}
      />
      <View style={styles.container}>
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.priceCardsContainer}>
            <Text style={styles.title}>Choose how you want to play!</Text>
            {pricingFailed && (
              <TouchableOpacity onPress={reloadPricing}>
                <Text style={styles.retry}>
                  Prices could not be loaded. Tap to try again.
                </Text>
              </TouchableOpacity>
            )}
            {formatPrices?.map(plan => {
              const item = pricing?.plans[plan.id as CategoryPlan];
              const isPaidPlan = plan.price > 0;
              const sku =
                Platform.OS === 'ios' ? item?.apple_product_id : undefined;
              const pendingPrice =
                isPaidPlan && !pricing && !pricingFailed
                  ? PENDING_PRICE_LABEL
                  : undefined;
              return (
                <PriceCard
                  key={plan.id}
                  title={plan.name}
                  description={plan.description}
                  subtitle={plan.subtitle}
                  price={(item?.price ?? plan.price) / 100}
                  currency={pricing?.currency ?? plan.currency}
                  hidePrice={isPaidPlan && (isComplimentary || pricingFailed)}
                  promoLabel={isPaidPlan ? pricing?.promo_label : undefined}
                  applePrice={
                    sku
                      ? applePriceLabel(applePrices[sku], applePricesFailed)
                      : pendingPrice
                  }
                  features={plan.features}
                  buttonText={plan.buttonText}
                  bgColor={plan.bgColor}
                  borderColor={plan.borderColor}
                  titleColor={plan.titleColor}
                  showHostPays={plan.showHostPays}
                  onPress={() => {
                    setPlan(plan.id);
                    navigation.navigate(
                      SCREEN_NAMES._CREATE_CHALLENGE.DEFINE_CHALLENGE as never
                    );
                  }}
                />
              );
            })}
          </View>
        </ScrollView>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    width: '100%',
    paddingHorizontal: 20,
  },
  title: {
    fontFamily: FONTS.family.poppinsBold,
    color: COLORS.primary.blue,
    fontSize: FONTS.size.xl,
    fontWeight: FONTS.weight.bold,
    marginBottom: 8,
    marginTop: 16,
    textAlign: 'center',
  },
  retry: {
    color: COLORS.primary.green,
    fontSize: FONTS.size.sm,
    textAlign: 'center',
  },
  priceCardsContainer: {
    gap: 10,
  },
});
