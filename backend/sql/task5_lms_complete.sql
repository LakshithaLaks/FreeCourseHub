-- =============================================================================
-- FreeCourse Hub — Task 5 Complete LMS Migration
-- Creates tables for:
--   - course_modules, module_topics, weekly_learning_schedules, learning_materials
--   - module_progress, weekly_progress
--   - assessment_questions, assessment_attempts, assessment_answers
--   - weekly_assessments, assignments, assignment_submissions, final_assessments
--   - course_completions, certificates
-- Preserves all existing `courses`, `course_weeks`, `course_topics`, `profiles`,
-- `enrollments`, and `student_course_progress` records.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Course Modules & Module Topics
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.course_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  week_id UUID NOT NULL REFERENCES public.course_weeks(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL CHECK (week_number >= 1),
  module_number INTEGER NOT NULL CHECK (module_number >= 1),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  learning_objectives TEXT[] NOT NULL DEFAULT '{}',
  pass_percentage INTEGER NOT NULL DEFAULT 60 CHECK (pass_percentage >= 1 AND pass_percentage <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_course_modules_order UNIQUE (course_id, module_number)
);

CREATE INDEX IF NOT EXISTS idx_course_modules_course_week
  ON public.course_modules (course_id, week_number ASC, module_number ASC);

CREATE TABLE IF NOT EXISTS public.module_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES public.course_modules(id) ON DELETE CASCADE,
  topic_title TEXT NOT NULL CHECK (char_length(trim(topic_title)) > 0),
  topic_order INTEGER NOT NULL CHECK (topic_order >= 1),
  CONSTRAINT uq_module_topics_order UNIQUE (module_id, topic_order)
);

CREATE INDEX IF NOT EXISTS idx_module_topics_module
  ON public.module_topics (module_id, topic_order ASC);

-- -----------------------------------------------------------------------------
-- 2. Weekly Learning Schedules
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.weekly_learning_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  week_id UUID NOT NULL REFERENCES public.course_weeks(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL CHECK (week_number >= 1),
  schedule_summary TEXT NOT NULL DEFAULT '',
  estimated_hours INTEGER NOT NULL DEFAULT 6 CHECK (estimated_hours >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_weekly_schedule_course_week UNIQUE (course_id, week_number)
);

-- -----------------------------------------------------------------------------
-- 3. Protected Learning Materials & PDF Metadata
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.learning_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  module_id UUID NOT NULL UNIQUE REFERENCES public.course_modules(id) ON DELETE CASCADE,
  introduction TEXT NOT NULL,
  theory_explanation TEXT NOT NULL,
  programming_syntax TEXT NOT NULL DEFAULT '',
  syntax_explanation TEXT NOT NULL DEFAULT '',
  practical_examples TEXT NOT NULL DEFAULT '',
  sample_program TEXT NOT NULL DEFAULT '',
  expected_output TEXT NOT NULL DEFAULT '',
  real_world_applications TEXT NOT NULL DEFAULT '',
  practice_exercises TEXT NOT NULL DEFAULT '',
  module_summary TEXT NOT NULL DEFAULT '',
  pdf_bucket TEXT NOT NULL DEFAULT 'study-materials',
  pdf_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learning_materials_course
  ON public.learning_materials (course_id, module_id);

-- -----------------------------------------------------------------------------
-- 4. Student Module Progress & Weekly Progress
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.module_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES public.course_modules(id) ON DELETE CASCADE,
  material_viewed BOOLEAN NOT NULL DEFAULT false,
  pdf_downloaded BOOLEAN NOT NULL DEFAULT false,
  assessment_passed BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'locked' CHECK (status IN ('locked', 'unlocked', 'completed')),
  unlocked_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_module_progress_user_module UNIQUE (user_id, module_id)
);

CREATE INDEX IF NOT EXISTS idx_module_progress_user_course
  ON public.module_progress (user_id, course_id);

CREATE TABLE IF NOT EXISTS public.weekly_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  week_id UUID NOT NULL REFERENCES public.course_weeks(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL CHECK (week_number >= 1),
  total_modules INTEGER NOT NULL DEFAULT 0,
  completed_modules INTEGER NOT NULL DEFAULT 0,
  weekly_assessment_passed BOOLEAN NOT NULL DEFAULT false,
  assignment_submitted BOOLEAN NOT NULL DEFAULT false,
  completed BOOLEAN NOT NULL DEFAULT false,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_weekly_progress_user_week UNIQUE (user_id, week_id)
);

