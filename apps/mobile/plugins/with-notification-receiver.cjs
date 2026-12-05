const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const expoReceiver = 'expo.modules.notifications.service.NotificationsService';

/**
 * Removes expo-notifications' receiver, so Adwam's receiver in modules/adwam-notifications is the only one.
 * Adwam 1.1.0 and earlier set alarms addressed to Expo's receiver by name, and nothing can cancel them now.
 * With the receiver gone, Android drops them when they go off. Otherwise one could show a push at its old time
 * after a settings change moved it, such as ʿAṣr moved to the Ḥanafī time.
 * The app manifest wins over every library's, so the removal always applies.
 */
module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    AndroidConfig.Manifest.ensureToolsAvailable(mod.modResults);
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    application.receiver = (application.receiver ?? []).filter((receiver) => receiver.$['android:name'] !== expoReceiver);
    application.receiver.push({ $: { 'android:name': expoReceiver, 'tools:node': 'remove' } });
    return mod;
  });
