const { getSupabaseClient } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');
const { formatCourse } = require('./courseController');

const COURSES_TABLE = 'courses';
const WEEKS_TABLE = 'course_weeks';
const TOPICS_TABLE = 'course_topics';
const ENROLLMENTS_TABLE = 'enrollments';
const PROGRESS_TABLE = 'student_course_progress';

/**
 * Fetches course weeks and topics for a course and calculates progress metrics
 * deterministically from real Supabase rows.
 */
async function loadCourseStructure(supabase, courseId) {
  const { data: weeks, error: weeksError } = await supabase
    .from(WEEKS_TABLE)
    .select('id, course_id, week_number, week_title')
    .eq('course_id', courseId)
    .order('week_number', { ascending: true });

  if (weeksError) throw weeksError;

  let topics = [];
  if (weeks.length > 0) {
    const weekIds = weeks.map((w) => w.id);
    const { data: topicRows, error: topicsError } = await supabase
      .from(TOPICS_TABLE)
      .select('id, week_id, topic_title, topic_order')
      .in('week_id', weekIds)
      .order('topic_order', { ascending: true });

    if (topicsError) throw topicsError;
    topics = topicRows || [];
  }

  return { weeks, topics };
}

function buildMetrics({ weeks, topics, progressRow }) {
  const validTopicIds = new Set(topics.map((t) => t.id));
  const validWeekNumbers = new Set(weeks.map((w) => w.week_number));

  const rawCompletedTopics = Array.isArray(progressRow?.completed_topic_ids)
    ? progressRow.completed_topic_ids
    : [];
  const completedTopicIds = Array.from(new Set(rawCompletedTopics.filter((id) => validTopicIds.has(id))));
  const completedTopicSet = new Set(completedTopicIds);

  const rawSubmittedWeeks = Array.isArray(progressRow?.submitted_week_numbers)
    ? progressRow.submitted_week_numbers
    : [];
  const submittedWeekNumbers = Array.from(
    new Set(rawSubmittedWeeks.filter((num) => validWeekNumbers.has(num)))
  ).sort((a, b) => a - b);
  const submittedWeekSet = new Set(submittedWeekNumbers);

  const rawAssessments = Array.isArray(progressRow?.assessment_scores)
    ? progressRow.assessment_scores
    : [];
  const assessmentScores = rawAssessments
    .filter((a) => a && validWeekNumbers.has(a.week_number))
    .sort((a, b) => a.week_number - b.week_number);

  const topicsByWeekId = new Map();
  for (const topic of topics) {
    if (!topicsByWeekId.has(topic.week_id)) {
      topicsByWeekId.set(topic.week_id, []);
    }
    topicsByWeekId.get(topic.week_id).push(topic);
  }

  let completedWeeks = 0;
  for (const week of weeks) {
    const weekTopics = topicsByWeekId.get(week.id) || [];
    if (weekTopics.length > 0) {
      if (weekTopics.every((t) => completedTopicSet.has(t.id))) {
        completedWeeks += 1;
      }
    } else if (submittedWeekSet.has(week.week_number)) {
      completedWeeks += 1;
    }
  }

  const totalModules = topics.length;
  const completedModules = completedTopicIds.length;
  const pendingModules = Math.max(0, totalModules - completedModules);

  const totalWeeks = weeks.length;
  const remainingWeeks = Math.max(0, totalWeeks - completedWeeks);

  const totalAssignments = totalWeeks;
  const assignmentsSubmitted = submittedWeekNumbers.length;
  const pendingAssignments = Math.max(0, totalAssignments - assignmentsSubmitted);

  const totalAssessments = totalWeeks;
  const completedAssessments = assessmentScores.length;
  const pendingAssessments = Math.max(0, totalAssessments - completedAssessments);

  const totalTrackable = totalModules + totalAssignments + totalAssessments;
  const completedTrackable =
    completedModules + assignmentsSubmitted + Math.min(completedAssessments, totalAssessments);
  const completionPercentage =
    totalTrackable > 0 ? Math.min(100, Math.round((completedTrackable / totalTrackable) * 100)) : 0;

  return {
    completedTopicIds,
    submittedWeekNumbers,
    assessmentScores,
    total_modules: totalModules,
    completed_modules: completedModules,
    pending_modules: pendingModules,
    total_weeks: totalWeeks,
    completed_weeks: completedWeeks,
    remaining_weeks: remainingWeeks,
    total_assignments: totalAssignments,
    assignments_submitted: assignmentsSubmitted,
    pending_assignments: pendingAssignments,
    total_assessments: totalAssessments,
    completed_assessments: completedAssessments,
    pending_assessments: pendingAssessments,
    completion_percentage: completionPercentage,
  };
}

