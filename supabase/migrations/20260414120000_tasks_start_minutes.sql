-- Planner timeline: scheduled start as minutes from local midnight (nullable).
ALTER TABLE public.tasks
ADD COLUMN IF NOT EXISTS start_minutes integer;

COMMENT ON COLUMN public.tasks.start_minutes IS 'Minutes from midnight for scheduled start; used by planner daily view.';
