import type { InterstitialAd } from 'react-native-google-mobile-ads';

import { getAdUnitId, shouldShowAd } from '@/lib/adManager';
import { ensureMobileAdsInitialized, getMobileAdsModule } from '@/services/mobileAds';

const MIN_INTERVAL_MS = 3 * 60 * 1000;
const MAX_PER_HOUR = 3;
const MAX_PER_SESSION = 5;

let sessionShowCount = 0;
let lastShowAt = 0;
const hourWindow: number[] = [];

let interstitial: InterstitialAd | null = null;
let interstitialLoaded = false;
let loadStarted = false;

function pruneHourWindow(now: number) {
  const cutoff = now - 60 * 60 * 1000;
  while (hourWindow.length && hourWindow[0]! < cutoff) {
    hourWindow.shift();
  }
}

function canShowByCaps(now: number): boolean {
  if (sessionShowCount >= MAX_PER_SESSION) return false;
  if (lastShowAt > 0 && now - lastShowAt < MIN_INTERVAL_MS) return false;
  pruneHourWindow(now);
  if (hourWindow.length >= MAX_PER_HOUR) return false;
  return true;
}

function recordShown(now: number) {
  sessionShowCount += 1;
  lastShowAt = now;
  pruneHourWindow(now);
  hourWindow.push(now);
}

function detachInterstitial() {
  interstitial = null;
  interstitialLoaded = false;
  loadStarted = false;
}

export async function preloadInterstitialAd(): Promise<void> {
  if (!shouldShowAd()) return;
  const ok = await ensureMobileAdsInitialized();
  if (!ok) return;
  const adsModule = getMobileAdsModule();
  if (!adsModule) return;
  if (loadStarted && interstitial) return;
  const InterstitialAdClass = adsModule.InterstitialAd;
  const AdEventType = adsModule.AdEventType;
  if (!InterstitialAdClass || !AdEventType) return;

  const ad = InterstitialAdClass.createForAdRequest(getAdUnitId('interstitial'), {
    requestNonPersonalizedAdsOnly: true,
  });
  interstitial = ad;
  loadStarted = true;
  interstitialLoaded = false;

  ad.addAdEventListener(AdEventType.LOADED, () => {
    interstitialLoaded = true;
  });
  ad.addAdEventListener(AdEventType.ERROR, () => {
    interstitialLoaded = false;
    detachInterstitial();
    void preloadInterstitialAd();
  });
  ad.addAdEventListener(AdEventType.CLOSED, () => {
    detachInterstitial();
    void preloadInterstitialAd();
  });

  ad.load();
}

async function ensureLoaded(timeoutMs: number): Promise<boolean> {
  if (interstitialLoaded && interstitial) return true;
  if (!interstitial) {
    await preloadInterstitialAd();
  }
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (interstitialLoaded && interstitial) return true;
    await new Promise((r) => setTimeout(r, 120));
  }
  return interstitialLoaded && interstitial != null;
}

/**
 * Shows an interstitial if frequency caps allow. Returns whether an ad was presented.
 */
export async function tryShowInterstitial(): Promise<boolean> {
  if (!shouldShowAd()) return false;
  const now = Date.now();
  if (!canShowByCaps(now)) return false;

  const ok = await ensureMobileAdsInitialized();
  if (!ok) return false;

  const loaded = await ensureLoaded(8000);
  if (!loaded || !interstitial) return false;

  try {
    await interstitial.show();
  } catch {
    return false;
  }
  recordShown(Date.now());
  return true;
}

export async function showTaskCompletionInterstitial(): Promise<void> {
  await tryShowInterstitial();
}

export async function showArticleOpenInterstitial(): Promise<void> {
  await tryShowInterstitial();
}

export async function showAfterFocusSessionInterstitial(): Promise<void> {
  await tryShowInterstitial();
}
