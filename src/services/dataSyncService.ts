import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

import { supabase } from '@/lib/supabase';
import type { UserSettingsJson } from '@/lib/userSettingsJson';
import { parseUserSettingsJson } from '@/lib/userSettingsJson';
import { useAuthStore } from '@/stores/authStore';
import type { Json } from '@/types/database.types';

/** Zustand persist keys + theme preference in AsyncStorage. */
export const SYNCABLE_STORAGE_KEYS = [
  'examready-settings',
  'examready-exams',
  'examready-study-logs',
  'examready-subscription',
  'examready-focus',
  'examready-tasks',
] as const;

const THEME_STORAGE_KEY = '@examready/theme-preference';

const CACHE_CLEAR_KEYS = [
  'examready-exams',
  'examready-study-logs',
  'examready-focus',
  'examready-tasks',
] as const;

export type SyncResult = { success: true } | { success: false; error: string };

async function readEntries(keys: readonly string[]): Promise<Record<string, string>> {
  const entries: Record<string, string> = {};
  await Promise.all(
    keys.map(async (k) => {
      const v = await AsyncStorage.getItem(k);
      if (v != null) entries[k] = v;
    }),
  );
  return entries;
}

export async function backupLocalStoresToCloud(): Promise<SyncResult> {
  const uid = useAuthStore.getState().user?.id ?? useAuthStore.getState().session?.user?.id;
  if (!uid) return { success: false, error: 'Not signed in' };

  try {
    const { data: profile, error: fetchErr } = await supabase.from('profiles').select('settings_json').eq('id', uid).maybeSingle();
    if (fetchErr) throw fetchErr;

    const prev = parseUserSettingsJson(profile?.settings_json);
    const entries = await readEntries(SYNCABLE_STORAGE_KEYS);
    const themePref = await AsyncStorage.getItem(THEME_STORAGE_KEY);
    if (themePref) entries[THEME_STORAGE_KEY] = themePref;

    const nextJson: UserSettingsJson = {
      ...prev,
      cloud_backup: {
        version: 1,
        updated_at: new Date().toISOString(),
        entries,
      },
    };

    const { error: upErr } = await supabase.from('profiles').update({ settings_json: nextJson as Json }).eq('id', uid);
    if (upErr) throw upErr;

    await useAuthStore.getState().refreshSession();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Backup failed' };
  }
}

export async function restoreLocalStoresFromCloud(): Promise<SyncResult> {
  const uid = useAuthStore.getState().user?.id ?? useAuthStore.getState().session?.user?.id;
  if (!uid) return { success: false, error: 'Not signed in' };

  try {
    const { data: profile, error: fetchErr } = await supabase.from('profiles').select('settings_json').eq('id', uid).maybeSingle();
    if (fetchErr) throw fetchErr;

    const parsed = parseUserSettingsJson(profile?.settings_json);
    const backup = parsed.cloud_backup;
    if (!backup?.entries || typeof backup.entries !== 'object') {
      return { success: false, error: 'No cloud backup found. Run backup first.' };
    }

    const pairs: [string, string][] = Object.entries(backup.entries).filter(
      (e): e is [string, string] => typeof e[1] === 'string',
    );
    if (pairs.length) {
      await AsyncStorage.multiSet(pairs);
    }

    await useAuthStore.getState().refreshSession();
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Restore failed' };
  }
}

/** Full account export from Supabase (profile, exams, tasks, logs, focus, syllabus). */
export async function exportFullUserDataFromSupabase(): Promise<SyncResult> {
  try {
    const uid = useAuthStore.getState().user?.id ?? useAuthStore.getState().session?.user?.id;
    if (!uid) {
      return { success: false, error: 'Not signed in' };
    }

    const [
      profileRes,
      userExamsRes,
      tasksRes,
      studyLogsRes,
      focusRes,
      syllabusRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('user_exams').select('*').eq('user_id', uid),
      supabase.from('tasks').select('*').eq('user_id', uid).order('date', { ascending: true }),
      supabase.from('study_logs').select('*').eq('user_id', uid).order('date', { ascending: false }),
      supabase.from('focus_sessions').select('*').eq('user_id', uid).order('start_time', { ascending: false }),
      supabase.from('syllabus_progress').select('*').eq('user_id', uid),
    ]);

    const firstErr =
      profileRes.error ??
      userExamsRes.error ??
      tasksRes.error ??
      studyLogsRes.error ??
      focusRes.error ??
      syllabusRes.error;
    if (firstErr) throw firstErr;

    const payload = {
      exportedAt: new Date().toISOString(),
      userId: uid,
      profile: profileRes.data ?? null,
      userExams: userExamsRes.data ?? [],
      tasks: tasksRes.data ?? [],
      studyLogs: studyLogsRes.data ?? [],
      focusSessions: focusRes.data ?? [],
      syllabusProgress: syllabusRes.data ?? [],
    };

    const body = JSON.stringify(payload, null, 2);
    const base = FileSystem.cacheDirectory;
    if (!base) {
      await Share.share({ title: 'ExamReady export', message: body });
      return { success: true };
    }
    const path = `${base}examready-export-${Date.now()}.json`;
    await FileSystem.writeAsStringAsync(path, body, { encoding: FileSystem.EncodingType.UTF8 });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(path, {
        mimeType: 'application/json',
        dialogTitle: 'Export my data',
        UTI: 'public.json',
      });
    } else {
      await Share.share({ title: 'ExamReady export', message: body });
    }

    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Export failed' };
  }
}

export async function exportUserDataJson(): Promise<SyncResult> {
  try {
    const uid = useAuthStore.getState().user?.id ?? null;
    const profile = useAuthStore.getState().user;
    const entries = await readEntries(SYNCABLE_STORAGE_KEYS);
    const themePref = await AsyncStorage.getItem(THEME_STORAGE_KEY);

    const payload = {
      exportedAt: new Date().toISOString(),
      userId: uid,
      profile: profile
        ? {
            id: profile.id,
            name: profile.name,
            email: profile.email,
            plan: profile.plan,
            language: profile.language,
            daily_goal_hours: profile.daily_goal_hours,
            preferred_study_time: profile.preferred_study_time,
          }
        : null,
      localStores: entries,
      themePreferenceKey: themePref,
    };

    const body = JSON.stringify(payload, null, 2);
    await Share.share({
      title: 'ExamReady export',
      message: body,
    });
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Export failed' };
  }
}

export async function exportUserDataCsv(): Promise<SyncResult> {
  try {
    const profile = useAuthStore.getState().user;
    const lines = [
      'key,value',
      `exportedAt,${new Date().toISOString()}`,
      profile?.id ? `profileId,${profile.id}` : 'profileId,',
      profile?.name ? `name,"${profile.name.replace(/"/g, '""')}"` : 'name,',
      profile?.plan ? `plan,${profile.plan}` : 'plan,',
      profile?.daily_goal_hours != null ? `daily_goal_hours,${profile.daily_goal_hours}` : 'daily_goal_hours,',
      profile?.preferred_study_time ? `preferred_study_time,${profile.preferred_study_time}` : 'preferred_study_time,',
    ];
    const csv = lines.join('\n');
    await Share.share({ message: csv, title: 'ExamReady CSV' });
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Export failed' };
  }
}

export async function clearNonAuthLocalCache(): Promise<SyncResult> {
  try {
    await AsyncStorage.multiRemove([...CACHE_CLEAR_KEYS]);
    return { success: true };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : 'Could not clear cache' };
  }
}