async function syncProgressAndEnrollment(supabase, { userId, courseId, completedTopicIds, submittedWeekNumbers, assessmentScores }) {
  const { weeks, topics } = await loadCourseStructure(supabase, courseId);
  const metrics = buildMetrics({
    weeks,
    topics,
    progressRow: {
      completed_topic_ids: completedTopicIds,
      submitted_week_numbers: submittedWeekNumbers,
      assessment_scores: assessmentScores,
    },
  });

  const upsertPayload = {
    user_id: userId,
    course_id: courseId,
    completed_topic_ids: metrics.completedTopicIds,
    submitted_week_numbers: metrics.submittedWeekNumbers,
    assessment_scores: metrics.assessmentScores,
    total_modules: metrics.total_modules,
    completed_modules: metrics.completed_modules,
    total_weeks: metrics.total_weeks,
    completed_weeks: metrics.completed_weeks,
    total_assignments: metrics.total_assignments,
    assignments_submitted: metrics.assignments_submitted,
    completion_percentage: metrics.completion_percentage,
    updated_at: new Date().toISOString(),
  };

  const { data: savedProgress, error: upsertError } = await supabase
    .from(PROGRESS_TABLE)
    .upsert(upsertPayload, { onConflict: 'user_id,course_id' })
    .select('*')
    .single();

  if (upsertError) throw upsertError;

  const enrollmentStatus =
    metrics.completion_percentage === 100
      ? 'completed'
      : metrics.completion_percentage > 0
      ? 'in_progress'
      : 'enrolled';

  await supabase
    .from(ENROLLMENTS_TABLE)
    .update({ status: enrollmentStatus })
    .eq('user_id', userId)
    .eq('course_id', courseId);

  return { weeks, topics, metrics, savedProgress, enrollmentStatus };
}

async function ensureEnrolledAndGetProgress(supabase, userId, courseId) {
  const { data: enrollment, error: enrollError } = await supabase
    .from(ENROLLMENTS_TABLE)
    .select('*, courses(*)')
    .eq('user_id', userId)
    .eq('course_id', courseId)
    .maybeSingle();

  if (enrollError) throw enrollError;
  if (!enrollment || !enrollment.courses) {
    throw new AppError('You are not enrolled in this course.', 403, 'NOT_ENROLLED');
  }

  let { data: progressRow, error: progError } = await supabase
    .from(PROGRESS_TABLE)
    .select('*')
    .eq('user_id', userId)
    .eq('course_id', courseId)
    .maybeSingle();

  if (progError) throw progError;

  if (!progressRow) {
    const synced = await syncProgressAndEnrollment(supabase, {
      userId,
      courseId,
      completedTopicIds: [],
      submittedWeekNumbers: [],
      assessmentScores: [],
    });
    progressRow = synced.savedProgress;
  }

  return { enrollment, progressRow };
}

/**
 * GET /api/progress/dashboard
 * Returns Student Dashboard overview stats + Currently Learning & Completed Courses.
 */
