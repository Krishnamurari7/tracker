-- Leaderboard: global vs per-exam rows, score formula (focus_sessions * 15)
-- Achievements: seed definitions, user_achievements INSERT for owners
-- Profiles: share_count for Social Star achievement
-- RPC: leaderboard display names + weekly score recompute (service_role)

-- ---------------------------------------------------------------------------
-- LEADERBOARD: scope columns (global row per user/week; optional per-exam row)
-- ---------------------------------------------------------------------------

ALTER TABLE public.leaderboard_entries
  ADD COLUMN IF NOT EXISTS for_all_exams boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS exam_id uuid REFERENCES public.exams(id) ON DELETE CASCADE;

ALTER TABLE public.leaderboard_entries DROP CONSTRAINT IF EXISTS leaderboard_entries_user_id_week_start_key;

ALTER TABLE public.leaderboard_entries DROP CONSTRAINT IF EXISTS leaderboard_entries_scope_chk;
ALTER TABLE public.leaderboard_entries ADD CONSTRAINT leaderboard_entries_scope_chk CHECK (
  (for_all_exams = true AND exam_id IS NULL)
  OR (for_all_exams = false AND exam_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS leaderboard_entries_global_week_uid
  ON public.leaderboard_entries (user_id, week_start)
  WHERE for_all_exams = true;

CREATE UNIQUE INDEX IF NOT EXISTS leaderboard_entries_exam_week_uid
  ON public.leaderboard_entries (user_id, week_start, exam_id)
  WHERE for_all_exams = false;

CREATE INDEX IF NOT EXISTS leaderboard_entries_week_scope_idx
  ON public.leaderboard_entries (week_start, for_all_exams, exam_id);

-- ---------------------------------------------------------------------------
-- PROFILES: share counter (app increments on successful share)
-- ---------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS share_count integer NOT NULL DEFAULT 0;

-- ---------------------------------------------------------------------------
-- RLS: users can insert their own achievements
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS user_achievements_own_insert ON public.user_achievements;
CREATE POLICY user_achievements_own_insert ON public.user_achievements
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- RPC: minimal profile fields for leaderboard (avoid opening all profiles)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.leaderboard_public_profiles(p_user_ids uuid[])
RETURNS TABLE (id uuid, name text, avatar_url text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.name, p.avatar_url
  FROM public.profiles p
  WHERE p.id = ANY(p_user_ids);
$$;

REVOKE ALL ON FUNCTION public.leaderboard_public_profiles(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.leaderboard_public_profiles(uuid[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- RPC: IST hour buckets for achievements (authorized: self or staff)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.achievement_study_time_counts(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_early integer;
  v_night integer;
BEGIN
  IF auth.uid() IS NULL OR (auth.uid() IS DISTINCT FROM p_user_id AND NOT public.is_staff()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  SELECT COUNT(*)::integer
  INTO v_early
  FROM public.study_logs sl
  WHERE sl.user_id = p_user_id
    AND EXTRACT(HOUR FROM (sl.created_at AT TIME ZONE 'Asia/Kolkata')) < 7;

  SELECT COUNT(*)::integer
  INTO v_night
  FROM public.study_logs sl
  WHERE sl.user_id = p_user_id
    AND EXTRACT(HOUR FROM (sl.created_at AT TIME ZONE 'Asia/Kolkata')) >= 22;

  RETURN jsonb_build_object('early_bird', v_early, 'night_owl', v_night);
END;
$$;

REVOKE ALL ON FUNCTION public.achievement_study_time_counts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.achievement_study_time_counts(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- RPC: recompute stored scores (focus weight 15). For Sunday cron via Edge (service_role).
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.recompute_leaderboard_scores(p_week_start date DEFAULT NULL)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.leaderboard_entries
  SET score =
    COALESCE(study_minutes, 0)
    + COALESCE(tasks_completed, 0) * 10
    + COALESCE(streak_days, 0) * 5
    + COALESCE(focus_sessions, 0) * 15
  WHERE p_week_start IS NULL OR week_start = p_week_start;
$$;

REVOKE ALL ON FUNCTION public.recompute_leaderboard_scores(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recompute_leaderboard_scores(date) TO service_role;

-- Keep legacy name in sync for staff tooling (optional manual runs)
CREATE OR REPLACE FUNCTION public.calculate_leaderboard_score(p_week_start date DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  PERFORM public.recompute_leaderboard_scores(p_week_start);
END;
$$;

-- ---------------------------------------------------------------------------
-- ACHIEVEMENTS seed (idempotent)
-- ---------------------------------------------------------------------------

INSERT INTO public.achievements (id, name, description, icon, category, requirement_type, requirement_value, sort_order)
VALUES
  ('a1000000-0000-4000-8000-000000000007', '7-Day Streak', 'Study on 7 consecutive days.', '🔥', 'Study Streaks', 'streak_days', 7, 100),
  ('a1000000-0000-4000-8000-000000000030', '30-Day Streak', 'Keep a 30-day study streak.', '🔥', 'Study Streaks', 'streak_days', 30, 101),
  ('a1000000-0000-4000-8000-000000000100', '100-Day Streak', '100-day streak — legendary discipline.', '🔥', 'Study Streaks', 'streak_days', 100, 102),
  ('a1000000-0000-4000-8000-000000000365', '365-Day Streak', 'A full year of showing up.', '👑', 'Study Streaks', 'streak_days', 365, 103),

  ('a2000000-0000-4000-8000-000000000010', 'Focus Starter', 'Complete 10 focus sessions.', '🎯', 'Focus Master', 'focus_sessions_count', 10, 200),
  ('a2000000-0000-4000-8000-000000000050', 'Deep Worker', 'Complete 50 focus sessions.', '🎯', 'Focus Master', 'focus_sessions_count', 50, 201),
  ('a2000000-0000-4000-8000-000000000100', 'Focus Master', 'Complete 100 focus sessions.', '🏆', 'Focus Master', 'focus_sessions_count', 100, 202),

  ('a3000000-0000-4000-8000-000000000050', 'Task Sprinter', 'Finish 50 tasks.', '✅', 'Task Champion', 'task_count', 50, 300),
  ('a3000000-0000-4000-8000-000000000200', 'Task Grinder', 'Finish 200 tasks.', '✅', 'Task Champion', 'task_count', 200, 301),
  ('a3000000-0000-4000-8000-000001000000', 'Task Legend', 'Finish 1000 tasks.', '✅', 'Task Champion', 'task_count', 1000, 302),

  ('a4000000-0000-4000-8000-000000000025', 'Syllabus Quarter', 'Complete 25% of your syllabus.', '📚', 'Syllabus Hero', 'syllabus_percent_complete', 25, 400),
  ('a4000000-0000-4000-8000-000000000050', 'Syllabus Half', 'Complete 50% of your syllabus.', '📚', 'Syllabus Hero', 'syllabus_percent_complete', 50, 401),
  ('a4000000-0000-4000-8000-000000000075', 'Syllabus Strong', 'Complete 75% of your syllabus.', '📚', 'Syllabus Hero', 'syllabus_percent_complete', 75, 402),
  ('a4000000-0000-4000-8000-000000000100', 'Syllabus Hero', 'Complete 100% of your syllabus.', '🎓', 'Syllabus Hero', 'syllabus_percent_complete', 100, 403),

  ('a5000000-0000-4000-8000-000000000010', 'Early Bird', 'Log study before 7:00 AM (IST) 10 times.', '🌅', 'Early Bird', 'early_bird_logs', 10, 500),
  ('a6000000-0000-4000-8000-000000000010', 'Night Owl', 'Log study after 10:00 PM (IST) 10 times.', '🦉', 'Night Owl', 'night_owl_logs', 10, 600),

  ('a7000000-0000-4000-8000-000000000010', 'Social Star', 'Share the app 10 times.', '📣', 'Social Star', 'share_count', 10, 700),

  ('a8000000-0000-4000-8000-000000000030', 'Consistent', 'Study every day for 30 consecutive calendar days.', '📅', 'Consistent', 'consecutive_calendar_days', 30, 800)
ON CONFLICT (id) DO NOTHING;

-- Weekly score refresh: deploy `supabase/functions/recompute-leaderboard-scores` and add a
-- Supabase Dashboard schedule (recommended: Sundays ~18:00 UTC, before Monday 00:00 Asia/Kolkata).
