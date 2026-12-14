const { getSupabaseClient } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');

/**
 * Verifies the student is enrolled in `courseId` and returns `{ enrollment, course }`.
 */
async function requireEnrollment(supabase, userId, courseId) {
  const { data: enrollment, error } = await supabase
    .from('enrollments')
    .select('*, courses(*)')
    .eq('user_id', userId)
    .eq('course_id', courseId)
    .maybeSingle();

  if (error) throw error;
  if (!enrollment || !enrollment.courses) {
    throw new AppError(
      'Access denied. You must enroll in this course before accessing learning materials or assessments.',
      403,
      'NOT_ENROLLED'
    );
  }
  return enrollment;
}

/**
 * Initializes and synchronizes module_progress, weekly_progress, and student_course_progress
 * for an enrolled student, strictly enforcing sequential module unlocking.
 */
async function syncStudentLmsState(supabase, userId, courseId) {
  const [
    modulesRes,
    weeksRes,
    modProgRes,
    attemptsRes,
    weeklyAssessRes,
    assignmentsRes,
    submissionsRes,
    finalAssessRes,
    certRes,
  ] = await Promise.all([
    supabase
      .from('course_modules')
      .select('id, course_id, week_id, week_number, module_number, title, description, learning_objectives, pass_percentage')
      .eq('course_id', courseId)
      .order('module_number', { ascending: true }),
    supabase
      .from('course_weeks')
      .select('id, week_number, week_title')
      .eq('course_id', courseId)
      .order('week_number', { ascending: true }),
    supabase
      .from('module_progress')
      .select('*')
      .eq('user_id', userId)
      .eq('course_id', courseId),
    supabase
      .from('assessment_attempts')
      .select('*')
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .order('submitted_at', { ascending: false }),
    supabase
      .from('weekly_assessments')
      .select('*')
      .eq('course_id', courseId)
      .order('week_number', { ascending: true }),
    supabase
      .from('assignments')
      .select('*')
      .eq('course_id', courseId)
      .order('week_number', { ascending: true }),
    supabase
      .from('assignment_submissions')
      .select('*')
      .eq('user_id', userId)
      .eq('course_id', courseId),
    supabase
      .from('final_assessments')
      .select('*')
      .eq('course_id', courseId)
      .maybeSingle(),
    supabase
      .from('certificates')
      .select('*')
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .maybeSingle(),
  ]);

  for (const r of [
    modulesRes,
    weeksRes,
    modProgRes,
    attemptsRes,
    weeklyAssessRes,
    assignmentsRes,
    submissionsRes,
    finalAssessRes,
    certRes,
  ]) {
    if (r.error) throw r.error;
  }

  const modules = modulesRes.data || [];
  const weeks = weeksRes.data || [];
  const existingModProgMap = new Map((modProgRes.data || []).map((p) => [p.module_id, p]));
  const attempts = attemptsRes.data || [];
  const weeklyAssessments = weeklyAssessRes.data || [];
  const assignments = assignmentsRes.data || [];
  const submissionsMap = new Map((submissionsRes.data || []).map((s) => [s.assignment_id, s]));
  const finalAssessment = finalAssessRes.data || null;
  const certificate = certRes.data || null;

  // Passed module IDs & passed week IDs from assessment_attempts
  const passedModuleIds = new Set(
    attempts.filter((a) => a.assessment_type === 'module' && a.passed && a.module_id).map((a) => a.module_id)
  );
  const passedWeekIds = new Set(
    attempts.filter((a) => a.assessment_type === 'weekly' && a.passed && a.week_id).map((a) => a.week_id)
  );
  const passedFinal = attempts.some((a) => a.assessment_type === 'final' && a.passed);

  // Enforce sequential unlocking across modules 1..N
  const modUpserts = [];
  const computedModules = [];
  let prevModulePassed = true; // Module 1 is unlocked upon enrollment

  for (const mod of modules) {
    const existing = existingModProgMap.get(mod.id);
    const assessmentPassed = passedModuleIds.has(mod.id) || Boolean(existing?.assessment_passed);
    const materialViewed = Boolean(existing?.material_viewed);
    const pdfDownloaded = Boolean(existing?.pdf_downloaded);

    let status = 'locked';
    if (prevModulePassed) {
      status = assessmentPassed ? 'completed' : 'unlocked';
    }

    const rowPayload = {
      user_id: userId,
      course_id: courseId,
      module_id: mod.id,
      material_viewed: materialViewed,
      pdf_downloaded: pdfDownloaded,
      assessment_passed: assessmentPassed,
      status,
      unlocked_at: status !== 'locked' ? existing?.unlocked_at || new Date().toISOString() : null,
      completed_at: status === 'completed' ? existing?.completed_at || new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    };
    modUpserts.push(rowPayload);

    computedModules.push({
      ...mod,
      status,
      material_viewed: materialViewed,
      pdf_downloaded: pdfDownloaded,
      assessment_passed: assessmentPassed,
      assessment_unlocked: status !== 'locked' && (materialViewed || pdfDownloaded),
    });

    prevModulePassed = assessmentPassed;
  }

  // Compute weekly_progress per week
  const weekUpserts = [];
  const computedWeeks = [];

  for (const week of weeks) {
    const weekMods = computedModules.filter((m) => m.week_id === week.id);
    const completedModCount = weekMods.filter((m) => m.status === 'completed').length;
    const weeklyAssessPassed = passedWeekIds.has(week.id);
    const weekAssignment = assignments.find((a) => a.week_id === week.id) || null;
    const assignmentSubmitted = weekAssignment ? submissionsMap.has(weekAssignment.id) : true;
    const weekCompleted =
      weekMods.length > 0 &&
      completedModCount === weekMods.length &&
      weeklyAssessPassed &&
      assignmentSubmitted;

    weekUpserts.push({
      user_id: userId,
      course_id: courseId,
      week_id: week.id,
      week_number: week.week_number,
      total_modules: weekMods.length,
      completed_modules: completedModCount,
      weekly_assessment_passed: weeklyAssessPassed,
      assignment_submitted: assignmentSubmitted,
      completed: weekCompleted,
      completed_at: weekCompleted ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    });

    const weekAssessmentDef = weeklyAssessments.find((wa) => wa.week_id === week.id) || null;
    computedWeeks.push({
      ...week,
      total_modules: weekMods.length,
      completed_modules: completedModCount,
      all_modules_completed: weekMods.length > 0 && completedModCount === weekMods.length,
      weekly_assessment: weekAssessmentDef,
      weekly_assessment_unlocked: weekMods.length > 0 && completedModCount === weekMods.length,
      weekly_assessment_passed: weeklyAssessPassed,
      assignment: weekAssignment,
      assignment_submission: weekAssignment ? submissionsMap.get(weekAssignment.id) || null : null,
      assignment_submitted: assignmentSubmitted,
      completed: weekCompleted,
    });
  }

  const writeOps = [];
  if (modUpserts.length > 0) {
    writeOps.push(
      supabase
        .from('module_progress')
        .upsert(modUpserts, { onConflict: 'user_id,module_id' })
        .then(({ error }) => {
          if (error) throw error;
        })
    );
  }
  if (weekUpserts.length > 0) {
    writeOps.push(
      supabase
        .from('weekly_progress')
        .upsert(weekUpserts, { onConflict: 'user_id,week_id' })
        .then(({ error }) => {
          if (error) throw error;
        })
    );
  }

  // Overall metrics & final assessment unlock check
  const totalModules = computedModules.length;
  const completedModules = computedModules.filter((m) => m.status === 'completed').length;
  const totalWeeks = computedWeeks.length;
  const completedWeeks = computedWeeks.filter((w) => w.completed).length;
  const totalAssignments = assignments.length;
  const assignmentsSubmitted = assignments.filter((a) => submissionsMap.has(a.id)).length;

  const totalWeeklyAssessments = weeklyAssessments.length;
  const passedWeeklyAssessments = weeklyAssessments.filter((wa) => passedWeekIds.has(wa.week_id)).length;

  const finalAssessmentUnlocked =
    totalModules > 0 &&
    completedModules === totalModules &&
    passedWeeklyAssessments === totalWeeklyAssessments &&
    assignmentsSubmitted === totalAssignments;

  // Overall progress percentage across modules, weekly assessments, assignments, and final exam
  const totalTrackable =
    totalModules + totalWeeklyAssessments + totalAssignments + (finalAssessment ? 1 : 0);
  const completedTrackable =
    completedModules +
    passedWeeklyAssessments +
    assignmentsSubmitted +
    (passedFinal ? 1 : 0);
  const completionPercentage =
    totalTrackable > 0 ? Math.min(100, Math.round((completedTrackable / totalTrackable) * 100)) : 0;

  // Persist into student_course_progress and enrollments.status so Task 4 dashboard stays in sync
  const assessmentScoresSummary = [];
  for (const wa of weeklyAssessments) {
    const best = attempts
      .filter((a) => a.assessment_type === 'weekly' && a.week_id === wa.week_id)
      .sort((a, b) => b.percentage - a.percentage)[0];
    if (best) {
      assessmentScoresSummary.push({
        week_number: wa.week_number,
        title: wa.title,
        score: best.percentage,
        max_score: 100,
        passed: best.passed,
        submitted_at: best.submitted_at,
      });
    }
  }

  writeOps.push(
    supabase
      .from('student_course_progress')
      .upsert(
        {
          user_id: userId,
          course_id: courseId,
          submitted_week_numbers: assignments
            .filter((a) => submissionsMap.has(a.id))
            .map((a) => a.week_number),
          assessment_scores: assessmentScoresSummary,
          total_modules: totalModules,
          completed_modules: completedModules,
          total_weeks: totalWeeks,
          completed_weeks: completedWeeks,
          total_assignments: totalAssignments,
          assignments_submitted: assignmentsSubmitted,
          completion_percentage: completionPercentage,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,course_id' }
      )
      .then(({ error }) => {
        if (error) throw error;
      })
  );

  const enrollmentStatus =
    completionPercentage === 100 && passedFinal
      ? 'completed'
      : completionPercentage > 0
      ? 'in_progress'
      : 'enrolled';

  writeOps.push(
    supabase
      .from('enrollments')
      .update({ status: enrollmentStatus })
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .then(({ error }) => {
        if (error) throw error;
      })
  );

  await Promise.all(writeOps);

  return {
    modules: computedModules,
    weeks: computedWeeks,
    attempts,
    finalAssessment,
    finalAssessmentUnlocked,
    passedFinal,
    certificate,
    summary: {
      total_modules: totalModules,
      completed_modules: completedModules,
      pending_modules: Math.max(0, totalModules - completedModules),
      total_weeks: totalWeeks,
      completed_weeks: completedWeeks,
      remaining_weeks: Math.max(0, totalWeeks - completedWeeks),
      total_assignments: totalAssignments,
      assignments_submitted: assignmentsSubmitted,
      pending_assignments: Math.max(0, totalAssignments - assignmentsSubmitted),
      total_weekly_assessments: totalWeeklyAssessments,
      passed_weekly_assessments: passedWeeklyAssessments,
      final_assessment_unlocked: finalAssessmentUnlocked,
      final_assessment_passed: passedFinal,
      completion_percentage: completionPercentage,
    },
  };
}

module.exports = {
  requireEnrollment,
  syncStudentLmsState,
};
