import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { shouldShowAd } from '@/lib/adManager';

let initialized = false;
type MobileAdsModule = typeof import('react-native-google-mobile-ads');
let mobileAdsModule: MobileAdsModule | null | undefined;

function isNativeAdsRuntimeSupported(): boolean {
  if (Platform.OS === 'web') return false;
  // Expo Go does not include the native Google Mobile Ads module.
  // appOwnership may be undefined in some environments, so also check executionEnvironment.
  const isExpoGoByOwnership = Constants.appOwnership === 'expo';
  const isExpoGoByExecution = Constants.executionEnvironment === 'storeClient';
  return !(isExpoGoByOwnership || isExpoGoByExecution);
}

export function getMobileAdsModule(): MobileAdsModule | null {
  if (!isNativeAdsRuntimeSupported()) {
    return null;
  }
  if (mobileAdsModule !== undefined) {
    return mobileAdsModule;
  }
  try {
    mobileAdsModule = require('react-native-google-mobile-ads') as MobileAdsModule;
  } catch {
    mobileAdsModule = null;
  }
  return mobileAdsModule;
}

/** Initializes the Google Mobile Ads SDK once. Returns false if ads are disabled (premium / web handled upstream). */
export async function ensureMobileAdsInitialized(): Promise<boolean> {
  if (!shouldShowAd()) {
    return false;
  }
  if (!isNativeAdsRuntimeSupported()) {
    return false;
  }
  if (initialized) {
    return true;
  }
  const adsModule = getMobileAdsModule();
  if (!adsModule) {
    return false;
  }
  const adsFactory = adsModule.default;
  if (typeof adsFactory !== 'function') {
    return false;
  }
  await adsFactory().initialize();
  initialized = true;
  return true;
}
