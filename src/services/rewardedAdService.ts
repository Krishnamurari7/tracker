import type { RewardedAd } from 'react-native-google-mobile-ads';

import { getAdUnitId, shouldShowAd } from '@/lib/adManager';
import { grantAdReward24h, type AdRewardKind } from '@/lib/adRewardStorage';
import { ensureMobileAdsInitialized, getMobileAdsModule } from '@/services/mobileAds';

function loadRewarded(
  ad: RewardedAd,
  AdEventType: { ERROR: string },
  RewardedAdEventType: { LOADED: string }
): Promise<boolean> {
  const eventfulAd = ad as RewardedAd & {
    addAdEventListener: (eventType: string, listener: () => void) => () => void;
  };
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      unsubLoad();
      unsubErr();
      resolve(false);
    }, 14_000);
    const unsubLoad = eventfulAd.addAdEventListener(RewardedAdEventType.LOADED, () => {
      clearTimeout(t);
      unsubLoad();
      unsubErr();
      resolve(true);
    });
    const unsubErr = eventfulAd.addAdEventListener(AdEventType.ERROR, () => {
      clearTimeout(t);
      unsubLoad();
      unsubErr();
      resolve(false);
    });
    ad.load();
  });
}

/**
 * Presents a rewarded ad; on successful earn, grants the 24h perk in AsyncStorage.
 */
export async function showRewardedForPerk(perk: AdRewardKind): Promise<boolean> {
  if (!shouldShowAd()) {
    return false;
  }
  const ready = await ensureMobileAdsInitialized();
  if (!ready) {
    return false;
  }
  const adsModule = getMobileAdsModule();
  if (!adsModule) {
    return false;
  }
  const RewardedAdClass = adsModule.RewardedAd;
  const AdEventType = adsModule.AdEventType;
  const RewardedAdEventType = adsModule.RewardedAdEventType;
  if (!RewardedAdClass || !AdEventType || !RewardedAdEventType) {
    return false;
  }

  const ad = RewardedAdClass.createForAdRequest(getAdUnitId('rewarded'), {
    requestNonPersonalizedAdsOnly: true,
  });

  const loaded = await loadRewarded(ad, AdEventType, RewardedAdEventType);
  if (!loaded) {
    return false;
  }

  return new Promise((resolve) => {
    let earned = false;
    const unsubEarn = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      earned = true;
    });
    const unsubClose = ad.addAdEventListener(AdEventType.CLOSED, async () => {
      unsubEarn();
      unsubClose();
      if (earned) {
        await grantAdReward24h(perk);
      }
      resolve(earned);
    });
    ad.show().catch(() => {
      unsubEarn();
      unsubClose();
      resolve(false);
    });
  });
}
