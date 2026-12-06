/**
 * Config plugin: sets the main Android activity's launchMode to "singleTop".
 * Expo's default is "singleTask", which can cancel a Google Play purchase while the player verifies
 * payment in another app. RevenueCat asks for "standard" or "singleTop".
 */
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withAndroidLaunchMode(config) {
  return withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    const activities = application?.activity ?? [];
    const main = activities.find((activity) => activity.$?.['android:name'] === '.MainActivity') ?? activities[0];
    if (main) main.$['android:launchMode'] = 'singleTop';
    return mod;
  });
};
