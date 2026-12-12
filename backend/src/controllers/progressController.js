const { getSupabaseClient } = require('../config/supabase');
const { formatCourse } = require('./courseController');
const { syncStudentLmsState } = require('../services/lmsProgressService');

const ENROLLMENTS_TABLE = 'enrollments';

/**
 * GET /api/progress/dashboard
 * Aggregates live Task 5 LMS progress, assessments, assignments, and certificates
 * across all courses the authenticated student is enrolled in.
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

    const validEnrollments = (enrollments || []).filter((e) => e.courses);

    const enrichedCourses = [];
    const allAssessmentsHistory = [];
    const allAssignments = [];
    const certificates = [];

    let completedAssessmentsCount = 0;
    let pendingAssessmentsCount = 0;
    let submittedAssignmentsCount = 0;
    let pendingAssignmentsCount = 0;

    for (const item of validEnrollments) {
      const course = formatCourse(item.courses);
      const lms = await syncStudentLmsState(supabase, userId, course.id);
      const summary = lms.summary;

      // Weekly + Final assessment counts
      const weeklyTotal = summary.total_weekly_assessments;
      const weeklyDone = summary.passed_weekly_assessments;
      const finalTotal = lms.finalAssessment ? 1 : 0;
      const finalDone = summary.final_assessment_passed ? 1 : 0;

      completedAssessmentsCount += weeklyDone + finalDone;
      pendingAssessmentsCount += Math.max(0, weeklyTotal - weeklyDone) + Math.max(0, finalTotal - finalDone);

      submittedAssignmentsCount += summary.assignments_submitted;
      pendingAssignmentsCount += summary.pending_assignments;

      // Assessment history entries (weekly & final attempts)
      for (const att of lms.attempts) {
        if (att.assessment_type === 'weekly' || att.assessment_type === 'final') {
          const matchingWeek = lms.weeks.find((w) => w.id === att.week_id);
          allAssessmentsHistory.push({
            attempt_id: att.id,
            course_id: course.id,
            course_name: course.course_name,
            assessment_type: att.assessment_type,
            label:
              att.assessment_type === 'final'
                ? 'Final Assessment'
                : `Week ${matchingWeek?.week_number || ''} Assessment`,
            attempt_number: att.attempt_number,
            marks_obtained: att.marks_obtained,
            total_marks: att.total_marks,
            percentage: att.percentage,
            passed: att.passed,
            submitted_at: att.submitted_at,
          });
        }
      }

      // Assignments list across enrolled courses
      for (const w of lms.weeks) {
        if (!w.assignment) continue;
        const dueDate = new Date(
          new Date(item.enrolled_at).getTime() + (w.assignment.due_days_after_enroll || w.week_number * 7) * 86400000
        ).toISOString();

        allAssignments.push({
          assignment_id: w.assignment.id,
          course_id: course.id,
          course_name: course.course_name,
          week_number: w.week_number,
          title: w.assignment.title,
          due_date: dueDate,
          max_marks: w.assignment.max_marks,
          submitted: w.assignment_submitted,
          status: w.assignment_submission ? w.assignment_submission.status : 'pending',
          marks_obtained: w.assignment_submission?.marks_obtained ?? null,
          feedback: w.assignment_submission?.feedback || null,
          submitted_at: w.assignment_submission?.submitted_at || null,
        });
      }

      if (lms.certificate) {
        certificates.push(lms.certificate);
      }

      const completionStatus =
        summary.completion_percentage === 100 && summary.final_assessment_passed
          ? 'Completed'
          : summary.completion_percentage > 0
          ? 'In Progress'
          : 'Enrolled';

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
        completion_percentage: summary.completion_percentage,
        completed_modules: summary.completed_modules,
        total_modules: summary.total_modules,
        remaining_modules: summary.pending_modules,
        completed_weeks: summary.completed_weeks,
        total_weeks: summary.total_weeks,
        remaining_weeks: summary.remaining_weeks,
        assignments_submitted: summary.assignments_submitted,
        pending_assignments: summary.pending_assignments,
        final_assessment_passed: summary.final_assessment_passed,
        has_certificate: Boolean(lms.certificate),
      });
    }

    const completedCourses = enrichedCourses.filter((c) => c.status === 'Completed');
    const currentlyLearning = enrichedCourses.filter((c) => c.status !== 'Completed');

    const overallProgress =
      enrichedCourses.length > 0
        ? Math.round(
            enrichedCourses.reduce((sum, c) => sum + c.completion_percentage, 0) /
              enrichedCourses.length
          )
        : 0;

    allAssessmentsHistory.sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at));

    return res.status(200).json({
      success: true,
      data: {
        overview: {
          total_enrolled_courses: enrichedCourses.length,
          completed_courses: completedCourses.length,
          currently_learning_courses: currentlyLearning.length,
          overall_learning_progress: overallProgress,
          completed_assessments: completedAssessmentsCount,
          pending_assessments: pendingAssessmentsCount,
          submitted_assignments: submittedAssignmentsCount,
          pending_assignments: pendingAssignmentsCount,
          earned_certificates: certificates.length,
        },
        currently_learning: currentlyLearning,
        completed_courses: completedCourses,
        assessment_history: allAssessmentsHistory,
        assignments: allAssignments,
        certificates,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
};
