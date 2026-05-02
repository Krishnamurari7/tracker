-- Fix: allow privileged field updates from server-side contexts (SQL editor / service role)
-- while still preventing normal non-staff clients from changing role/is_banned.

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Server-side/admin contexts often have no auth.uid().
  -- Do not block those updates; rely on SQL/editor access control.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NOT public.is_staff() THEN
    NEW.role := OLD.role;
    NEW.is_banned := OLD.is_banned;
  END IF;

  RETURN NEW;
END;
$$;
