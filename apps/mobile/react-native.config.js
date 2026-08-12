module.exports = {
  project: {
    ios: {},
    android: {},
  },
  assets: ['./src/assets/fonts/poppins/', './node_modules/react-native-vector-icons/Fonts/',],
  dependencies: {
    // iOS-only: keeps Google Play Billing out of the Android build (see docs/features/challenge-payments.md).
    'react-native-iap': {
      platforms: {
        android: null,
      },
    },
  },
};