async function getDashboard(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;

    const { data: enrollments, error: enrollError } = await supabase
      .from(ENROLLMENTS_TABLE)
      .select('id, course_id, enrolled_at, status, courses(*)')
      .eq('user_id', userId)
      .order('enrolled_at', { ascending: false });

    if (enrollError) return next(enrollError);

    const { data: progressRows, error: progError } = await supabase
      .from(PROGRESS_TABLE)
      .select('*')
      .eq('user_id', userId);

    if (progError) return next(progError);

    const progressMap = new Map();
    for (const row of progressRows || []) {
      progressMap.set(row.course_id, row);
    }

    const validEnrollments = (enrollments || []).filter((e) => e.courses);
    const enrichedCourses = [];
    let totalAssessmentsCompleted = 0;
    let totalAssessmentsPending = 0;

    for (const item of validEnrollments) {
      const course = formatCourse(item.courses);
      let prog = progressMap.get(item.course_id);

      const { weeks, topics } = await loadCourseStructure(supabase, item.course_id);
      if (!prog) {
        const synced = await syncProgressAndEnrollment(supabase, {
          userId,
          courseId: item.course_id,
          completedTopicIds: [],
          submittedWeekNumbers: [],
          assessmentScores: [],
        });
        prog = synced.savedProgress;
      }

      const metrics = buildMetrics({ weeks, topics, progressRow: prog });
      totalAssessmentsCompleted += metrics.completed_assessments;
      totalAssessmentsPending += metrics.pending_assessments;

      const completionStatus =
        metrics.completion_percentage === 100
          ? 'Completed'
          : metrics.completion_percentage > 0
          ? 'In Progress'
          : 'Not Started';

      enrichedCourses.push({
        enrollment_id: item.id,
        course_id: course.id,
        course_name: course.course_name,
        domain: course.domain,
        duration_weeks: course.duration_weeks,
        course_image: course.course_image,
        certificate_available: course.certificate_available,
        enrolled_at: item.enrolled_at,
        status: completionStatus,
        completion_percentage: metrics.completion_percentage,
        completed_modules: metrics.completed_modules,
        total_modules: metrics.total_modules,
        completed_weeks: metrics.completed_weeks,
        total_weeks: metrics.total_weeks,
      });
    }

    const completedCourses = enrichedCourses.filter((c) => c.completion_percentage === 100);
    const currentlyLearning = enrichedCourses.filter((c) => c.completion_percentage < 100);

    const overallProgress =
      enrichedCourses.length > 0
        ? Math.round(
            enrichedCourses.reduce((sum, c) => sum + c.completion_percentage, 0) /
              enrichedCourses.length
          )
        : 0;

    return res.status(200).json({
      success: true,
      data: {
        overview: {
          total_enrolled_courses: enrichedCourses.length,
          completed_courses: completedCourses.length,
          currently_learning_courses: currentlyLearning.length,
          overall_learning_progress: overallProgress,
          completed_assessments: totalAssessmentsCompleted,
          pending_assessments: totalAssessmentsPending,
        },
        currently_learning: currentlyLearning,
        completed_courses: completedCourses,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/progress/:courseId
 * Returns detailed course progress and interactive weekly modules/assignments/assessments.
 */
async function getCourseProgress(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId } = req.params;

    const { enrollment, progressRow } = await ensureEnrolledAndGetProgress(supabase, userId, courseId);
    const { weeks, topics } = await loadCourseStructure(supabase, courseId);
    const metrics = buildMetrics({ weeks, topics, progressRow });

    const completedSet = new Set(metrics.completedTopicIds);
    const submittedSet = new Set(metrics.submittedWeekNumbers);
    const assessmentMap = new Map(metrics.assessmentScores.map((a) => [a.week_number, a]));

    const topicsByWeek = new Map();
    for (const t of topics) {
      if (!topicsByWeek.has(t.week_id)) topicsByWeek.set(t.week_id, []);
      topicsByWeek.get(t.week_id).push({
        ...t,
        completed: completedSet.has(t.id),
      });
    }

    const structuredWeeks = weeks.map((week) => {
      const weekTopics = topicsByWeek.get(week.id) || [];
      const weekCompleted =
        weekTopics.length > 0
          ? weekTopics.every((t) => t.completed)
          : submittedSet.has(week.week_number);
      return {
        ...week,
        completed: weekCompleted,
        assignment_submitted: submittedSet.has(week.week_number),
        assessment: assessmentMap.get(week.week_number) || null,
        topics: weekTopics,
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        course: formatCourse(enrollment.courses),
        enrollment: {
          id: enrollment.id,
          enrolled_at: enrollment.enrolled_at,
          status:
            metrics.completion_percentage === 100
              ? 'completed'
              : metrics.completion_percentage > 0
              ? 'in_progress'
              : 'enrolled',
        },
        progress: {
          total_modules: metrics.total_modules,
          completed_modules: metrics.completed_modules,
          pending_modules: metrics.pending_modules,
          total_weeks: metrics.total_weeks,
          completed_weeks: metrics.completed_weeks,
          remaining_weeks: metrics.remaining_weeks,
          total_assignments: metrics.total_assignments,
          assignments_submitted: metrics.assignments_submitted,
          pending_assignments: metrics.pending_assignments,
          total_assessments: metrics.total_assessments,
          completed_assessments: metrics.completed_assessments,
          pending_assessments: metrics.pending_assessments,
          assessment_scores: metrics.assessmentScores,
          completion_percentage: metrics.completion_percentage,
        },
        weeks: structuredWeeks,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/progress/:courseId/modules/:topicId
 * Marks a module topic as completed or pending and recalculates course progress.
 */
async function toggleModuleProgress(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId, topicId } = req.params;

    const { progressRow } = await ensureEnrolledAndGetProgress(supabase, userId, courseId);
    const { topics } = await loadCourseStructure(supabase, courseId);

    const belongsToCourse = topics.some((t) => t.id === topicId);
    if (!belongsToCourse) {
      return next(new AppError('Module topic not found for this course.', 404, 'TOPIC_NOT_FOUND'));
    }

    const nextTopicSet = new Set(progressRow.completed_topic_ids || []);
    if (req.moduleCompleted) {
      nextTopicSet.add(topicId);
    } else {
      nextTopicSet.delete(topicId);
    }

    const synced = await syncProgressAndEnrollment(supabase, {
      userId,
      courseId,
      completedTopicIds: Array.from(nextTopicSet),
      submittedWeekNumbers: progressRow.submitted_week_numbers || [],
      assessmentScores: progressRow.assessment_scores || [],
    });

    return res.status(200).json({
      success: true,
      message: req.moduleCompleted ? 'Module marked as completed.' : 'Module marked as pending.',
      data: synced.metrics,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/progress/:courseId/assignments
 * Submits a weekly assignment for an enrolled course.
 */
async function submitAssignment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId } = req.params;
    const { week_number } = req.validatedAssignment;

    const { progressRow } = await ensureEnrolledAndGetProgress(supabase, userId, courseId);
    const { weeks } = await loadCourseStructure(supabase, courseId);

    if (!weeks.some((w) => w.week_number === week_number)) {
      return next(new AppError(`Week ${week_number} does not exist for this course.`, 404, 'WEEK_NOT_FOUND'));
    }

    const nextWeeks = new Set(progressRow.submitted_week_numbers || []);
    nextWeeks.add(week_number);

    const synced = await syncProgressAndEnrollment(supabase, {
      userId,
      courseId,
      completedTopicIds: progressRow.completed_topic_ids || [],
      submittedWeekNumbers: Array.from(nextWeeks),
      assessmentScores: progressRow.assessment_scores || [],
    });

    return res.status(200).json({
      success: true,
      message: `Week ${week_number} assignment submitted successfully.`,
      data: synced.metrics,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/progress/:courseId/assessments
 * Records an assessment score for a week in an enrolled course.
 */
async function submitAssessment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId } = req.params;
    const assessment = req.validatedAssessment;

    const { progressRow } = await ensureEnrolledAndGetProgress(supabase, userId, courseId);
    const { weeks } = await loadCourseStructure(supabase, courseId);

    if (!weeks.some((w) => w.week_number === assessment.week_number)) {
      return next(
        new AppError(`Week ${assessment.week_number} does not exist for this course.`, 404, 'WEEK_NOT_FOUND')
      );
    }

    const existingScores = Array.isArray(progressRow.assessment_scores)
      ? progressRow.assessment_scores.filter((a) => a.week_number !== assessment.week_number)
      : [];

    existingScores.push({
      ...assessment,
      submitted_at: new Date().toISOString(),
    });

    const synced = await syncProgressAndEnrollment(supabase, {
      userId,
      courseId,
      completedTopicIds: progressRow.completed_topic_ids || [],
      submittedWeekNumbers: progressRow.submitted_week_numbers || [],
      assessmentScores: existingScores,
    });

    return res.status(200).json({
      success: true,
      message: `Week ${assessment.week_number} assessment score recorded.`,
      data: synced.metrics,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  syncProgressAndEnrollment,
  getDashboard,
  getCourseProgress,
  toggleModuleProgress,
  submitAssignment,
  submitAssessment,
};
