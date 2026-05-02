-- Syllabus tracker: premium video links on chapters; per-chapter topic completion on progress rows.
ALTER TABLE public.chapters
  ADD COLUMN IF NOT EXISTS video_links TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.syllabus_progress
  ADD COLUMN IF NOT EXISTS completed_topics TEXT[] NOT NULL DEFAULT '{}';
