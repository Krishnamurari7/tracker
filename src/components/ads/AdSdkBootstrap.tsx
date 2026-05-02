import { useEffect } from 'react';

import { shouldShowAd } from '@/lib/adManager';
import { preloadInterstitialAd } from '@/services/interstitialAdService';
import { ensureMobileAdsInitialized } from '@/services/mobileAds';
import { useSubscriptionStore } from '@/stores/subscriptionStore';

/** Initializes AdMob and preloads an interstitial when the user is not premium. */
export function AdSdkBootstrap() {
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  useEffect(() => {
    if (isPremium || !shouldShowAd()) {
      return;
    }
    void (async () => {
      const ok = await ensureMobileAdsInitialized();
      if (ok) {
        await preloadInterstitialAd();
      }
    })();
  }, [isPremium]);

  return null;
}
