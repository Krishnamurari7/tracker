import { supabase } from '@/lib/supabase';
import type { AdminNotificationSegment } from '@/lib/adminConstants';
import type {
  AdminNotificationBroadcast,
  Chapter,
  Exam,
  PYQPaper,
  Profile,
  Quote,
  Subject,
  TablesInsert,
  TablesUpdate,
} from '@/types/database.types';

export type AdminDashboardStats = {
  total_users: number;
  dau: number;
  premium_users: number;
  total_revenue: number;
};

export async function fetchAdminDashboardStats(): Promise<AdminDashboardStats | null> {
  const { data, error } = await supabase.rpc('get_admin_dashboard_stats');
  if (error) throw error;
  if (!data || typeof data !== 'object') return null;
  const j = data as Record<string, unknown>;
  return {
    total_users: Number(j.total_users ?? 0),
    dau: Number(j.dau ?? 0),
    premium_users: Number(j.premium_users ?? 0),
    total_revenue: Number(j.total_revenue ?? 0),
  };
}

export async function adminListExams(search: string, category: string | null): Promise<Exam[]> {
  let q = supabase.from('exams').select('*').order('name', { ascending: true });
  if (category) {
    q = q.eq('category', category);
  }
  if (search.trim()) {
    const t = `%${search.trim()}%`;
    q = q.or(`name.ilike.${t},name_hindi.ilike.${t}`);
  }
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Exam[];
}

export async function adminUpsertExam(
  payload: TablesInsert<'exams'> & { id?: string },
): Promise<Exam> {
  if (payload.id) {
    const { id, ...rest } = payload;
    const { data, error } = await supabase.from('exams').update(rest).eq('id', id).select().single();
    if (error) throw error;
    return data as Exam;
  }
  const { data, error } = await supabase.from('exams').insert(payload).select().single();
  if (error) throw error;
  return data as Exam;
}

export async function adminDeleteExam(examId: string): Promise<void> {
  const { error } = await supabase.from('exams').delete().eq('id', examId);
  if (error) throw error;
}

export async function adminListSubjectsForExam(examId: string): Promise<Subject[]> {
  const { data, error } = await supabase
    .from('subjects')
    .select('*')
    .eq('exam_id', examId)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Subject[];
}

export async function adminUpsertSubject(
  payload: TablesInsert<'subjects'> & { id?: string },
): Promise<Subject> {
  if (payload.id) {
    const { id, ...rest } = payload;
    const { data, error } = await supabase.from('subjects').update(rest).eq('id', id).select().single();
    if (error) throw error;
    return data as Subject;
  }
  const { data, error } = await supabase.from('subjects').insert(payload).select().single();
  if (error) throw error;
  return data as Subject;
}

export async function adminDeleteSubject(subjectId: string): Promise<void> {
  const { error } = await supabase.from('subjects').delete().eq('id', subjectId);
  if (error) throw error;
}

export async function adminListChaptersForSubject(subjectId: string): Promise<Chapter[]> {
  const { data, error } = await supabase
    .from('chapters')
    .select('*')
    .eq('subject_id', subjectId)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Chapter[];
}

async function syncSubjectChapterCount(subjectId: string): Promise<void> {
  const { count, error } = await supabase
    .from('chapters')
    .select('id', { count: 'exact', head: true })
    .eq('subject_id', subjectId);
  if (error) return;
  await supabase.from('subjects').update({ total_chapters: count ?? 0 }).eq('id', subjectId);
}

export async function adminUpsertChapter(
  payload: TablesInsert<'chapters'> & { id?: string },
): Promise<Chapter> {
  let row: Chapter;
  if (payload.id) {
    const { id, ...rest } = payload;
    const { data, error } = await supabase.from('chapters').update(rest).eq('id', id).select().single();
    if (error) throw error;
    row = data as Chapter;
  } else {
    const { data, error } = await supabase.from('chapters').insert(payload).select().single();
    if (error) throw error;
    row = data as Chapter;
  }
  if (row.subject_id) {
    await syncSubjectChapterCount(row.subject_id);
  }
  return row;
}

