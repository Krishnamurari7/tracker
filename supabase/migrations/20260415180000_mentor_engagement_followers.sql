-- Reconcile counts with existing follower rows (one-time)
UPDATE public.mentors m
SET followers_count = (
  SELECT count(*)::integer FROM public.mentor_followers f WHERE f.mentor_id = m.id
);

-- Followers count stays in sync with mentor_followers
CREATE OR REPLACE FUNCTION public.adjust_mentor_followers_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.mentors
    SET followers_count = COALESCE(followers_count, 0) + 1
    WHERE id = NEW.mentor_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.mentors
    SET followers_count = GREATEST(COALESCE(followers_count, 0) - 1, 0)
    WHERE id = OLD.mentor_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS mentor_followers_count_ins ON public.mentor_followers;
CREATE TRIGGER mentor_followers_count_ins
  AFTER INSERT ON public.mentor_followers
  FOR EACH ROW
  EXECUTE FUNCTION public.adjust_mentor_followers_count();

DROP TRIGGER IF EXISTS mentor_followers_count_del ON public.mentor_followers;
CREATE TRIGGER mentor_followers_count_del
  AFTER DELETE ON public.mentor_followers
  FOR EACH ROW
  EXECUTE FUNCTION public.adjust_mentor_followers_count();

-- Per-user likes (aggregates mentor_content.likes)
CREATE TABLE public.mentor_content_user_likes (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mentor_content_id UUID NOT NULL REFERENCES public.mentor_content(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, mentor_content_id)
);

ALTER TABLE public.mentor_content_user_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY mentor_content_user_likes_select_own ON public.mentor_content_user_likes
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY mentor_content_user_likes_insert_own ON public.mentor_content_user_likes
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY mentor_content_user_likes_delete_own ON public.mentor_content_user_likes
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.mentor_content_like_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.mentor_content
  SET likes = COALESCE(likes, 0) + 1
  WHERE id = NEW.mentor_content_id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.mentor_content_like_after_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.mentor_content
  SET likes = GREATEST(COALESCE(likes, 0) - 1, 0)
  WHERE id = OLD.mentor_content_id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER mentor_content_user_likes_ins
  AFTER INSERT ON public.mentor_content_user_likes
  FOR EACH ROW
  EXECUTE FUNCTION public.mentor_content_like_after_insert();

CREATE TRIGGER mentor_content_user_likes_del
  AFTER DELETE ON public.mentor_content_user_likes
  FOR EACH ROW
  EXECUTE FUNCTION public.mentor_content_like_after_delete();

-- Per-user saves (aggregates mentor_content.saves)
CREATE TABLE public.mentor_content_user_saves (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mentor_content_id UUID NOT NULL REFERENCES public.mentor_content(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, mentor_content_id)
);

ALTER TABLE public.mentor_content_user_saves ENABLE ROW LEVEL SECURITY;

CREATE POLICY mentor_content_user_saves_select_own ON public.mentor_content_user_saves
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY mentor_content_user_saves_insert_own ON public.mentor_content_user_saves
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY mentor_content_user_saves_delete_own ON public.mentor_content_user_saves
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.mentor_content_save_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.mentor_content
  SET saves = COALESCE(saves, 0) + 1
  WHERE id = NEW.mentor_content_id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.mentor_content_save_after_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.mentor_content
  SET saves = GREATEST(COALESCE(saves, 0) - 1, 0)
  WHERE id = OLD.mentor_content_id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER mentor_content_user_saves_ins
  AFTER INSERT ON public.mentor_content_user_saves
  FOR EACH ROW
  EXECUTE FUNCTION public.mentor_content_save_after_insert();

CREATE TRIGGER mentor_content_user_saves_del
  AFTER DELETE ON public.mentor_content_user_saves
  FOR EACH ROW
  EXECUTE FUNCTION public.mentor_content_save_after_delete();

-- Free tier: track distinct articles opened per ISO week (week_start = Monday UTC date is awkward; store local-app via app — we use DATE in app timezone by sending week_start from client)
CREATE TABLE public.mentor_article_week_opens (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mentor_content_id UUID NOT NULL REFERENCES public.mentor_content(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  opened_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, mentor_content_id, week_start)
);

ALTER TABLE public.mentor_article_week_opens ENABLE ROW LEVEL SECURITY;

CREATE POLICY mentor_article_week_opens_select_own ON public.mentor_article_week_opens
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY mentor_article_week_opens_insert_own ON public.mentor_article_week_opens
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY staff_all_mentor_article_week_opens ON public.mentor_article_week_opens
  FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY staff_all_mentor_content_user_likes ON public.mentor_content_user_likes
  FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

CREATE POLICY staff_all_mentor_content_user_saves ON public.mentor_content_user_saves
  FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Q&A tab maps to content_type 'qa'
ALTER TABLE public.mentor_content DROP CONSTRAINT IF EXISTS mentor_content_content_type_check;
ALTER TABLE public.mentor_content ADD CONSTRAINT mentor_content_content_type_check
  CHECK (content_type IS NULL OR content_type IN ('tip', 'strategy', 'roadmap', 'quiz', 'story', 'qa'));
