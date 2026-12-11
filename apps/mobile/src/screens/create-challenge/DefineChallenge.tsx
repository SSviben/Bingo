import { useNavigation } from '@react-navigation/native';
import React, { useRef } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {
  BoardLayout,
  CategorySelector,
  DurationSelector,
  StartingDaySelector,
  TitleInput,
} from '../../components/challenge';
import { CustomButton, LoadingCard } from '../../components/common';
import { Header } from '../../components/create-challenge/Header';
import { DashboardHeader } from '../../components/dashboard';
import { SCREEN_NAMES } from '../../constants/screens';
import { useCategories, usePlans } from '../../hooks';
import { ChallengeCategory, useCreateStore } from '../../store';
import { COLORS, FONTS } from '../../theme';
import { resetToRoot } from '../../navigation/navigationRef';

export const DefineChallenge: React.FC = () => {
  const {
    plan,
    title,
    setTitle,
    duration,
    setDuration,
    cardSize,
    setCardSize,
    categoryId,
    setCategoryId,
    startingDayOfWeek,
    setStartingDayOfWeek,
    startImmediately,
  } = useCreateStore();

  const navigation = useNavigation();
  const { getPlanById } = usePlans();
  const { categories, loading } = useCategories();

  const scrollRef = useRef<ScrollView>(null);
  const titleSectionY = useRef(0);

  // On Android the window only resizes for the keyboard — it does not scroll the
  // focused input into view. Bring the title section to the top when it focuses
  // so the keyboard never covers it. (iOS is handled by automaticallyAdjustKeyboardInsets.)
  const handleTitleFocus = () => {
    if (Platform.OS !== 'android') return;
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: titleSectionY.current, animated: true });
    }, 100);
  };

  const selectedCategory = categories?.find(c => c.id === categoryId);
  const showProUpgradeHint = plan !== 'pro' && selectedCategory?.is_premium;

  const currentPlanName = getPlanById(plan as string)?.name ?? 'your plan';

  const handleTypeSelect = (typeId: string) => {
    setCategoryId(typeId);
  };

  const handleDurationChange = (duration: number) => {
    const maxWeeks = getPlanById(plan as string)?.maxWeek || 12;
    if (duration > maxWeeks) {
      setDuration(maxWeeks);
    } else if (duration < 1) {
      setDuration(1);
    } else {
      setDuration(duration);
    }
  };

  const handleLayoutSelect = (layoutId: number) => {
    setCardSize(layoutId);
  };

  const handleNext = () => {
    navigation.navigate(SCREEN_NAMES._CREATE_CHALLENGE.CARD_SETUP as never);
  };

  const handleBack = () => {
    navigation.navigate(SCREEN_NAMES._CREATE_CHALLENGE.CHOOSE_PLAN as never);
  };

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
      <Header
        title="Define Challenge"
        step={1}
        totalSteps={3}
        onBack={handleBack}
        bgColor={COLORS.gray.veryLight}
      />
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
      >
        <CategorySelector
          categories={categories as ChallengeCategory[]}
          categoryId={categoryId as string}
          handleTypeSelect={handleTypeSelect}
        />

        {showProUpgradeHint && (
          <View style={styles.proHintContainer}>
            <Icon name="info-outline" size={16} color="#7C3AED" style={styles.proHintIcon} />
            <View style={styles.proHintBody}>
              <Text style={styles.proHintTitle}>
                Make weight loss part of your challenge!
              </Text>
              <Text style={styles.proHintText}>
                With Pro, players can track their weight, monitor progress and
                earn weight loss badges on the leaderboard alongside their Bingo
                achievements.
              </Text>
              <TouchableOpacity
                onPress={handleBack}
                hitSlop={8}
                style={styles.proHintLink}
                accessibilityRole="link"
              >
                <Text style={styles.proHintLinkText}>Switch to Pro</Text>
                <Icon name="arrow-forward" size={14} color="#7C3AED" />
              </TouchableOpacity>
              <Text style={styles.proHintFootnote}>
                Or continue with {currentPlanName} without weight tracking.
              </Text>
            </View>
          </View>
        )}

        <View
          onLayout={e => {
            titleSectionY.current = e.nativeEvent.layout.y;
          }}
        >
          <TitleInput
            title={title}
            isEditable={true}
            setTitle={setTitle}
            onFocus={handleTitleFocus}
          />
        </View>

        <DurationSelector
          duration={duration}
          maxDuration={getPlanById(plan as string)?.maxWeek || 12}
          onChange={handleDurationChange}
        />

        <StartingDaySelector
          startingDayOfWeek={startingDayOfWeek}
          startImmediately={startImmediately}
          onChange={setStartingDayOfWeek}
        />

        <BoardLayout cardSize={cardSize} onPress={handleLayoutSelect} />

        <CustomButton
          text="Next: Create Week 1 Card"
          onPress={handleNext}
          buttonStyle={styles.nextButton}
          textStyle={styles.nextButtonText}
          disabled={
            title.length === 0 ||
            categoryId === null ||
            startingDayOfWeek === null
          }
        />
      </ScrollView>

      <LoadingCard
        visible={loading}
        message="Loading categories..."
        subMessage="Please wait a moment"
      />
    </>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    padding: 20,
    paddingBottom: 40,
    gap: 24,
  },
  nextButton: {
    height: 48,
  },
  nextButtonText: {
    fontSize: 14,
  },
  proHintContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F3E8FF',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  proHintIcon: {
    marginTop: 1,
  },
  proHintBody: {
    flex: 1,
    gap: 8,
  },
  proHintTitle: {
    fontFamily: FONTS.family.poppinsBold,
    fontSize: 13,
    color: '#7C3AED',
    lineHeight: 18,
  },
  proHintLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
  },
  proHintLinkText: {
    fontFamily: FONTS.family.poppinsBold,
    fontSize: 14,
    color: '#7C3AED',
    textDecorationLine: 'underline',
  },
  proHintFootnote: {
    fontFamily: FONTS.family.poppinsRegular,
    fontSize: 12,
    color: '#7C3AED',
    lineHeight: 16,
  },
  proHintText: {
    fontFamily: FONTS.family.poppinsRegular,
    fontSize: 13,
    color: '#7C3AED',
    lineHeight: 18,
  },
});
