import { format, startOfWeek } from 'date-fns';

import { supabase } from '@/lib/supabase';
import type { Mentor, MentorContent } from '@/types/database.types';

export const MENTOR_FOLLOW_LIMIT_FREE = 2;
export const MENTOR_FOLLOW_LIMIT_PREMIUM = 5;
export const MENTOR_ARTICLES_PER_WEEK_FREE = 2;

export function getWeekStartDateString(d = new Date()): string {
  return format(startOfWeek(d, { weekStartsOn: 1 }), 'yyyy-MM-dd');
}

export function maxMentorFollows(isPremium: boolean): number {
  return isPremium ? MENTOR_FOLLOW_LIMIT_PREMIUM : MENTOR_FOLLOW_LIMIT_FREE;
}

export async function fetchMentors(): Promise<Mentor[]> {
  const { data, error } = await supabase
    .from('mentors')
    .select('*')
    .order('rating', { ascending: false, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as Mentor[];
}

export async function fetchFollowedMentorIds(userId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from('mentor_followers').select('mentor_id').eq('user_id', userId);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.mentor_id).filter(Boolean) as string[]);
}

export async function fetchFollowCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('mentor_followers')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (error) throw error;
  return count ?? 0;
}

export type FollowToggleResult =
  | { ok: true; following: boolean }
  | { ok: false; error: string; code?: 'LIMIT' | 'AUTH' };

async function applyMentorFollowerDelta(mentorId: string, delta: 1 | -1): Promise<void> {
  const { data: mentor, error: readErr } = await supabase
    .from('mentors')
    .select('followers_count')
    .eq('id', mentorId)
    .maybeSingle();
  if (readErr) throw readErr;

  const current = mentor?.followers_count ?? 0;
  const next = Math.max(0, current + delta);
  const { error: upErr } = await supabase
    .from('mentors')
    .update({ followers_count: next })
    .eq('id', mentorId);
  if (upErr) throw upErr;
}

export async function toggleMentorFollow(args: {
  userId: string;
  mentorId: string;
  currentlyFollowing: boolean;
  isPremium: boolean;
}): Promise<FollowToggleResult> {
  if (args.currentlyFollowing) {
    const { error } = await supabase
      .from('mentor_followers')
      .delete()
      .eq('user_id', args.userId)
      .eq('mentor_id', args.mentorId);
    if (error) return { ok: false, error: error.message };
    try {
      await applyMentorFollowerDelta(args.mentorId, -1);
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Could not update follower count' };
    }
    return { ok: true, following: false };
  }

  const limit = maxMentorFollows(args.isPremium);
  const n = await fetchFollowCount(args.userId);
  if (n >= limit) {
    return {
      ok: false,
      error: args.isPremium
        ? `You can follow up to ${limit} mentors.`
        : `Free plan: follow up to ${limit} mentors. Upgrade for more.`,
      code: 'LIMIT',
    };
  }

  const { error } = await supabase.from('mentor_followers').insert({
    user_id: args.userId,
    mentor_id: args.mentorId,
  });
  if (error) return { ok: false, error: error.message };
  try {
    await applyMentorFollowerDelta(args.mentorId, 1);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Could not update follower count' };
  }
  return { ok: true, following: true };
}

export async function fetchMentorById(mentorId: string): Promise<Mentor | null> {
  const { data, error } = await supabase.from('mentors').select('*').eq('id', mentorId).maybeSingle();
  if (error) throw error;
  return data as Mentor | null;
}

export async function countPublishedContentForMentor(mentorId: string): Promise<number> {
  const { count, error } = await supabase
    .from('mentor_content')
    .select('*', { count: 'exact', head: true })
    .eq('mentor_id', mentorId)
    .eq('published', true);
  if (error) throw error;
  return count ?? 0;
}

export async function fetchMentorContents(
  mentorId: string,
  contentType: MentorContent['content_type'],
): Promise<MentorContent[]> {
  let q = supabase
    .from('mentor_content')
    .select('*')
    .eq('mentor_id', mentorId)
    .eq('published', true)
    .order('created_at', { ascending: false });
  if (contentType) {
    q = q.eq('content_type', contentType);
  }
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as MentorContent[];
}

