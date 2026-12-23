import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { COLORS, FONTS } from '../../theme';

interface FeatureItem {
  text: string;
  isLocked?: boolean;
}

type Feature = string | FeatureItem;

interface PriceCardProps {
  title: string;
  description: string;
  subtitle?: string;
  features: Feature[];
  buttonText: string;
  bgColor: string;
  borderColor: string;
  price: number;
  currency: string;
  applePrice?: string;
  hidePrice?: boolean;
  promoLabel?: string;
  titleColor: string;
  showHostPays?: boolean;
  onPress: () => void;
}

export const PriceCard: React.FC<PriceCardProps> = ({
  title,
  description,
  subtitle,
  features,
  buttonText,
  bgColor,
  borderColor,
  price,
  currency,
  applePrice,
  hidePrice = false,
  promoLabel,
  titleColor,
  showHostPays = true,
  onPress,
}) => {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: bgColor, borderColor: borderColor },
      ]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: titleColor }]}>{title}</Text>
        {!hidePrice && (
          <View style={styles.priceContainer}>
            {promoLabel ? (
              <Text style={styles.promoLabel} numberOfLines={1}>
                {promoLabel}
              </Text>
            ) : null}
            <Text style={styles.price}>{applePrice ?? `$${price} ${currency}`}</Text>
          </View>
        )}
      </View>

      <Text style={styles.description}>{description}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

      {showHostPays && (
        <View style={styles.hostPaysBanner}>
          <MaterialIcons name="group" size={14} color={titleColor} />
          <Text style={[styles.hostPaysText, { color: titleColor }]}>Host pays once — players join free</Text>
        </View>
      )}

      <View style={styles.featuresContainer}>
        {features.map((feature, index) => {
          const featureText =
            typeof feature === 'string' ? feature : feature.text;
          const isLocked = typeof feature === 'object' && feature.isLocked;

          return (
            <View key={index} style={styles.featureRow}>
              <Text style={styles.bullet}>• </Text>
              {isLocked ? (
                <Text style={styles.feature}>
                  <Text style={styles.featureLocked}>{featureText}</Text>
                  <Text style={styles.proLockBadge}> (Pro 🔒)</Text>
                </Text>
              ) : (
                <Text style={styles.feature}>{featureText}</Text>
              )}
            </View>
          );
        })}
      </View>

      <TouchableOpacity
        style={styles.button}
        activeOpacity={0.8}
        onPress={onPress}
      >
        <Text style={styles.buttonText}>{buttonText}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    width: '100%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 8,
    marginBottom: 8,
  },
  title: {
    fontSize: 18,
    fontFamily: FONTS.family.poppinsBold,
    textAlign: 'left',
  },
  description: {
    fontSize: 14,
    color: COLORS.gray.veryDark,
    marginBottom: 10,
    textAlign: 'left',
    lineHeight: 20,
  },
  hostPaysBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  hostPaysText: {
    fontSize: 14,
    fontFamily: FONTS.family.poppinsMedium,
    fontWeight: FONTS.weight.bold,
  },
  featuresContainer: {
    marginBottom: 10,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  bullet: {
    fontSize: 13,
    color: COLORS.gray.dark,
  },
  feature: {
    fontSize: 13,
    color: COLORS.gray.dark,
    textAlign: 'left',
    lineHeight: 18,
    flex: 1,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.gray.dark,
    fontStyle: 'italic',
    marginBottom: 8,
    marginTop: -4,
  },
  featureLocked: {
    textDecorationLine: 'line-through',
    color: COLORS.gray.mediumDark,
  },
  proLockBadge: {
    textDecorationLine: 'none',
    color: COLORS.gray.mediumDark,
    fontSize: 13,
  },
  button: {
    backgroundColor: COLORS.primary.green,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: COLORS.primary.white,
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  priceContainer: {
    flexShrink: 1,
    alignItems: 'flex-end',
  },
  promoLabel: {
    backgroundColor: COLORS.primary.pink,
    color: COLORS.primary.white,
    fontSize: 11,
    fontFamily: FONTS.family.poppinsBold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 2,
  },
  price: {
    color: COLORS.primary.blue,
    fontSize: 18,
    fontFamily: FONTS.family.poppinsBold,
  },
});
