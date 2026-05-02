import type { Session } from '@supabase/supabase-js';

import type { Profile } from '@/types/database.types';

export function isAnonymousSession(session: Session | null): boolean {
  return Boolean(session?.user?.is_anonymous);
}

export const POST_PROFILE_AUTH_SCREENS = ['ExamSelection', 'StudyPreference', 'ResetPassword'] as const;

export function isPostProfileAuthScreen(name: string | undefined): boolean {
  if (!name) return false;
  return (POST_PROFILE_AUTH_SCREENS as readonly string[]).includes(name);
}

/** Non-anonymous users must complete ProfileSetup until `profile_setup_completed` is true. */
export function needsProfileSetup(session: Session | null, profile: Profile | null): boolean {
  if (!session?.user) return false;
  if (isAnonymousSession(session)) return false;
  if (!profile) return true;
  return !profile.profile_setup_completed;
}
