-- Ensure admin can manage syllabus tables and seed a baseline catalog
-- for all exams. Idempotent: safe to run multiple times.

ALTER TABLE IF EXISTS public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.chapters ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'subjects' AND policyname = 'staff_all_subjects'
  ) THEN
    EXECUTE 'CREATE POLICY staff_all_subjects ON public.subjects FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff())';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'chapters' AND policyname = 'staff_all_chapters'
  ) THEN
    EXECUTE 'CREATE POLICY staff_all_chapters ON public.chapters FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff())';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'subjects' AND policyname = 'public_read_subjects'
  ) THEN
    EXECUTE 'CREATE POLICY public_read_subjects ON public.subjects FOR SELECT TO anon, authenticated USING (TRUE)';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'chapters' AND policyname = 'public_read_chapters'
  ) THEN
    EXECUTE 'CREATE POLICY public_read_chapters ON public.chapters FOR SELECT TO anon, authenticated USING (TRUE)';
  END IF;
END $$;

WITH subject_templates AS (
  SELECT *
  FROM (
    VALUES
      ('Quantitative Aptitude', '#4F46E5', ARRAY['Number System','Arithmetic','Algebra','Mensuration']::text[], 0),
      ('Reasoning', '#0EA5E9', ARRAY['Analogy','Series','Blood Relation','Seating Arrangement']::text[], 1),
      ('English', '#F59E0B', ARRAY['Grammar','Vocabulary','Reading Comprehension','Para Jumbles']::text[], 2),
      ('General Awareness', '#10B981', ARRAY['Static GK','Science GK','Awards and Honors','Sports']::text[], 3),
      ('Current Affairs', '#EF4444', ARRAY['National News','International News','Economy Updates','Government Schemes']::text[], 4),
      ('Mathematics', '#8B5CF6', ARRAY['Trigonometry','Coordinate Geometry','Calculus','Statistics']::text[], 5),
      ('Physics', '#14B8A6', ARRAY['Mechanics','Thermodynamics','Optics','Modern Physics']::text[], 6),
      ('Chemistry', '#EC4899', ARRAY['Physical Chemistry','Organic Chemistry','Inorganic Chemistry','Reaction Mechanisms']::text[], 7),
      ('Biology', '#22C55E', ARRAY['Cell Biology','Genetics','Human Physiology','Ecology']::text[], 8),
      ('Polity', '#3B82F6', ARRAY['Constitution','Parliament','Judiciary','Fundamental Rights']::text[], 9),
      ('History', '#F97316', ARRAY['Ancient India','Medieval India','Modern India','Freedom Struggle']::text[], 10),
      ('Geography', '#06B6D4', ARRAY['Physical Geography','Indian Geography','World Geography','Environment']::text[], 11),
      ('Economy', '#84CC16', ARRAY['Basic Concepts','Banking','Budget and Taxation','Inflation and Growth']::text[], 12),
      ('Computer Awareness', '#6366F1', ARRAY['Computer Basics','Internet','MS Office','Cyber Security']::text[], 13),
      ('Data Interpretation', '#A855F7', ARRAY['Tables','Bar Graphs','Pie Charts','Caselets']::text[], 14),
      ('Logical Reasoning', '#0891B2', ARRAY['Syllogism','Statement and Conclusion','Coding Decoding','Direction Sense']::text[], 15),
      ('Verbal Ability', '#D97706', ARRAY['Synonyms and Antonyms','Error Spotting','Cloze Test','Sentence Improvement']::text[], 16),
      ('Essay Writing', '#65A30D', ARRAY['Social Topics','Economic Topics','Governance Topics','Science and Tech Topics']::text[], 17),
      ('Ethics', '#DC2626', ARRAY['Moral Philosophy','Integrity','Aptitude and Values','Case Studies']::text[], 18),
      ('Optional Subject', '#64748B', ARRAY['Core Concepts','Advanced Concepts','PYQ Practice','Revision']::text[], 19)
  ) AS t(subject_name, color, chapter_names, subject_order)
),
ins_subjects AS (
  INSERT INTO public.subjects (exam_id, name, color, sort_order, total_chapters)
  SELECT e.id, t.subject_name, t.color, 1000 + t.subject_order, 0
  FROM public.exams e
  CROSS JOIN subject_templates t
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.subjects s
    WHERE s.exam_id = e.id
      AND lower(trim(s.name)) = lower(trim(t.subject_name))
  )
  RETURNING id
),
expanded_chapters AS (
  SELECT
    t.subject_name,
    u.chapter_name,
    u.ord - 1 AS chapter_order
  FROM subject_templates t
  CROSS JOIN LATERAL unnest(t.chapter_names) WITH ORDINALITY AS u(chapter_name, ord)
)
INSERT INTO public.chapters (subject_id, name, topics, weightage, difficulty, recommended_hours, sort_order)
SELECT
  s.id,
  ec.chapter_name,
  ARRAY[
    ec.chapter_name || ' Basics',
    ec.chapter_name || ' PYQs',
    ec.chapter_name || ' Practice',
    ec.chapter_name || ' Revision'
  ]::text[],
  0,
  'medium',
  2,
  1000 + ec.chapter_order
FROM public.subjects s
JOIN expanded_chapters ec
  ON lower(trim(s.name)) = lower(trim(ec.subject_name))
WHERE NOT EXISTS (
  SELECT 1
  FROM public.chapters ch
  WHERE ch.subject_id = s.id
    AND lower(trim(ch.name)) = lower(trim(ec.chapter_name))
);

UPDATE public.subjects s
SET total_chapters = COALESCE(ch.cnt, 0)
FROM (
  SELECT subject_id, COUNT(*)::int AS cnt
  FROM public.chapters
  GROUP BY subject_id
) ch
WHERE s.id = ch.subject_id;
