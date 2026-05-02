-- Align DB with app timer mode keys (quick_review, deep_focus).
ALTER TABLE public.focus_sessions DROP CONSTRAINT IF EXISTS focus_sessions_session_type_check;
ALTER TABLE public.focus_sessions ADD CONSTRAINT focus_sessions_session_type_check
  CHECK (session_type IN ('pomodoro', 'custom', 'long', 'quick', 'quick_review', 'deep_focus'));
