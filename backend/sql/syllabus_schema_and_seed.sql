-- =============================================================================
-- FreeCourse Hub — Complete Fresh Setup Schema (Platform-Owned Courses)
-- Note: For existing Supabase databases, run `migration_owned_courses_and_enrollments.sql`
--       instead so existing course records and weekly syllabus topics are preserved.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Courses (Owned and provided directly by FreeCourse Hub)
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_name TEXT NOT NULL CHECK (char_length(trim(course_name)) > 0),
  domain TEXT NOT NULL CHECK (char_length(trim(domain)) > 0),
  description TEXT,
  duration_weeks INTEGER NOT NULL DEFAULT 4 CHECK (duration_weeks >= 3 AND duration_weeks <= 8),
  certificate_available BOOLEAN NOT NULL DEFAULT false,
  course_image TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_domain ON public.courses (domain);
CREATE INDEX IF NOT EXISTS idx_courses_course_name ON public.courses (course_name);
CREATE INDEX IF NOT EXISTS idx_courses_created_at ON public.courses (created_at DESC);

-- 2. Course Weeks
CREATE TABLE IF NOT EXISTS public.course_weeks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL CHECK (week_number >= 1),
  week_title TEXT NOT NULL CHECK (char_length(trim(week_title)) > 0),
  CONSTRAINT uq_course_weeks_course_week UNIQUE (course_id, week_number)
);

CREATE INDEX IF NOT EXISTS idx_course_weeks_course_id
  ON public.course_weeks (course_id, week_number ASC);

-- 3. Course Topics
CREATE TABLE IF NOT EXISTS public.course_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_id UUID NOT NULL REFERENCES public.course_weeks(id) ON DELETE CASCADE,
  topic_title TEXT NOT NULL CHECK (char_length(trim(topic_title)) > 0),
  topic_order INTEGER NOT NULL CHECK (topic_order >= 1),
  CONSTRAINT uq_course_topics_week_order UNIQUE (week_id, topic_order)
);

CREATE INDEX IF NOT EXISTS idx_course_topics_week_id
  ON public.course_topics (week_id, topic_order ASC);

-- 4. Enrollments
CREATE TABLE IF NOT EXISTS public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id TEXT NOT NULL CHECK (char_length(trim(visitor_id)) > 0),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'enrolled' CHECK (char_length(trim(status)) > 0),
  CONSTRAINT uq_enrollments_visitor_course UNIQUE (visitor_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_visitor_id
  ON public.enrollments (visitor_id, enrolled_at DESC);

-- 5. Row Level Security
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_weeks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
