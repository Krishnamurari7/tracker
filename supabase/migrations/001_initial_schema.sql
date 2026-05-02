-- ExamReady initial schema, RLS, RPC helpers, and triggers
-- Requires: pgcrypto (gen_random_uuid) - enabled by default on Supabase

-- ---------------------------------------------------------------------------
-- TABLES
-- ---------------------------------------------------------------------------

CREATE TABLE profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  avatar_url TEXT,
  city TEXT,
  state TEXT,
  education_level TEXT,
  language TEXT DEFAULT 'en' CHECK (language IN ('en', 'hi')),
  plan TEXT DEFAULT 'free' CHECK (plan IN ('free', 'premium', 'pro')),
  plan_expiry TIMESTAMPTZ,
  streak_count INTEGER DEFAULT 0,
  streak_last_date DATE,
  total_study_minutes INTEGER DEFAULT 0,
  daily_goal_hours NUMERIC(3,1) DEFAULT 4,
  preferred_study_time TEXT DEFAULT 'morning',
  role TEXT DEFAULT 'user' CHECK (role IN ('user', 'mentor', 'moderator', 'admin', 'super_admin')),
  theme TEXT DEFAULT 'light',
  notifications_enabled BOOLEAN DEFAULT true,
  reminder_time TIME DEFAULT '08:00',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE exams (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  name_hindi TEXT,
  category TEXT NOT NULL,
  conducting_body TEXT,
  exam_date TIMESTAMPTZ,
  date_status TEXT DEFAULT 'tentative' CHECK (date_status IN ('confirmed', 'tentative', 'postponed', 'cancelled')),
  mode TEXT CHECK (mode IN ('online', 'offline', 'hybrid')),
  total_marks INTEGER,
  duration_minutes INTEGER,
  negative_marking BOOLEAN DEFAULT false,
  negative_mark_value NUMERIC(3,2),
  official_website TEXT,
  registration_start TIMESTAMPTZ,
  registration_end TIMESTAMPTZ,
  admit_card_date TIMESTAMPTZ,
  result_date TIMESTAMPTZ,
  icon_url TEXT,
  color TEXT DEFAULT '#6C63FF',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE user_exams (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
  target_score INTEGER,
  priority INTEGER DEFAULT 1,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, exam_id)
);

CREATE TABLE subjects (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  total_chapters INTEGER DEFAULT 0,
  color TEXT DEFAULT '#6C63FF',
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE chapters (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  subject_id UUID REFERENCES subjects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  weightage NUMERIC(4,1) DEFAULT 0,
  difficulty TEXT DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  recommended_hours NUMERIC(4,1) DEFAULT 2,
  topics TEXT[] DEFAULT '{}',
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE syllabus_progress (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES chapters(id) ON DELETE CASCADE,
  exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed', 'needs_revision')),
  notes TEXT,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, chapter_id)
);

CREATE TABLE tasks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT,
  chapter TEXT,
  topic TEXT,
  date DATE NOT NULL,
  duration_minutes INTEGER DEFAULT 60,
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  completed BOOLEAN DEFAULT false,
  completed_at TIMESTAMPTZ,
  sort_order INTEGER DEFAULT 0,
  exam_id UUID REFERENCES exams(id),
  is_recurring BOOLEAN DEFAULT false,
  recurrence_pattern TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE study_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  subject TEXT NOT NULL,
  chapter TEXT,
  topic TEXT,
  duration_minutes INTEGER NOT NULL,
  quality_rating INTEGER CHECK (quality_rating BETWEEN 1 AND 5),
  notes TEXT,
  log_type TEXT DEFAULT 'manual' CHECK (log_type IN ('planned', 'manual', 'focus')),
  exam_id UUID REFERENCES exams(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE focus_sessions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ,
  planned_minutes INTEGER NOT NULL,
  actual_minutes INTEGER DEFAULT 0,
  pause_count INTEGER DEFAULT 0,
  subject TEXT,
  chapter TEXT,
  focus_score INTEGER,
  sound TEXT,
  session_type TEXT DEFAULT 'pomodoro' CHECK (session_type IN ('pomodoro', 'custom', 'long', 'quick')),
  completed BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE revision_schedule (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  chapter_id UUID REFERENCES chapters(id) ON DELETE CASCADE,
  exam_id UUID REFERENCES exams(id),
  subject TEXT NOT NULL,
  chapter_name TEXT NOT NULL,
  scheduled_date DATE NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number BETWEEN 1 AND 5),
  completed BOOLEAN DEFAULT false,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE quotes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  text_en TEXT NOT NULL,
  text_hi TEXT,
  author TEXT,
  category TEXT DEFAULT 'motivation',
  exam_tag TEXT,
  likes INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true
);

CREATE TABLE user_saved_quotes (
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  quote_id UUID REFERENCES quotes(id) ON DELETE CASCADE,
  saved_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, quote_id)
);

