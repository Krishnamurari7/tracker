import AsyncStorage from '@react-native-async-storage/async-storage';
import { format, startOfWeek } from 'date-fns';

const STORAGE_KEY = '@examready/topper_article_reads_v1';

const FREE_WEEKLY_LIMIT = 2;

type WeekBucket = {
  weekStart: string;
  count: number;
};

function mondayKey(d: Date): string {
  return format(startOfWeek(d, { weekStartsOn: 1 }), 'yyyy-MM-dd');
}

async function readBucket(): Promise<WeekBucket | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeekBucket;
    if (parsed?.weekStart && typeof parsed.count === 'number') return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

async function writeBucket(bucket: WeekBucket): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(bucket));
}

export async function getTopperArticleOpensThisWeek(): Promise<number> {
  const currentStart = mondayKey(new Date());
  const bucket = await readBucket();
  if (!bucket || bucket.weekStart !== currentStart) return 0;
  return bucket.count;
}

export async function canOpenTopperArticleFreeTier(): Promise<boolean> {
  const n = await getTopperArticleOpensThisWeek();
  return n < FREE_WEEKLY_LIMIT;
}

export async function recordTopperArticleOpen(): Promise<void> {
  const currentStart = mondayKey(new Date());
  const bucket = await readBucket();
  if (!bucket || bucket.weekStart !== currentStart) {
    await writeBucket({ weekStart: currentStart, count: 1 });
    return;
  }
  await writeBucket({ weekStart: currentStart, count: bucket.count + 1 });
}

export const TOPPER_FREE_WEEKLY_ARTICLE_LIMIT = FREE_WEEKLY_LIMIT;
