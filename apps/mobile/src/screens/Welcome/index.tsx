import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { Dimensions, Image, StyleSheet, Text, View } from 'react-native';
import { CustomButton } from '../../components/common';
import { SCREEN_NAMES } from '../../constants/screens';
import { useWelcomeScreenStore } from '../../store';
import { COLORS, FONTS } from '../../theme';

const DEVICE_WIDTH = Dimensions.get('window').width;
const LOGO_HEIGHT = Math.round((DEVICE_WIDTH * 385) / 612);
const MARK_SIZE = Math.min(Math.round(DEVICE_WIDTH * 0.3), 140);

export const WelcomeScreen: React.FC = () => {
  const navigation = useNavigation();
  const { setWelcomeScreenCompleted } = useWelcomeScreenStore();

  const handleGetStarted = () => {
    setWelcomeScreenCompleted(true);
    navigation.navigate(SCREEN_NAMES.AUTH as never);
  };

  return (
    <View style={styles.container}>
      <View style={styles.logoContainer}>
        <Image
          source={require('../../assets/images/welcome/logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
      </View>

      <View style={styles.content}>
        <Image
          source={require('../../assets/images/welcome/mark-1.png')}
          style={styles.markIcon}
          resizeMode="contain"
        />

        <Text style={styles.title}>
          Join fun health challenges with friends and family.
        </Text>

        <View style={styles.buttonContainer}>
          <CustomButton
            text="GET STARTED"
            textStyle={styles.buttonText}
            buttonStyle={styles.buttonStyle}
            onPress={handleGetStarted}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.primary.white,
    justifyContent: 'center',
    paddingVertical: 32,
  },
  logoContainer: {
    width: '100%',
    height: LOGO_HEIGHT,
    flexShrink: 1,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  content: {
    width: '100%',
    alignItems: 'center',
    gap: 24,
    paddingHorizontal: 32,
  },
  markIcon: {
    width: MARK_SIZE,
    height: MARK_SIZE,
  },
  title: {
    fontSize: 30,
    textAlign: 'center',
    lineHeight: 36,
    fontFamily: FONTS.family.poppinsSemiBold,
    fontWeight: 'bold',
    paddingHorizontal: 12,
    color: COLORS.primary.blue,
  },
  buttonStyle: {
    height: 48,
    width: '100%',
    backgroundColor: COLORS.primary.pink,
  },
  buttonText: {
    fontSize: 18,
    color: COLORS.primary.white,
  },
  buttonContainer: {
    flexDirection: 'row',
    width: DEVICE_WIDTH * 0.8,
    justifyContent: 'center',
  },
});