CREATE TABLE mentors (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  photo_url TEXT,
  bio TEXT,
  exam_cleared TEXT,
  rank TEXT,
  specialization TEXT[] DEFAULT '{}',
  verified BOOLEAN DEFAULT false,
  rating NUMERIC(2,1) DEFAULT 0,
  total_ratings INTEGER DEFAULT 0,
  followers_count INTEGER DEFAULT 0,
  total_earnings NUMERIC(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE mentor_content (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  mentor_id UUID REFERENCES mentors(id) ON DELETE CASCADE,
  content_type TEXT CHECK (content_type IN ('tip', 'strategy', 'roadmap', 'quiz', 'story')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  image_url TEXT,
  exam_tag TEXT,
  likes INTEGER DEFAULT 0,
  saves INTEGER DEFAULT 0,
  published BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE mentor_followers (
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  mentor_id UUID REFERENCES mentors(id) ON DELETE CASCADE,
  followed_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, mentor_id)
);

CREATE TABLE leaderboard_entries (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  study_minutes INTEGER DEFAULT 0,
  tasks_completed INTEGER DEFAULT 0,
  streak_days INTEGER DEFAULT 0,
  focus_sessions INTEGER DEFAULT 0,
  score INTEGER DEFAULT 0,
  UNIQUE(user_id, week_start)
);

CREATE TABLE subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  plan TEXT NOT NULL CHECK (plan IN ('premium', 'pro')),
  amount NUMERIC(10,2) NOT NULL,
  currency TEXT DEFAULT 'INR',
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled', 'pending')),
  payment_id TEXT,
  platform TEXT CHECK (platform IN ('android', 'ios', 'web')),
  auto_renew BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE feedback (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  feedback_type TEXT CHECK (feedback_type IN ('bug', 'feature', 'complaint', 'praise')),
  message TEXT NOT NULL,
  screenshot_url TEXT,
  status TEXT DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved')),
  admin_response TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE pyq_papers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  shift TEXT,
  subject TEXT,
  pdf_url TEXT NOT NULL,
  uploaded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE streak_freezes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  used_date DATE,
  is_used BOOLEAN DEFAULT false,
  source TEXT DEFAULT 'free' CHECK (source IN ('free', 'purchased', 'reward')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE achievements (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  category TEXT,
  requirement_type TEXT,
  requirement_value INTEGER,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE user_achievements (
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  achievement_id UUID REFERENCES achievements(id) ON DELETE CASCADE,
  earned_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, achievement_id)
);

-- ---------------------------------------------------------------------------
-- HELPER FUNCTIONS (SECURITY DEFINER - avoids RLS recursion on profiles.role)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_profile_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('admin', 'super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

CREATE TRIGGER trg_syllabus_progress_updated_at
BEFORE UPDATE ON public.syllabus_progress
FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

-- ---------------------------------------------------------------------------
-- AUTH: create profile row for new users
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      ''
    ),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ---------------------------------------------------------------------------
-- STREAK & STUDY LOG AGGREGATION
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_streak(p_user_id UUID, p_log_date DATE)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last DATE;
  v_count INTEGER;
BEGIN
  SELECT streak_last_date, streak_count
  INTO v_last, v_count
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_last IS NULL THEN
    UPDATE public.profiles
    SET streak_count = 1, streak_last_date = p_log_date
    WHERE id = p_user_id;
  ELSIF v_last = p_log_date THEN
    RETURN;
  ELSIF v_last = p_log_date - 1 THEN
    UPDATE public.profiles
    SET streak_count = COALESCE(v_count, 0) + 1, streak_last_date = p_log_date
    WHERE id = p_user_id;
  ELSE
    UPDATE public.profiles
    SET streak_count = 1, streak_last_date = p_log_date
    WHERE id = p_user_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_study_log_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET total_study_minutes = COALESCE(total_study_minutes, 0) + NEW.duration_minutes
  WHERE id = NEW.user_id;

  PERFORM public.update_streak(NEW.user_id, NEW.date);

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_study_logs_after_insert
AFTER INSERT ON public.study_logs
FOR EACH ROW EXECUTE PROCEDURE public.handle_study_log_insert();

-- ---------------------------------------------------------------------------
-- PROFILE: initial streak freeze grant (on signup)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.grant_initial_streak_freeze()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.streak_freezes (user_id, source, is_used)
  VALUES (NEW.id, 'free', FALSE);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_grant_streak_freeze
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE PROCEDURE public.grant_initial_streak_freeze();

-- ---------------------------------------------------------------------------
-- TASKS: completed -> study_logs (planned)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.task_completed_to_study_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.completed IS TRUE
     AND COALESCE(OLD.completed, FALSE) IS NOT TRUE THEN
    INSERT INTO public.study_logs (
      user_id,
      date,
      subject,
      chapter,
      topic,
      duration_minutes,
      log_type,
      exam_id
    )
    VALUES (
      NEW.user_id,
      NEW.date,
      COALESCE(NEW.subject, 'General'),
      NEW.chapter,
      NEW.topic,
      NEW.duration_minutes,
      'planned',
      NEW.exam_id
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_tasks_completed_study_log
AFTER UPDATE ON public.tasks
FOR EACH ROW EXECUTE PROCEDURE public.task_completed_to_study_log();

-- ---------------------------------------------------------------------------
-- RPC: leaderboard score + analytics
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.calculate_leaderboard_score(p_week_start DATE DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_week DATE := COALESCE(
    p_week_start,
    (DATE_TRUNC('week', timezone('utc', now())))::DATE
  );
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  UPDATE public.leaderboard_entries
  SET score =
    COALESCE(study_minutes, 0)
    + COALESCE(tasks_completed, 0) * 10
    + COALESCE(streak_days, 0) * 5
    + COALESCE(focus_sessions, 0) * 3
  WHERE week_start = v_week;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_daily_stats(user_uuid UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR (
       auth.uid() IS DISTINCT FROM user_uuid
       AND NOT public.is_staff()
     ) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN jsonb_build_object(
    'date', CURRENT_DATE,
    'study_minutes', COALESCE((
      SELECT SUM(duration_minutes)
      FROM public.study_logs
      WHERE user_id = user_uuid AND date = CURRENT_DATE
    ), 0),
    'tasks_completed', COALESCE((
      SELECT COUNT(*)::INTEGER
      FROM public.tasks
      WHERE user_id = user_uuid AND date = CURRENT_DATE AND completed
    ), 0),
    'focus_sessions', COALESCE((
      SELECT COUNT(*)::INTEGER
      FROM public.focus_sessions
      WHERE user_id = user_uuid
        AND completed
        AND (start_time AT TIME ZONE 'UTC')::DATE = CURRENT_DATE
    ), 0),
    'focus_minutes', COALESCE((
      SELECT SUM(actual_minutes)
      FROM public.focus_sessions
      WHERE user_id = user_uuid
        AND completed
        AND (start_time AT TIME ZONE 'UTC')::DATE = CURRENT_DATE
    ), 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_weekly_analytics(user_uuid UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_week_start DATE := (DATE_TRUNC('week', timezone('utc', now())))::DATE;
BEGIN
  IF auth.uid() IS NULL
     OR (
       auth.uid() IS DISTINCT FROM user_uuid
       AND NOT public.is_staff()
     ) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(day_row ORDER BY day_row->>'date')
    FROM (
      SELECT jsonb_build_object(
        'date', d::TEXT,
        'study_minutes', COALESCE((
          SELECT SUM(sl.duration_minutes)
          FROM public.study_logs sl
          WHERE sl.user_id = user_uuid AND sl.date = d
        ), 0),
        'tasks_completed', COALESCE((
          SELECT COUNT(*)::INTEGER
          FROM public.tasks t
          WHERE t.user_id = user_uuid AND t.date = d AND t.completed
        ), 0),
        'focus_minutes', COALESCE((
          SELECT SUM(fs.actual_minutes)
          FROM public.focus_sessions fs
          WHERE fs.user_id = user_uuid
            AND fs.completed
            AND (fs.start_time AT TIME ZONE 'UTC')::DATE = d
        ), 0)
      ) AS day_row
      FROM generate_series(v_week_start, v_week_start + 6, INTERVAL '1 day') AS s(d)
    ) q
  ), '[]'::JSONB);
END;
$$;

-- ---------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------------

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE syllabus_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE focus_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE revision_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_saved_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE mentors ENABLE ROW LEVEL SECURITY;
ALTER TABLE mentor_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE mentor_followers ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboard_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE pyq_papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE streak_freezes ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_achievements ENABLE ROW LEVEL SECURITY;

-- Staff: full access (admin / super_admin)
CREATE POLICY staff_all_profiles ON public.profiles
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_user_exams ON public.user_exams
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_syllabus ON public.syllabus_progress
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_tasks ON public.tasks
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_study_logs ON public.study_logs
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_focus ON public.focus_sessions
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_revision ON public.revision_schedule
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_saved_quotes ON public.user_saved_quotes
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_mentors ON public.mentors
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_mentor_content ON public.mentor_content
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_mentor_followers ON public.mentor_followers
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_leaderboard ON public.leaderboard_entries
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_subscriptions ON public.subscriptions
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_feedback ON public.feedback
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_streak_freezes ON public.streak_freezes
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_user_achievements ON public.user_achievements
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_exams ON public.exams
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_subjects ON public.subjects
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_chapters ON public.chapters
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_quotes ON public.quotes
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_achievements ON public.achievements
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

CREATE POLICY staff_all_pyq ON public.pyq_papers
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

-- Public catalog reads
CREATE POLICY public_read_exams ON public.exams
FOR SELECT TO anon, authenticated
USING (TRUE);

CREATE POLICY public_read_subjects ON public.subjects
FOR SELECT TO anon, authenticated
USING (TRUE);

CREATE POLICY public_read_chapters ON public.chapters
FOR SELECT TO anon, authenticated
USING (TRUE);

CREATE POLICY public_read_quotes ON public.quotes
FOR SELECT TO anon, authenticated
USING (is_active = TRUE);

CREATE POLICY public_read_achievements ON public.achievements
FOR SELECT TO anon, authenticated
USING (TRUE);

CREATE POLICY public_read_pyq ON public.pyq_papers
FOR SELECT TO anon, authenticated
USING (TRUE);

-- Mentor content: published is public; authors & staff see drafts
CREATE POLICY mentor_content_public_read ON public.mentor_content
FOR SELECT TO anon, authenticated
USING (
  published = TRUE
  OR public.is_staff()
  OR EXISTS (
    SELECT 1
    FROM public.mentors m
    WHERE m.id = mentor_content.mentor_id
      AND m.user_id = auth.uid()
  )
);

-- Mentors directory
CREATE POLICY mentors_public_read ON public.mentors
FOR SELECT TO anon, authenticated
USING (TRUE);

-- Leaderboard visibility (aggregated competition)
CREATE POLICY leaderboard_read_all ON public.leaderboard_entries
FOR SELECT TO authenticated
USING (TRUE);

-- Profiles: own row
CREATE POLICY profiles_select_own ON public.profiles
FOR SELECT TO authenticated
USING (auth.uid() = id);

CREATE POLICY profiles_insert_own ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = id);

CREATE POLICY profiles_update_own ON public.profiles
FOR UPDATE TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- User-owned tables
CREATE POLICY user_exams_own ON public.user_exams
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY syllabus_own ON public.syllabus_progress
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY tasks_own ON public.tasks
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY study_logs_own ON public.study_logs
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY focus_own ON public.focus_sessions
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY revision_own ON public.revision_schedule
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY saved_quotes_own ON public.user_saved_quotes
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY mentor_followers_own ON public.mentor_followers
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY leaderboard_own_write ON public.leaderboard_entries
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY leaderboard_own_update ON public.leaderboard_entries
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY leaderboard_own_delete ON public.leaderboard_entries
FOR DELETE TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY subscriptions_own ON public.subscriptions
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY feedback_own ON public.feedback
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY streak_freezes_own ON public.streak_freezes
FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY user_achievements_own_read ON public.user_achievements
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

-- Mentors: create / manage own mentor profile
CREATE POLICY mentors_insert_self ON public.mentors
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY mentors_update_self ON public.mentors
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Mentor content: mentor CRUD for own content
CREATE POLICY mentor_content_author_all ON public.mentor_content
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.mentors m
    WHERE m.id = mentor_content.mentor_id
      AND m.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.mentors m
    WHERE m.id = mentor_content.mentor_id
      AND m.user_id = auth.uid()
  )
);

-- ---------------------------------------------------------------------------
-- GRANTS (RPC)
-- ---------------------------------------------------------------------------

GRANT EXECUTE ON FUNCTION public.get_daily_stats(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_weekly_analytics(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_leaderboard_score(DATE) TO authenticated;

REVOKE ALL ON FUNCTION public.current_profile_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_profile_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;

REVOKE ALL ON FUNCTION public.update_streak(UUID, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_study_log_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.grant_initial_streak_freeze() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.task_completed_to_study_log() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC;
