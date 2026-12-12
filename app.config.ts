import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Azhurel',
  slug: 'alien-shooter',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  backgroundColor: '#070B14',
  userInterfaceStyle: 'dark',
  scheme: 'alien-shooter',
  ios: {
    supportsTablet: true,
    requireFullScreen: true,
    bundleIdentifier: 'com.koiflame.azhurel',
    infoPlist: {
      // The game only uses Apple's built-in encryption (HTTPS), which is exempt. Skips the export-compliance question on every upload.
      ITSAppUsesNonExemptEncryption: false,
    },
    backgroundColor: '#070B14',
  },
  android: {
    package: 'com.koiflame.azhurel',
    adaptiveIcon: {
      backgroundColor: '#120A24',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/favicon.png',
    backgroundColor: '#070B14',
    name: 'Azhurel',
    themeColor: '#070B14',
  },
  plugins: [
    ['expo-screen-orientation', { initialOrientation: 'PORTRAIT_UP' }],
    'expo-system-ui',
    // Launch screen: the Bloom Matriarch icon on the game's own dark ground. Without this the app opens on a white screen.
    // It only shows in preview and production builds, not in Expo Go or a development build.
    ['expo-splash-screen', { backgroundColor: '#070B14', image: './assets/splash-icon.png', imageWidth: 260 }],
    // Purchases: react-native-purchases links itself. This only changes the Android launchMode so a Play purchase isn't cancelled.
    './plugins/withAndroidLaunchMode',
  ],
  experiments: {
    baseUrl: '/alien-shooter',
  },
};

export default config;
