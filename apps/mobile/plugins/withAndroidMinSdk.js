// Android 8.0 (API 26) is the oldest Android this app can run on, and the
// build has to say so.
//
// React Native's default minimum is 24. VisionCamera hands a frame's pixels to
// JavaScript as an ArrayBuffer laid over a HardwareBuffer, and Nitro only
// compiles that path in when the minimum is 26 or more. Built at 24, the app
// installs, opens the camera, shows the preview - and every single frame then
// throws
//     Frame.getPixelBuffer(...): ArrayBuffer(HardwareBuffer) requires NDK API
//     26 or above! (minSdk >= 26)
// so nothing is ever recognised and nothing on the screen says why. Measured on
// the first Android build, 2026-11-29: 1,293 of those in the first minute.
//
// It is a compile-time switch, not a runtime check, so an Android 14 phone
// fails exactly like an Android 7 one would. Android 7.0 and 7.1 are the only
// versions given up.
//
// Expo's Gradle settings plugin reads `android.minSdkVersion` from
// gradle.properties into the version catalogue every module builds against.
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'android.minSdkVersion';
const MIN = '26';

module.exports = function withAndroidMinSdk(config) {
  return withGradleProperties(config, (cfg) => {
    const rest = cfg.modResults.filter((item) => !(item.type === 'property' && item.key === KEY));
    rest.push({ type: 'property', key: KEY, value: MIN });
    cfg.modResults = rest;
    return cfg;
  });
};
