-- App creates custom countdown exams by inserting into public.exams with conducting_body = 'Custom'
-- and is_active = false (see AddExamScreen). Without this policy, only staff could insert rows.

CREATE POLICY exams_insert_custom ON public.exams
FOR INSERT TO authenticated
WITH CHECK (
  conducting_body = 'Custom'
  AND is_active = false
);
