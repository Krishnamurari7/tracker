-- Seed a searchable baseline catalog of 50 active exams.
-- Idempotent by exam name (case-insensitive).

WITH seed(name, category, conducting_body, exam_date, date_status, sort_order) AS (
  VALUES
    ('UPSC Civil Services (CSE)', 'Govt', 'UPSC', '2026-08-23'::timestamptz, 'tentative', 1),
    ('UPSC CDS', 'Govt', 'UPSC', '2026-04-12'::timestamptz, 'tentative', 2),
    ('UPSC NDA', 'Govt', 'UPSC', '2026-09-06'::timestamptz, 'tentative', 3),
    ('SSC CGL', 'Govt', 'SSC', '2026-07-15'::timestamptz, 'tentative', 4),
    ('SSC CHSL', 'Govt', 'SSC', '2026-06-20'::timestamptz, 'tentative', 5),
    ('SSC GD Constable', 'Govt', 'SSC', '2026-02-10'::timestamptz, 'tentative', 6),
    ('SSC MTS', 'Govt', 'SSC', '2026-09-20'::timestamptz, 'tentative', 7),
    ('RRB NTPC', 'Govt', 'Railway Recruitment Board', '2026-11-18'::timestamptz, 'tentative', 8),
    ('RRB Group D', 'Govt', 'Railway Recruitment Board', '2026-12-05'::timestamptz, 'tentative', 9),
    ('IBPS PO', 'Govt', 'IBPS', '2026-10-10'::timestamptz, 'tentative', 10),
    ('IBPS Clerk', 'Govt', 'IBPS', '2026-09-05'::timestamptz, 'tentative', 11),
    ('SBI PO', 'Govt', 'State Bank of India', '2026-11-15'::timestamptz, 'tentative', 12),
    ('SBI Clerk', 'Govt', 'State Bank of India', '2026-01-18'::timestamptz, 'tentative', 13),
    ('RBI Assistant', 'Govt', 'Reserve Bank of India', '2026-03-25'::timestamptz, 'tentative', 14),
    ('RBI Grade B', 'Govt', 'Reserve Bank of India', '2026-08-30'::timestamptz, 'tentative', 15),
    ('LIC AAO', 'Govt', 'LIC', '2026-05-17'::timestamptz, 'tentative', 16),
    ('EPFO EO AO', 'Govt', 'NTA', '2026-07-05'::timestamptz, 'tentative', 17),
    ('CAPF AC', 'Govt', 'UPSC', '2026-08-02'::timestamptz, 'tentative', 18),
    ('State PCS', 'Govt', 'State Public Service Commission', '2026-10-25'::timestamptz, 'tentative', 19),
    ('Delhi Police Constable', 'Govt', 'SSC', '2026-12-20'::timestamptz, 'tentative', 20),
    ('AFCAT', 'Govt', 'Indian Air Force', '2026-02-21'::timestamptz, 'tentative', 21),
    ('Indian Navy SSR', 'Govt', 'Indian Navy', '2026-04-26'::timestamptz, 'tentative', 22),
    ('Indian Airforce Agniveer', 'Govt', 'Indian Air Force', '2026-06-28'::timestamptz, 'tentative', 23),
    ('CUET UG', 'Engineering', 'NTA', '2026-05-10'::timestamptz, 'tentative', 24),
    ('CUET PG', 'Tech/PG', 'NTA', '2026-03-15'::timestamptz, 'tentative', 25),
    ('CLAT UG', 'Govt', 'Consortium of NLUs', '2026-12-13'::timestamptz, 'tentative', 26),
    ('CAT', 'MBA', 'IIM', '2026-11-29'::timestamptz, 'tentative', 27),
    ('XAT', 'MBA', 'XLRI', '2027-01-03'::timestamptz, 'tentative', 28),
    ('SNAP', 'MBA', 'Symbiosis International', '2026-12-20'::timestamptz, 'tentative', 29),
    ('NMAT', 'MBA', 'GMAC', '2026-11-05'::timestamptz, 'tentative', 30),
    ('GATE', 'Tech/PG', 'IIT', '2027-02-06'::timestamptz, 'tentative', 31),
    ('IIT JAM', 'Tech/PG', 'IIT', '2027-02-14'::timestamptz, 'tentative', 32),
    ('UGC NET', 'Tech/PG', 'NTA', '2026-12-08'::timestamptz, 'tentative', 33),
    ('CSIR NET', 'Tech/PG', 'NTA', '2026-06-14'::timestamptz, 'tentative', 34),
    ('NEET UG', 'Medical', 'NTA', '2026-05-03'::timestamptz, 'tentative', 35),
    ('NEET PG', 'Medical', 'NBEMS', '2026-03-01'::timestamptz, 'tentative', 36),
    ('JEE Main', 'Engineering', 'NTA', '2027-01-10'::timestamptz, 'tentative', 37),
    ('JEE Advanced', 'Engineering', 'IIT', '2027-05-23'::timestamptz, 'tentative', 38),
    ('BITSAT', 'Engineering', 'BITS Pilani', '2026-05-24'::timestamptz, 'tentative', 39),
    ('NIFT Entrance', 'Engineering', 'NTA', '2027-02-08'::timestamptz, 'tentative', 40),
    ('NID DAT', 'Engineering', 'NID', '2026-12-20'::timestamptz, 'tentative', 41),
    ('CA Foundation', 'Tech/PG', 'ICAI', '2026-06-21'::timestamptz, 'tentative', 42),
    ('CA Intermediate', 'Tech/PG', 'ICAI', '2026-11-07'::timestamptz, 'tentative', 43),
    ('CMA Foundation', 'Tech/PG', 'ICMAI', '2026-06-28'::timestamptz, 'tentative', 44),
    ('CSEET', 'Tech/PG', 'ICSI', '2026-11-10'::timestamptz, 'tentative', 45),
    ('CTET', 'Govt', 'CBSE', '2026-07-12'::timestamptz, 'tentative', 46),
    ('UPTET', 'Govt', 'UPBEB', '2026-12-27'::timestamptz, 'tentative', 47),
    ('REET', 'Govt', 'RBSE', '2026-02-15'::timestamptz, 'tentative', 48),
    ('CBSE Class 12 Board', 'Board Exams', 'CBSE', '2027-03-01'::timestamptz, 'tentative', 49),
    ('CBSE Class 10 Board', 'Board Exams', 'CBSE', '2027-03-05'::timestamptz, 'tentative', 50)
),
ins AS (
  INSERT INTO public.exams (
    name,
    category,
    conducting_body,
    exam_date,
    date_status,
    color,
    is_active,
    created_at
  )
  SELECT
    s.name,
    s.category,
    s.conducting_body,
    s.exam_date,
    s.date_status,
    '#6C63FF',
    true,
    now()
  FROM seed s
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.exams e
    WHERE lower(trim(e.name)) = lower(trim(s.name))
  )
  RETURNING id
)
UPDATE public.exams e
SET
  category = s.category,
  conducting_body = s.conducting_body,
  exam_date = COALESCE(e.exam_date, s.exam_date),
  date_status = COALESCE(e.date_status, s.date_status),
  is_active = true,
  color = COALESCE(e.color, '#6C63FF')
FROM seed s
WHERE lower(trim(e.name)) = lower(trim(s.name));
