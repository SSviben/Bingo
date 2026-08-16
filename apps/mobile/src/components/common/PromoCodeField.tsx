import { PROMO_CODE_LENGTH } from '@healthbingo/domain';
import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { COLORS, FONTS } from '../../theme';
import { CustomButton } from './Button';

interface PromoCodeFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  onValidate: () => void;
  isValid: boolean;
  isValidating: boolean;
}

export const PromoCodeField: React.FC<PromoCodeFieldProps> = ({
  value,
  onChangeText,
  onValidate,
  isValid,
  isValidating,
}) => {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Have a promo code?</Text>
      <View style={styles.inputRow}>
        <TextInput
          placeholder="Enter promo code"
          placeholderTextColor={COLORS.gray.mediumDark}
          value={value}
          onChangeText={onChangeText}
          style={styles.input}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={PROMO_CODE_LENGTH}
        />
        <CustomButton
          onPress={onValidate}
          disabled={isValidating || !value.trim()}
          loading={isValidating}
          variant={isValid ? 'primary' : 'outline'}
          buttonStyle={styles.validateButton}
          icon={
            <Icon
              name={isValid ? 'check-circle' : 'check'}
              size={20}
              color={isValid ? COLORS.primary.white : '#22C55E'}
            />
          }
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 24,
  },
  title: {
    fontSize: 16,
    fontFamily: FONTS.family.poppinsMedium,
    color: COLORS.text.primary,
    marginBottom: 12,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.gray.lightMedium,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.text.primary,
    backgroundColor: COLORS.primary.white,
  },
  validateButton: {
    width: 56,
    height: 48,
    minWidth: 56,
    maxWidth: 56,
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderRadius: 8,
    flexShrink: 0,
    flexGrow: 0,
  },
});
