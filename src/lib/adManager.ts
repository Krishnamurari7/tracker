import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { useSubscriptionStore } from '@/stores/subscriptionStore';

export type AdUnitKind = 'banner' | 'native' | 'interstitial' | 'rewarded';

/** Google's sample ad unit IDs (safe for development). */
const TEST_UNITS = {
  banner: Platform.select({
    ios: 'ca-app-pub-3940256099942544/2934735716',
    android: 'ca-app-pub-3940256099942544/6300978111',
    default: 'ca-app-pub-3940256099942544/6300978111',
  })!,
  native: Platform.select({
    ios: 'ca-app-pub-3940256099942544/3986624511',
    android: 'ca-app-pub-3940256099942544/2247696110',
    default: 'ca-app-pub-3940256099942544/2247696110',
  })!,
  interstitial: Platform.select({
    ios: 'ca-app-pub-3940256099942544/4411468910',
    android: 'ca-app-pub-3940256099942544/1033173712',
    default: 'ca-app-pub-3940256099942544/1033173712',
  })!,
  rewarded: Platform.select({
    ios: 'ca-app-pub-3940256099942544/1712485313',
    android: 'ca-app-pub-3940256099942544/5224354917',
    default: 'ca-app-pub-3940256099942544/5224354917',
  })!,
} as const;

type AdMobExtra = {
  banner_android?: string;
  banner_ios?: string;
  native_android?: string;
  native_ios?: string;
  interstitial_android?: string;
  interstitial_ios?: string;
  rewarded_android?: string;
  rewarded_ios?: string;
};

function extraAdmob(): AdMobExtra | undefined {
  const ex = Constants.expoConfig?.extra as { admob?: AdMobExtra } | undefined;
  return ex?.admob;
}

/**
 * Free users may see ads; premium users never should.
 * Web has no AdMob in this app — treat as no ads.
 */
export function shouldShowAd(): boolean {
  if (Platform.OS === 'web') return false;
  return !useSubscriptionStore.getState().isPremium;
}

/**
 * Resolves the ad unit for the current platform.
 * In `__DEV__`, always uses Google test units. In production, uses `app.json` extra.admob when set.
 */
export function getAdUnitId(kind: AdUnitKind): string {
  if (__DEV__) {
    return TEST_UNITS[kind];
  }
  const admob = extraAdmob();
  const isIos = Platform.OS === 'ios';
  if (admob) {
    const key =
      kind === 'banner'
        ? isIos
          ? admob.banner_ios
          : admob.banner_android
        : kind === 'native'
          ? isIos
            ? admob.native_ios
            : admob.native_android
          : kind === 'interstitial'
            ? isIos
              ? admob.interstitial_ios
              : admob.interstitial_android
            : isIos
              ? admob.rewarded_ios
              : admob.rewarded_android;
    if (key && key.length > 0) {
      return key;
    }
  }
  return TEST_UNITS[kind];
}
