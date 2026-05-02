import AsyncStorage from '@react-native-async-storage/async-storage';
import { format } from 'date-fns';

import { supabase } from '@/lib/supabase';
import type { PreferredStudyPeriod } from '@/lib/userSettingsJson';
import type { AppLanguage } from '@/stores/settingsStore';
import type { Quote } from '@/types/database.types';

const DAILY_QUOTE_CACHE_KEY = '@examready/daily_quote_cache_v1';

type DailyQuoteCache = {
  /** ISO local calendar day yyyy-MM-dd */
  last_quote_date: string;
  quote_id: string;
};

export type QuoteFetchContext = {
  preferredStudyTime: PreferredStudyPeriod;
  /** e.g. first exam name snippet for soft-matching exam_tag */
  examHint: string | null;
};

function pickRandom<T>(items: T[]): T | null {
  if (items.length === 0) return null;
  const i = Math.floor(Math.random() * items.length);
  return items[i] ?? null;
}

/** Maps local hour + study habit to quote categories (mood/time). */
export function resolveQuoteCategoriesForNow(
  hour: number,
  preferredStudyTime: PreferredStudyPeriod,
): string[] {
  const byClock = (() => {
    if (hour >= 5 && hour < 12) return ['motivation', 'success'];
    if (hour >= 12 && hour < 17) return ['discipline', 'motivation'];
    if (hour >= 17 && hour < 22) return ['success', 'discipline'];
    return ['exam_specific', 'discipline'];
  })();

  const habitBias: Record<PreferredStudyPeriod, string> = {
    morning: 'motivation',
    afternoon: 'discipline',
    evening: 'success',
    night: 'exam_specific',
  };

  const bias = habitBias[preferredStudyTime];
  return [...new Set([bias, ...byClock])];
}

function normalizeExamHint(hint: string | null | undefined): string | null {
  if (!hint?.trim()) return null;
  return hint.trim().toUpperCase();
}

function matchesExamTag(quote: Quote, hint: string | null): boolean {
  if (!quote.exam_tag?.trim()) return true;
  if (!hint) return true;
  const tag = quote.exam_tag.trim().toUpperCase();
  return tag === hint || hint.includes(tag) || tag.includes(hint);
}

function filterByExamHint(rows: Quote[], hint: string | null): Quote[] {
  const filtered = rows.filter((q) => matchesExamTag(q, hint));
  return filtered.length > 0 ? filtered : rows;
}

export function quoteDisplayText(quote: Quote, language: AppLanguage): string {
  if (language === 'hi' && quote.text_hi?.trim()) {
    return quote.text_hi.trim();
  }
  return quote.text_en;
}

export function quoteShareMessage(quote: Quote, language: AppLanguage): string {
  const body = quoteDisplayText(quote, language);
  const author = quote.author?.trim() || 'Unknown';
  return `"${body}" — ${author} | via ExamReady app`;
}

async function readDailyCache(): Promise<DailyQuoteCache | null> {
  try {
    const raw = await AsyncStorage.getItem(DAILY_QUOTE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DailyQuoteCache & { date?: string; quoteId?: string };
    const last = parsed.last_quote_date ?? parsed.date;
    const qid = parsed.quote_id ?? parsed.quoteId;
    if (last && qid) return { last_quote_date: last, quote_id: qid };
  } catch {
    /* ignore */
  }
  return null;
}

async function writeDailyCache(lastQuoteDate: string, quoteId: string): Promise<void> {
  const payload: DailyQuoteCache = { last_quote_date: lastQuoteDate, quote_id: quoteId };
  await AsyncStorage.setItem(DAILY_QUOTE_CACHE_KEY, JSON.stringify(payload));
}

async function fetchQuoteById(id: string): Promise<Quote | null> {
  const { data, error } = await supabase.from('quotes').select('*').eq('id', id).eq('is_active', true).maybeSingle();
  if (error || !data) return null;
  return data;
}

export async function fetchQuotesPool(categories: string[]): Promise<Quote[]> {
  const { data, error } = await supabase
    .from('quotes')
    .select('*')
    .eq('is_active', true)
    .in('category', categories);
  if (error || !data?.length) return [];
  return data;
}

export async function fetchRandomQuoteFromPool(
  categories: string[],
  examHint: string | null,
): Promise<Quote | null> {
  const rows = await fetchQuotesPool(categories);
  if (rows.length === 0) return null;
  const hint = normalizeExamHint(examHint);
  const pool = filterByExamHint(rows, hint);
  return pickRandom(pool);
}

/** Resolves the “daily” quote: same calendar day until midnight (local), stored in AsyncStorage. */
export async function resolveDailyQuote(ctx: QuoteFetchContext): Promise<Quote | null> {
  const hour = new Date().getHours();
  const categories = resolveQuoteCategoriesForNow(hour, ctx.preferredStudyTime);
  const today = format(new Date(), 'yyyy-MM-dd');
  const cached = await readDailyCache();

  if (cached?.last_quote_date === today) {
    const existing = await fetchQuoteById(cached.quote_id);
    if (existing) return existing;
  }

  const picked = await fetchRandomQuoteFromPool(categories, ctx.examHint);
  if (picked) {
    await writeDailyCache(today, picked.id);
    return picked;
  }

  const fallback = await fetchRandomQuoteFromPool(['motivation', 'discipline', 'success', 'exam_specific'], ctx.examHint);
  if (fallback) {
    await writeDailyCache(today, fallback.id);
  }
  return fallback;
}

export async function fetchAnotherRandomQuote(
  ctx: QuoteFetchContext,
  excludeId?: string,
): Promise<Quote | null> {
  const hour = new Date().getHours();
  const categories = resolveQuoteCategoriesForNow(hour, ctx.preferredStudyTime);
  let rows = await fetchQuotesPool(categories);
  if (rows.length === 0) {
    rows = await fetchQuotesPool(['motivation', 'discipline', 'success', 'exam_specific']);
  }
  if (excludeId) {
    rows = rows.filter((r) => r.id !== excludeId);
  }
  const hint = normalizeExamHint(ctx.examHint);
  const pool = filterByExamHint(rows, hint);
  return pickRandom(pool.length > 0 ? pool : rows);
}
