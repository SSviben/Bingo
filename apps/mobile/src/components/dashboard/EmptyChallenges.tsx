import React from 'react';
import { Dimensions, Image, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../../theme';
import { CustomButton } from '../common';

const DEVICE_WIDTH = Dimensions.get('window').width;
const DEVICE_HEIGHT = Dimensions.get('window').height;

interface Props {
  mode: 'active' | 'completed';
  handleJoinChallenge: () => void;
  handleHostChallenge: () => void;
}

export const EmptyChallenges: React.FC<Props> = ({
  mode,
  handleJoinChallenge,
  handleHostChallenge,
}) => {
  return (
    <View style={styles.container}>
      {mode === 'active' ? (
        <View style={styles.readyContainer}>
          <Text style={styles.readyHeadline}>Ready to play?</Text>
          <Text style={styles.readySubtitle}>
            Join a challenge from a friend or host one of your own.
          </Text>

          <View style={styles.imageContainer}>
            <Image
              source={require('../../assets/images/dashboard/phone-mockup.png')}
              style={styles.image}
              resizeMode="contain"
            />
          </View>

          <View style={styles.buttonColumn}>
            <CustomButton
              text="Join a Challenge  →"
              buttonStyle={styles.button}
              textStyle={styles.buttonText}
              onPress={handleJoinChallenge}
            />
            <CustomButton
              text="Host a Challenge  →"
              variant="outline"
              buttonStyle={[styles.button, styles.outlineButton]}
              textStyle={[styles.buttonText, styles.outlineButtonText]}
              onPress={handleHostChallenge}
            />
          </View>

          <Text style={styles.readyCaption}>
            Players join free. Hosts pay once.
          </Text>
        </View>
      ) : (
        <View style={styles.archivedContainer}>
          <Text style={styles.archivedTitle}>No Completed Challenges</Text>
          <Text style={styles.archivedSubtitle}>
            Your completed challenges will appear here
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    position: 'relative',
  },
  readyContainer: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  readyHeadline: {
    fontSize: 26,
    textAlign: 'center',
    fontFamily: FONTS.family.poppinsBold,
    color: COLORS.primary.blue,
  },
  readySubtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 20,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.gray.dark,
    marginTop: 8,
    paddingHorizontal: 12,
  },
  imageContainer: {
    width: DEVICE_WIDTH * 0.7,
    height: DEVICE_HEIGHT * 0.38,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 16,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  buttonColumn: {
    width: '100%',
    gap: 12,
  },
  button: {
    height: 50,
  },
  buttonText: {
    color: COLORS.primary.white,
    fontSize: 16,
    fontFamily: FONTS.family.poppinsMedium,
  },
  outlineButton: {
    backgroundColor: COLORS.primary.white,
    borderWidth: 1,
    borderColor: COLORS.primary.green,
  },
  outlineButtonText: {
    color: COLORS.primary.green,
  },
  readyCaption: {
    fontSize: 13,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.gray.dark,
    marginTop: 14,
    textAlign: 'center',
  },
  archivedContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  archivedTitle: {
    fontSize: FONTS.size['2xl'],
    fontFamily: FONTS.family.poppinsBold,
    color: COLORS.primary.blue,
    marginBottom: 8,
    textAlign: 'center',
  },
  archivedSubtitle: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.family.poppinsRegular,
    color: COLORS.gray.dark,
    textAlign: 'center',
  },
});
