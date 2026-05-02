-- Keep profile.total_study_minutes in sync when logs are edited or removed
CREATE OR REPLACE FUNCTION public.handle_study_log_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET total_study_minutes = GREATEST(0, COALESCE(total_study_minutes, 0) - OLD.duration_minutes)
  WHERE id = OLD.user_id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_study_logs_after_delete ON public.study_logs;
CREATE TRIGGER trg_study_logs_after_delete
AFTER DELETE ON public.study_logs
FOR EACH ROW EXECUTE PROCEDURE public.handle_study_log_delete();

CREATE OR REPLACE FUNCTION public.handle_study_log_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.duration_minutes IS DISTINCT FROM OLD.duration_minutes THEN
    UPDATE public.profiles
    SET total_study_minutes = COALESCE(total_study_minutes, 0) + (NEW.duration_minutes - OLD.duration_minutes)
    WHERE id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_study_logs_after_update ON public.study_logs;
CREATE TRIGGER trg_study_logs_after_update
AFTER UPDATE ON public.study_logs
FOR EACH ROW EXECUTE PROCEDURE public.handle_study_log_update();