CREATE INDEX IF NOT EXISTS idx_weekly_progress_user_course
  ON public.weekly_progress (user_id, course_id, week_number ASC);

-- -----------------------------------------------------------------------------
-- 5. Assessments: Weekly Assessments, Final Assessments, Questions, Attempts, Answers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.weekly_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  week_id UUID NOT NULL UNIQUE REFERENCES public.course_weeks(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL CHECK (week_number >= 1),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  total_questions INTEGER NOT NULL DEFAULT 5 CHECK (total_questions >= 1),
  pass_percentage INTEGER NOT NULL DEFAULT 60 CHECK (pass_percentage >= 1 AND pass_percentage <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.final_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL UNIQUE REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  total_questions INTEGER NOT NULL DEFAULT 15 CHECK (total_questions >= 1),
  pass_percentage INTEGER NOT NULL DEFAULT 60 CHECK (pass_percentage >= 1 AND pass_percentage <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.assessment_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  module_id UUID REFERENCES public.course_modules(id) ON DELETE CASCADE,
  week_id UUID REFERENCES public.course_weeks(id) ON DELETE CASCADE,
  assessment_type TEXT NOT NULL CHECK (assessment_type IN ('module', 'weekly', 'final')),
  question_text TEXT NOT NULL CHECK (char_length(trim(question_text)) > 0),
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_option CHAR(1) NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
  explanation TEXT NOT NULL DEFAULT '',
  question_order INTEGER NOT NULL CHECK (question_order >= 1)
);

CREATE INDEX IF NOT EXISTS idx_assessment_questions_lookup
  ON public.assessment_questions (course_id, assessment_type, module_id, week_id, question_order ASC);

CREATE TABLE IF NOT EXISTS public.assessment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  module_id UUID REFERENCES public.course_modules(id) ON DELETE CASCADE,
  week_id UUID REFERENCES public.course_weeks(id) ON DELETE CASCADE,
  assessment_type TEXT NOT NULL CHECK (assessment_type IN ('module', 'weekly', 'final')),
  attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
  marks_obtained INTEGER NOT NULL CHECK (marks_obtained >= 0),
  total_marks INTEGER NOT NULL CHECK (total_marks >= 1),
  percentage INTEGER NOT NULL CHECK (percentage >= 0 AND percentage <= 100),
  passed BOOLEAN NOT NULL DEFAULT false,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assessment_attempts_user_course
  ON public.assessment_attempts (user_id, course_id, assessment_type, submitted_at DESC);

CREATE TABLE IF NOT EXISTS public.assessment_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.assessment_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.assessment_questions(id) ON DELETE CASCADE,
  selected_option CHAR(1) NOT NULL CHECK (selected_option IN ('A', 'B', 'C', 'D')),
  is_correct BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_assessment_answers_attempt
  ON public.assessment_answers (attempt_id);

-- -----------------------------------------------------------------------------
-- 6. Assignments & Assignment Submissions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  week_id UUID NOT NULL REFERENCES public.course_weeks(id) ON DELETE CASCADE,
  module_id UUID REFERENCES public.course_modules(id) ON DELETE SET NULL,
  week_number INTEGER NOT NULL CHECK (week_number >= 1),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  instructions TEXT NOT NULL,
  due_days_after_enroll INTEGER NOT NULL DEFAULT 7 CHECK (due_days_after_enroll >= 1),
  max_marks INTEGER NOT NULL DEFAULT 100 CHECK (max_marks >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_assignments_course_week UNIQUE (course_id, week_number)
);

CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  answer_text TEXT NOT NULL DEFAULT '',
  file_bucket TEXT DEFAULT 'assignment-submissions',
  file_path TEXT,
  file_name TEXT,
  status TEXT NOT NULL DEFAULT 'evaluated' CHECK (status IN ('submitted', 'evaluated')),
  marks_obtained INTEGER CHECK (marks_obtained >= 0),
  feedback TEXT NOT NULL DEFAULT '',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  evaluated_at TIMESTAMPTZ,
  CONSTRAINT uq_assignment_submission_user UNIQUE (assignment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_assignment_submissions_user_course
  ON public.assignment_submissions (user_id, course_id);

-- -----------------------------------------------------------------------------
-- 7. Course Completions & Certificates
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.course_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  final_attempt_id UUID REFERENCES public.assessment_attempts(id) ON DELETE SET NULL,
  final_score INTEGER NOT NULL CHECK (final_score >= 0),
  final_total_marks INTEGER NOT NULL CHECK (final_total_marks >= 1),
  final_percentage INTEGER NOT NULL CHECK (final_percentage >= 0 AND final_percentage <= 100),
  CONSTRAINT uq_course_completion_user UNIQUE (user_id, course_id)
);

CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  certificate_code TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  course_name TEXT NOT NULL,
  course_duration TEXT NOT NULL,
  course_start_date TIMESTAMPTZ NOT NULL,
  course_completion_date TIMESTAMPTZ NOT NULL,
  final_score INTEGER NOT NULL CHECK (final_score >= 0),
  final_total_marks INTEGER NOT NULL CHECK (final_total_marks >= 1),
  final_percentage INTEGER NOT NULL CHECK (final_percentage >= 0 AND final_percentage <= 100),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  pdf_bucket TEXT NOT NULL DEFAULT 'certificates',
  pdf_path TEXT,
  CONSTRAINT uq_certificate_user_course UNIQUE (user_id, course_id)
);

CREATE INDEX IF NOT EXISTS idx_certificates_user
  ON public.certificates (user_id, issued_at DESC);

-- -----------------------------------------------------------------------------
-- 8. Row Level Security (RLS) Policies — Strict Pre-Enrollment Protection
-- -----------------------------------------------------------------------------
ALTER TABLE public.course_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_learning_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.final_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

-- Public syllabus metadata ONLY: course_modules titles & module_topics (no learning_materials, no assessment_questions!)
DROP POLICY IF EXISTS "Public read module syllabus titles" ON public.course_modules;
CREATE POLICY "Public read module syllabus titles"
  ON public.course_modules FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read module topic headings" ON public.module_topics;
CREATE POLICY "Public read module topic headings"
  ON public.module_topics FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Public read weekly schedules" ON public.weekly_learning_schedules;
CREATE POLICY "Public read weekly schedules"
  ON public.weekly_learning_schedules FOR SELECT
  USING (true);

-- Enrolled-only protected content: learning_materials, weekly_assessments, final_assessments, assignments
DROP POLICY IF EXISTS "Enrolled students read learning materials" ON public.learning_materials;
CREATE POLICY "Enrolled students read learning materials"
  ON public.learning_materials FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.user_id = auth.uid() AND e.course_id = learning_materials.course_id
    )
  );

