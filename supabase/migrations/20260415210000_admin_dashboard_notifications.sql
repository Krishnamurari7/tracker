-- Admin dashboard helpers, user activity, broadcast history, and privileged-field protection

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.admin_notification_broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_segment TEXT NOT NULL CHECK (target_segment IN ('all_users', 'premium', 'free', 'pro_only')),
  scheduled_for TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'scheduled', 'sending', 'sent', 'failed')),
  sent_at TIMESTAMPTZ,
  recipient_count INTEGER,
  error_message TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_broadcasts_created_at ON public.admin_notification_broadcasts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_broadcasts_status_scheduled ON public.admin_notification_broadcasts (status, scheduled_for);

ALTER TABLE public.admin_notification_broadcasts ENABLE ROW LEVEL SECURITY;

CREATE POLICY staff_all_admin_notification_broadcasts ON public.admin_notification_broadcasts
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

-- Prevent non-staff from changing role or ban flag (staff policies still apply for admins)
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NOT public.is_staff() THEN
    NEW.role := OLD.role;
    NEW.is_banned := OLD.is_banned;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_protect_privileged ON public.profiles;
CREATE TRIGGER trg_profiles_protect_privileged
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE PROCEDURE public.protect_profile_privileged_fields();

CREATE OR REPLACE FUNCTION public.touch_profile_last_active()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;
  UPDATE public.profiles
  SET last_active_at = NOW()
  WHERE id = auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_dashboard_stats()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (timezone('utc', now()))::DATE;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN jsonb_build_object(
    'total_users', (SELECT COUNT(*)::INT FROM public.profiles),
    'dau', (
      SELECT COUNT(DISTINCT uid)::INT FROM (
        SELECT user_id AS uid FROM public.study_logs WHERE date = v_today
        UNION
        SELECT user_id AS uid FROM public.focus_sessions
        WHERE (start_time AT TIME ZONE 'UTC')::DATE = v_today
      ) s
    ),
    'premium_users', (
      SELECT COUNT(*)::INT FROM public.profiles WHERE COALESCE(plan, 'free') <> 'free'
    ),
    'total_revenue', (
      SELECT COALESCE(SUM(amount), 0)::NUMERIC FROM public.subscriptions WHERE status = 'active'
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.touch_profile_last_active() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_admin_dashboard_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.touch_profile_last_active() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_stats() TO authenticated;
