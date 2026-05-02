import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, type AppStateStatus, Platform } from 'react-native';

import type { Database } from '@/types/database.types';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  '';
const SECURE_STORE_SAFE_MAX_CHARS = 1800;

/**
 * Persists the session in SecureStore when possible (native), with AsyncStorage
 * as fallback when SecureStore fails (e.g. value size limits) or on web.
 */
function createAuthStorage() {
  if (Platform.OS === 'web') {
    return AsyncStorage;
  }

  return {
    getItem: async (key: string) => {
      try {
        const secure = await SecureStore.getItemAsync(key);
        if (secure != null) return secure;
      } catch {
        /* use fallback */
      }
      return AsyncStorage.getItem(key);
    },
    setItem: async (key: string, value: string) => {
      // Avoid SecureStore size warning/failure for large auth payloads.
      if (value.length > SECURE_STORE_SAFE_MAX_CHARS) {
        await AsyncStorage.setItem(key, value);
        return;
      }
      try {
        await SecureStore.setItemAsync(key, value);
        await AsyncStorage.removeItem(key);
        return;
      } catch {
        await AsyncStorage.setItem(key, value);
      }
    },
    removeItem: async (key: string) => {
      try {
        await SecureStore.deleteItemAsync(key);
      } catch {
        /* ignore */
      }
      await AsyncStorage.removeItem(key);
    },
  };
}

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing Supabase env. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or EXPO_PUBLIC_SUPABASE_ANON_KEY).',
  );
}

export const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
  auth: {
    storage: createAuthStorage(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

function syncAuthAutoRefresh(state: AppStateStatus) {
  if (state === 'active') {
    void supabase.auth.startAutoRefresh();
  } else {
    void supabase.auth.stopAutoRefresh();
  }
}

AppState.addEventListener('change', syncAuthAutoRefresh);
syncAuthAutoRefresh(AppState.currentState);
