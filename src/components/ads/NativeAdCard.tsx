import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { NativeAd } from 'react-native-google-mobile-ads';

import { getAdUnitId, shouldShowAd } from '@/lib/adManager';
import { getMobileAdsModule } from '@/services/mobileAds';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

/**
 * Native ad styled like app cards. Renders nothing while loading, on error, or for premium users.
 */
export function NativeAdCard() {
  const adsModule = getMobileAdsModule();
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const { colors } = useAppTheme();
  const [nativeAd, setNativeAd] = useState<NativeAd | null>(null);

  useEffect(() => {
    if (isPremium || !shouldShowAd() || !adsModule) {
      return;
    }
    const NativeAdClass = adsModule.NativeAd;
    if (!NativeAdClass) {
      return;
    }
    let cancelled = false;
    let ad: NativeAd | null = null;
    (async () => {
      try {
        ad = await NativeAdClass.createForAdRequest(getAdUnitId('native'), {
          requestNonPersonalizedAdsOnly: true,
        });
        if (!cancelled) {
          setNativeAd(ad);
        } else {
          ad.destroy();
        }
      } catch {
        if (ad) ad.destroy();
      }
    })();
    return () => {
      cancelled = true;
      ad?.destroy();
    };
  }, [adsModule, isPremium]);

  if (isPremium || !shouldShowAd() || !nativeAd || !adsModule) {
    return null;
  }
  const NativeAdView = adsModule.NativeAdView;
  const NativeAsset = adsModule.NativeAsset;
  const NativeAssetType = adsModule.NativeAssetType;
  const NativeMediaView = adsModule.NativeMediaView;
  if (!NativeAdView || !NativeAsset || !NativeAssetType || !NativeMediaView) {
    return null;
  }

  return (
    <NativeAdView nativeAd={nativeAd} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.sponsored, { color: colors.textMuted }]}>Sponsored</Text>
      <NativeMediaView style={styles.media} resizeMode="cover" />
      <View style={styles.row}>
        {nativeAd.icon?.url ? (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: nativeAd.icon.url }} style={styles.icon} />
          </NativeAsset>
        ) : null}
        <View style={{ flex: 1 }}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <Text style={[styles.headline, { color: colors.text }]} numberOfLines={2}>
              {nativeAd.headline}
            </Text>
          </NativeAsset>
          <NativeAsset assetType={NativeAssetType.BODY}>
            <Text style={[styles.body, { color: colors.textMuted }]} numberOfLines={3}>
              {nativeAd.body}
            </Text>
          </NativeAsset>
        </View>
      </View>
      <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
        <View style={[styles.cta, { backgroundColor: colors.primary }]}>
          <Text style={styles.ctaLabel}>{nativeAd.callToAction || 'Learn more'}</Text>
        </View>
      </NativeAsset>
    </NativeAdView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginVertical: 4,
  },
  sponsored: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  media: {
    width: '100%',
    minHeight: 120,
    borderRadius: 12,
    marginBottom: 10,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  headline: {
    fontSize: 16,
    fontWeight: '800',
  },
  body: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
  },
  cta: {
    marginTop: 12,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  ctaLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
});