DROP POLICY IF EXISTS "Enrolled students read weekly assessments" ON public.weekly_assessments;
CREATE POLICY "Enrolled students read weekly assessments"
  ON public.weekly_assessments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.user_id = auth.uid() AND e.course_id = weekly_assessments.course_id
    )
  );

DROP POLICY IF EXISTS "Enrolled students read final assessments" ON public.final_assessments;
CREATE POLICY "Enrolled students read final assessments"
  ON public.final_assessments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.user_id = auth.uid() AND e.course_id = final_assessments.course_id
    )
  );

DROP POLICY IF EXISTS "Enrolled students read assignments" ON public.assignments;
CREATE POLICY "Enrolled students read assignments"
  ON public.assignments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.user_id = auth.uid() AND e.course_id = assignments.course_id
    )
  );

-- Note: `assessment_questions` intentionally has NO client SELECT policy so correct_option
-- can never be queried directly from the browser; only the Express backend reads it.

-- Student-owned progress, attempts, answers, submissions, completions, and certificates
DROP POLICY IF EXISTS "Students manage own module progress" ON public.module_progress;
CREATE POLICY "Students manage own module progress"
  ON public.module_progress FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students manage own weekly progress" ON public.weekly_progress;
CREATE POLICY "Students manage own weekly progress"
  ON public.weekly_progress FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students read own assessment attempts" ON public.assessment_attempts;
CREATE POLICY "Students read own assessment attempts"
  ON public.assessment_attempts FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students insert own assessment attempts" ON public.assessment_attempts;
CREATE POLICY "Students insert own assessment attempts"
  ON public.assessment_attempts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students read own assessment answers" ON public.assessment_answers;
CREATE POLICY "Students read own assessment answers"
  ON public.assessment_answers FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.assessment_attempts a
      WHERE a.id = assessment_answers.attempt_id AND a.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Students manage own assignment submissions" ON public.assignment_submissions;
CREATE POLICY "Students manage own assignment submissions"
  ON public.assignment_submissions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students read own course completions" ON public.course_completions;
CREATE POLICY "Students read own course completions"
  ON public.course_completions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Students read own certificates" ON public.certificates;
CREATE POLICY "Students read own certificates"
  ON public.certificates FOR SELECT
  USING (auth.uid() = user_id);
