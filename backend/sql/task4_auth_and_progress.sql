-- =============================================================================
-- FreeCourse Hub — Task 4 Migration: Authentication, Profiles & Progress
-- Review and run this script in your existing Supabase SQL Editor.
--
-- Safety guarantees:
--   - Preserves existing `public.courses`, `course_weeks`, `course_topics`, and `enrollments` rows
--   - Does NOT duplicate existing courses
--   - Adds user ownership, RLS policies, indexes, constraints, and triggers
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Shared updated_at Trigger Function
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 2. Student Profiles Table (`public.profiles`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) > 0),
  email TEXT NOT NULL UNIQUE,
  learning_status TEXT NOT NULL DEFAULT 'Active Learner'
    CHECK (learning_status IN ('Active Learner', 'Completed Goal', 'Taking a Break')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles (email);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Automatically create a profile row whenever a new user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 3. Update `public.enrollments` to Support Authenticated `user_id`
-- -----------------------------------------------------------------------------
ALTER TABLE public.enrollments
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.enrollments
  ALTER COLUMN visitor_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_enrollments_user_id
  ON public.enrollments (user_id, enrolled_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_enrollments_user_course
  ON public.enrollments (user_id, course_id)
  WHERE user_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 4. Student Course Progress Table (`public.student_course_progress`)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_course_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  completed_topic_ids UUID[] NOT NULL DEFAULT '{}',
  submitted_week_numbers INTEGER[] NOT NULL DEFAULT '{}',
  assessment_scores JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_modules INTEGER NOT NULL DEFAULT 0 CHECK (total_modules >= 0),
  completed_modules INTEGER NOT NULL DEFAULT 0 CHECK (completed_modules >= 0),
  total_weeks INTEGER NOT NULL DEFAULT 0 CHECK (total_weeks >= 0),
  completed_weeks INTEGER NOT NULL DEFAULT 0 CHECK (completed_weeks >= 0),
  total_assignments INTEGER NOT NULL DEFAULT 0 CHECK (total_assignments >= 0),
  assignments_submitted INTEGER NOT NULL DEFAULT 0 CHECK (assignments_submitted >= 0),
  completion_percentage INTEGER NOT NULL DEFAULT 0 CHECK (completion_percentage >= 0 AND completion_percentage <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_student_course_progress UNIQUE (user_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_student_progress_user_id
  ON public.student_course_progress (user_id, course_id);

DROP TRIGGER IF EXISTS trg_student_progress_updated_at ON public.student_course_progress;
CREATE TRIGGER trg_student_progress_updated_at
  BEFORE UPDATE ON public.student_course_progress
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Row Level Security (RLS) Policies
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_course_progress ENABLE ROW LEVEL SECURITY;

-- Profiles: students can read/insert/update only their own profile
DROP POLICY IF EXISTS "Students can view own profile" ON public.profiles;
CREATE POLICY "Students can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Students can insert own profile" ON public.profiles;
CREATE POLICY "Students can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Students can update own profile" ON public.profiles;
CREATE POLICY "Students can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Enrollments: students can manage only their own enrollment records
DROP POLICY IF EXISTS "Students can view own enrollments" ON public.enrollments;
CREATE POLICY "Students can view own enrollments"
  ON public.enrollments FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students can create own enrollments" ON public.enrollments;
CREATE POLICY "Students can create own enrollments"
  ON public.enrollments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students can update own enrollments" ON public.enrollments;
CREATE POLICY "Students can update own enrollments"
  ON public.enrollments FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students can delete own enrollments" ON public.enrollments;
CREATE POLICY "Students can delete own enrollments"
  ON public.enrollments FOR DELETE
  USING (auth.uid() = user_id);

-- Student Course Progress: students can access/update only their own progress
DROP POLICY IF EXISTS "Students can view own progress" ON public.student_course_progress;
CREATE POLICY "Students can view own progress"
  ON public.student_course_progress FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students can create own progress" ON public.student_course_progress;
CREATE POLICY "Students can create own progress"
  ON public.student_course_progress FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students can update own progress" ON public.student_course_progress;
CREATE POLICY "Students can update own progress"
  ON public.student_course_progress FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students can delete own progress" ON public.student_course_progress;
CREATE POLICY "Students can delete own progress"
  ON public.student_course_progress FOR DELETE
  USING (auth.uid() = user_id);

-- Public read access for course catalog and syllabus tables (if not already set)
DROP POLICY IF EXISTS "Public read courses" ON public.courses;
CREATE POLICY "Public read courses"
  ON public.courses FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read course weeks" ON public.course_weeks;
CREATE POLICY "Public read course weeks"
  ON public.course_weeks FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read course topics" ON public.course_topics;
CREATE POLICY "Public read course topics"
  ON public.course_topics FOR SELECT
  USING (true);
