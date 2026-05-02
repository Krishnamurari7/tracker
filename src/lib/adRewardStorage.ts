import AsyncStorage from '@react-native-async-storage/async-storage';

const HOURS_24_MS = 24 * 60 * 60 * 1000;

export type AdRewardKind = 'focus_analytics' | 'dark_theme' | 'quote_share';

const KEYS: Record<AdRewardKind, string> = {
  focus_analytics: '@examready/ad_reward/focus_analytics_until',
  dark_theme: '@examready/ad_reward/dark_theme_until',
  quote_share: '@examready/ad_reward/quote_share_until',
};

async function readUntilMs(key: AdRewardKind): Promise<number | null> {
  const raw = await AsyncStorage.getItem(KEYS[key]);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export async function isAdRewardActive(kind: AdRewardKind): Promise<boolean> {
  const until = await readUntilMs(kind);
  return until != null && until > Date.now();
}

/** Grants the perk for 24 hours from now (overwrites any longer existing grant). */
export async function grantAdReward24h(kind: AdRewardKind): Promise<void> {
  const until = Date.now() + HOURS_24_MS;
  await AsyncStorage.setItem(KEYS[kind], String(until));
}

export async function clearExpiredAdRewards(): Promise<void> {
  const now = Date.now();
  await Promise.all(
    (Object.keys(KEYS) as AdRewardKind[]).map(async (k) => {
      const until = await readUntilMs(k);
      if (until != null && until <= now) {
        await AsyncStorage.removeItem(KEYS[k]);
      }
    }),
  );
}
