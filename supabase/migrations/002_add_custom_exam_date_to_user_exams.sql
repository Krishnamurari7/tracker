ALTER TABLE public.user_exams
ADD COLUMN IF NOT EXISTS custom_exam_date DATE;
