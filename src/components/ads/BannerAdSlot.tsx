import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { getAdUnitId, shouldShowAd } from '@/lib/adManager';
import { getMobileAdsModule } from '@/services/mobileAds';
import { useSubscriptionStore } from '@/stores/subscriptionStore';

const REFRESH_MS = 30_000;

/**
 * Standard 320×50 banner. Hidden for premium users and after repeated load failure (retries on refresh).
 */
export function BannerAdSlot() {
  const adsModule = getMobileAdsModule();
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const [refreshKey, setRefreshKey] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setRefreshKey((k) => k + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setFailed(false);
  }, [refreshKey]);

  if (isPremium || !shouldShowAd() || !adsModule) {
    return null;
  }

  if (failed) {
    return null;
  }
  const BannerAd = adsModule.BannerAd;
  const bannerSize = adsModule.BannerAdSize?.BANNER;
  if (!BannerAd || !bannerSize) {
    return null;
  }

  return (
    <View style={{ alignItems: 'center', overflow: 'hidden' }}>
      <BannerAd
        key={refreshKey}
        unitId={getAdUnitId('banner')}
        size={bannerSize}
        requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        onAdFailedToLoad={() => setFailed(true)}
      />
    </View>
  );
}
