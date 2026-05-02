import { useEffect } from 'react';

import { readThemePreferenceFromProfile } from '@/lib/userSettingsJson';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

import { useAppTheme } from './ThemeProvider';

/** Applies server-backed theme + settings when the profile loads or updates. */
export function ProfileThemeSync() {
  const user = useAuthStore((s) => s.user);
  const { setPreference } = useAppTheme();
  const hydrateFromProfile = useSettingsStore((s) => s.hydrateFromProfile);

  useEffect(() => {
    if (!user?.id) return;
    hydrateFromProfile();
    setPreference(readThemePreferenceFromProfile(user));
  }, [user?.id, user?.settings_json, user?.theme, hydrateFromProfile, setPreference]);

  return null;
}
