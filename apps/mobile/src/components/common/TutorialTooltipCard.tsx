import React from 'react';
import {
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS } from '../../theme/colors';
import { FONTS } from '../../theme/fonts';

export const TUTORIAL_TOOLTIP_WIDTH = 280;

interface TutorialTooltipCardProps {
  title: string;
  description: string;
  primaryLabel: string;
  hidden: boolean;
  style: StyleProp<ViewStyle>;
  onLayout: (event: LayoutChangeEvent) => void;
  onSkip: () => void;
  onPrimary: () => void;
}

export const TutorialTooltipCard: React.FC<TutorialTooltipCardProps> = ({
  title,
  description,
  primaryLabel,
  hidden,
  style,
  onLayout,
  onSkip,
  onPrimary,
}) => (
  <View
    style={[styles.tooltip, style, hidden ? styles.hidden : null]}
    pointerEvents={hidden ? 'none' : 'auto'}
    onLayout={onLayout}
  >
    <Text style={styles.title}>{title}</Text>
    <Text style={styles.description}>{description}</Text>

    <View style={styles.buttonContainer}>
      <TouchableOpacity style={styles.skipButton} onPress={onSkip}>
        <Text style={styles.skipButtonText}>Skip</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.nextButton} onPress={onPrimary}>
        <Text style={styles.nextButtonText}>{primaryLabel}</Text>
      </TouchableOpacity>
    </View>
  </View>
);

const styles = StyleSheet.create({
  tooltip: {
    position: 'absolute',
    width: TUTORIAL_TOOLTIP_WIDTH,
    backgroundColor: COLORS.primary.white,
    borderRadius: 16,
    padding: 20,
    shadowColor: COLORS.primary.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  hidden: {
    opacity: 0,
  },
  title: {
    fontSize: 18,
    fontFamily: FONTS.family.poppinsSemiBold,
    color: COLORS.primary.black,
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.gray.darker,
    lineHeight: 20,
    marginBottom: 20,
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  skipButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.gray.medium,
    alignItems: 'center',
  },
  skipButtonText: {
    fontSize: 14,
    fontFamily: FONTS.family.poppinsMedium,
    color: COLORS.gray.darker,
  },
  nextButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: COLORS.primary.blue,
    alignItems: 'center',
  },
  nextButtonText: {
    fontSize: 14,
    fontFamily: FONTS.family.poppinsMedium,
    color: COLORS.primary.white,
  },
});