export async function fetchMentorContentById(contentId: string): Promise<MentorContent | null> {
  const { data, error } = await supabase
    .from('mentor_content')
    .select('*')
    .eq('id', contentId)
    .eq('published', true)
    .maybeSingle();
  if (error) throw error;
  return data as MentorContent | null;
}

export async function countDistinctOpensThisWeek(userId: string, weekStart: string): Promise<number> {
  const { data, error } = await supabase
    .from('mentor_article_week_opens')
    .select('mentor_content_id')
    .eq('user_id', userId)
    .eq('week_start', weekStart);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.mentor_content_id)).size;
}

export async function hasOpenedArticleThisWeek(
  userId: string,
  contentId: string,
  weekStart: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from('mentor_article_week_opens')
    .select('mentor_content_id')
    .eq('user_id', userId)
    .eq('mentor_content_id', contentId)
    .eq('week_start', weekStart)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

export type ArticleAccessResult =
  | { allowed: true; weekStart: string }
  | { allowed: false; weekStart: string; reason: 'LIMIT' | 'AUTH' };

export async function evaluateMentorArticleAccess(args: {
  userId: string | null;
  contentId: string;
  isPremium: boolean;
}): Promise<ArticleAccessResult> {
  const weekStart = getWeekStartDateString();
  if (!args.userId) {
    return { allowed: false, weekStart, reason: 'AUTH' };
  }
  if (args.isPremium) {
    return { allowed: true, weekStart };
  }
  if (await hasOpenedArticleThisWeek(args.userId, args.contentId, weekStart)) {
    return { allowed: true, weekStart };
  }
  const n = await countDistinctOpensThisWeek(args.userId, weekStart);
  if (n >= MENTOR_ARTICLES_PER_WEEK_FREE) {
    return { allowed: false, weekStart, reason: 'LIMIT' };
  }
  return { allowed: true, weekStart };
}

export async function recordMentorArticleOpen(userId: string, contentId: string, weekStart: string): Promise<void> {
  const { error } = await supabase.from('mentor_article_week_opens').upsert(
    {
      user_id: userId,
      mentor_content_id: contentId,
      week_start: weekStart,
    },
    { onConflict: 'user_id,mentor_content_id,week_start' },
  );
  if (error) throw error;
}

export async function fetchUserLikedContentIds(userId: string, contentIds: string[]): Promise<Set<string>> {
  if (!contentIds.length) return new Set();
  const { data, error } = await supabase
    .from('mentor_content_user_likes')
    .select('mentor_content_id')
    .eq('user_id', userId)
    .in('mentor_content_id', contentIds);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.mentor_content_id).filter(Boolean) as string[]);
}

export async function fetchUserSavedContentIds(userId: string, contentIds: string[]): Promise<Set<string>> {
  if (!contentIds.length) return new Set();
  const { data, error } = await supabase
    .from('mentor_content_user_saves')
    .select('mentor_content_id')
    .eq('user_id', userId)
    .in('mentor_content_id', contentIds);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.mentor_content_id).filter(Boolean) as string[]);
}

export async function setContentLiked(userId: string, contentId: string, liked: boolean): Promise<void> {
  if (liked) {
    const { error } = await supabase.from('mentor_content_user_likes').insert({
      user_id: userId,
      mentor_content_id: contentId,
    });
    if (error && error.code !== '23505') throw error;
  } else {
    const { error } = await supabase
      .from('mentor_content_user_likes')
      .delete()
      .eq('user_id', userId)
      .eq('mentor_content_id', contentId);
    if (error) throw error;
  }
}

export async function setContentSaved(userId: string, contentId: string, saved: boolean): Promise<void> {
  if (saved) {
    const { error } = await supabase.from('mentor_content_user_saves').insert({
      user_id: userId,
      mentor_content_id: contentId,
    });
    if (error && error.code !== '23505') throw error;
  } else {
    const { error } = await supabase
      .from('mentor_content_user_saves')
      .delete()
      .eq('user_id', userId)
      .eq('mentor_content_id', contentId);
    if (error) throw error;
  }
}
