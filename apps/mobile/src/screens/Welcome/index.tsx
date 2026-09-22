import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { Dimensions, Image, StyleSheet, Text, View } from 'react-native';
import { CustomButton } from '../../components/common';
import { SCREEN_NAMES } from '../../constants/screens';
import { useWelcomeScreenStore } from '../../store';
import { COLORS, FONTS } from '../../theme';

const DEVICE_WIDTH = Dimensions.get('window').width;
const DEVICE_HEIGHT = Dimensions.get('window').height;

export const WelcomeScreen: React.FC = () => {
  const navigation = useNavigation();
  const { setWelcomeScreenCompleted } = useWelcomeScreenStore();

  const handleGetStarted = () => {
    setWelcomeScreenCompleted(true);
    navigation.navigate(SCREEN_NAMES.AUTH as never);
  };

  return (
    <View style={styles.container}>
      <View style={styles.imageContainer}>
        <Image
          source={require('../../assets/images/welcome/logo.png')}
          style={styles.image}
          resizeMode="contain"
        />
      </View>

      <View style={styles.transitionIcon}>
        <Image
          source={require('../../assets/images/welcome/mark-1.png')}
          style={styles.markIcon}
        />
      </View>

      <View style={[styles.textContainer, { backgroundColor: COLORS.primary.green }]}>
        <Text style={[styles.title, { color: COLORS.primary.blue }]}>
          Join fun health challenges with friends and family.
        </Text>

        <View style={styles.buttonContainer}>
          <CustomButton
            text="GET STARTED"
            textStyle={styles.buttonText}
            buttonStyle={{
              ...styles.buttonStyle,
              backgroundColor: COLORS.primary.pink,
              width: '100%',
            }}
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
  },
  imageContainer: {
    width: DEVICE_WIDTH,
    height: DEVICE_HEIGHT * 0.4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: DEVICE_WIDTH,
    height: DEVICE_HEIGHT * 0.4,
    resizeMode: 'cover',
  },
  textContainer: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
    padding: 32,
  },
  title: {
    fontSize: 30,
    textAlign: 'center',
    lineHeight: 36,
    fontFamily: FONTS.family.poppinsSemiBold,
    fontWeight: 'bold',
    paddingHorizontal: 12,
  },
  buttonStyle: {
    height: 48,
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
  transitionIcon: {
    position: 'absolute',
    top: DEVICE_HEIGHT * 0.4 - 36,
    borderRadius: 16,
    zIndex: 1,
    alignSelf: 'center',
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  markIcon: {
    width: 72,
    height: 72,
    resizeMode: 'contain',
  },
});
