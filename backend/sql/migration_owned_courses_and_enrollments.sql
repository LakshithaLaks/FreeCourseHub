-- =============================================================================
-- FreeCourse Hub — Safe Migration: Platform-Owned Courses & Supabase Enrollments
-- Review and run this script manually in your Supabase SQL Editor.
--
-- Safety guarantees:
--   - Does NOT drop existing tables
--   - Does NOT delete existing `public.courses`, `course_weeks`, or `course_topics` rows
--   - Uses IF NOT EXISTS and idempotent backfills
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Migrate `public.courses` to `course_name` (Platform-Owned Courses)
-- -----------------------------------------------------------------------------
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS course_name TEXT;

-- Backfill `course_name` from legacy `title` on existing records
UPDATE public.courses
SET course_name = COALESCE(NULLIF(trim(course_name), ''), title)
WHERE course_name IS NULL OR trim(course_name) = '';

-- Enforce NOT NULL and non-empty check on `course_name`
ALTER TABLE public.courses
  ALTER COLUMN course_name SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_courses_course_name_nonempty'
      AND conrelid = 'public.courses'::regclass
  ) THEN
    ALTER TABLE public.courses
      ADD CONSTRAINT chk_courses_course_name_nonempty CHECK (char_length(trim(course_name)) > 0);
  END IF;
END $$;

-- Relax legacy NOT NULL constraints on `title` and `provider` so new inserts
-- using only the owned-courses schema succeed cleanly without dropping columns.
ALTER TABLE public.courses
  ALTER COLUMN title DROP NOT NULL,
  ALTER COLUMN provider DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_courses_course_name ON public.courses (course_name);

-- -----------------------------------------------------------------------------
-- 2. Create `public.enrollments` Table (Links visitor_id + course_id)
-- -----------------------------------------------------------------------------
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

CREATE INDEX IF NOT EXISTS idx_enrollments_course_id
  ON public.enrollments (course_id);

-- -----------------------------------------------------------------------------
-- 3. Row Level Security (Backend accesses tables via SUPABASE_SERVICE_ROLE_KEY)
-- -----------------------------------------------------------------------------
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- OPTIONAL CLEANUP OF LEGACY COLUMNS & TABLES (Review carefully before running)
-- The backend no longer reads or exposes `provider`, `enrollment_link`, or
-- `course_notes`. If you wish to remove legacy artifacts manually later:
--
-- ALTER TABLE public.courses
--   DROP COLUMN IF EXISTS provider,
--   DROP COLUMN IF EXISTS enrollment_link,
--   DROP COLUMN IF EXISTS title,
--   DROP COLUMN IF EXISTS category,
--   DROP COLUMN IF EXISTS level,
--   DROP COLUMN IF EXISTS duration,
--   DROP COLUMN IF EXISTS image_url,
--   DROP COLUMN IF EXISTS syllabus,
--   DROP COLUMN IF EXISTS learning_objectives,
--   DROP COLUMN IF EXISTS updated_at;
--
-- DROP TABLE IF EXISTS public.providers;
-- DROP TABLE IF EXISTS public.course_notes;
-- =============================================================================