export async function adminDeleteChapter(chapterId: string, subjectId: string): Promise<void> {
  const { error } = await supabase.from('chapters').delete().eq('id', chapterId);
  if (error) throw error;
  await syncSubjectChapterCount(subjectId);
}

export async function adminListQuotes(search: string): Promise<Quote[]> {
  let q = supabase.from('quotes').select('*').order('text_en', { ascending: true });
  if (search.trim()) {
    const t = `%${search.trim()}%`;
    q = q.or(`text_en.ilike.${t},text_hi.ilike.${t},author.ilike.${t}`);
  }
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Quote[];
}

export async function adminUpsertQuote(
  payload: TablesInsert<'quotes'> & { id?: string },
): Promise<Quote> {
  if (payload.id) {
    const { id, ...rest } = payload;
    const { data, error } = await supabase.from('quotes').update(rest).eq('id', id).select().single();
    if (error) throw error;
    return data as Quote;
  }
  const { data, error } = await supabase.from('quotes').insert(payload).select().single();
  if (error) throw error;
  return data as Quote;
}

export async function adminDeleteQuote(quoteId: string): Promise<void> {
  const { error } = await supabase.from('quotes').delete().eq('id', quoteId);
  if (error) throw error;
}

export async function adminListPyqPapers(examId: string): Promise<PYQPaper[]> {
  const { data, error } = await supabase
    .from('pyq_papers')
    .select('*')
    .eq('exam_id', examId)
    .order('year', { ascending: false })
    .order('uploaded_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as PYQPaper[];
}

export async function adminUpsertPyqPaper(
  payload: TablesInsert<'pyq_papers'> & { id?: string },
): Promise<PYQPaper> {
  if (payload.id) {
    const { id, ...rest } = payload;
    const { data, error } = await supabase.from('pyq_papers').update(rest).eq('id', id).select().single();
    if (error) throw error;
    return data as PYQPaper;
  }
  const { data, error } = await supabase.from('pyq_papers').insert(payload).select().single();
  if (error) throw error;
  return data as PYQPaper;
}

export async function adminDeletePyqPaper(paperId: string): Promise<void> {
  const { error } = await supabase.from('pyq_papers').delete().eq('id', paperId);
  if (error) throw error;
}

export async function adminListUsers(search: string): Promise<Profile[]> {
  let q = supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (search.trim()) {
    const t = `%${search.trim()}%`;
    q = q.or(`name.ilike.${t},email.ilike.${t}`);
  }
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function adminGetUser(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function adminUpdateUser(userId: string, patch: TablesUpdate<'profiles'>): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').update(patch).eq('id', userId).select().single();
  if (error) throw error;
  return data as Profile;
}

export async function adminListBroadcasts(): Promise<AdminNotificationBroadcast[]> {
  const { data, error } = await supabase
    .from('admin_notification_broadcasts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as AdminNotificationBroadcast[];
}

export async function adminCreateBroadcast(
  row: Omit<TablesInsert<'admin_notification_broadcasts'>, 'id' | 'created_at'>,
): Promise<AdminNotificationBroadcast> {
  const { data, error } = await supabase
    .from('admin_notification_broadcasts')
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return data as AdminNotificationBroadcast;
}

export async function adminInvokeDispatchNotification(body: {
  broadcast_id?: string;
  process_due?: boolean;
  force?: boolean;
}): Promise<{ error?: string; data?: unknown }> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token ?? null;
  const { data, error } = await supabase.functions.invoke('dispatch-admin-notification', {
    body,
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
  });
  if (error) {
    const e = error as { message?: string; context?: { json?: () => Promise<unknown>; text?: () => Promise<string> } };
    const fallback = e.message ?? 'Failed to invoke notification dispatcher';
    try {
      const response = e.context;
      if (response?.json) {
        const payload = (await response.json()) as { error?: string; message?: string };
        const msg = payload?.error ?? payload?.message;
        if (msg && msg.trim()) return { error: msg };
      }
      if (response?.text) {
        const txt = await response.text();
        if (txt?.trim()) return { error: txt };
      }
    } catch {
      // Ignore parse errors and fall back to SDK message.
    }
    return { error: fallback };
  }
  return { data };
}
