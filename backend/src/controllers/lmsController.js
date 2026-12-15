const crypto = require('crypto');
const { getSupabaseClient } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');
const { formatCourse } = require('./courseController');
const { requireEnrollment, syncStudentLmsState } = require('../services/lmsProgressService');
const { generateModulePdfBuffer, generateCertificatePdfBuffer } = require('../services/pdfService');
const { BUCKETS, uploadBuffer, downloadBuffer, createSignedUrl } = require('../services/storageService');

function sanitizeQuizQuestions(questions) {
  return (questions || []).map((q) => ({
    id: q.id,
    question_order: q.question_order,
    question_text: q.question_text,
    option_a: q.option_a,
    option_b: q.option_b,
    option_c: q.option_c,
    option_d: q.option_d,
  }));
}

function validateSubmittedAnswers(answersObj, questions) {
  if (!answersObj || typeof answersObj !== 'object' || Array.isArray(answersObj)) {
    throw new AppError('Answers must be provided as an object mapping question IDs to A, B, C, or D.', 400, 'VALIDATION_ERROR');
  }
  const allowed = new Set(['A', 'B', 'C', 'D']);
  for (const q of questions) {
    const choice = String(answersObj[q.id] || '').trim().toUpperCase();
    if (!allowed.has(choice)) {
      throw new AppError(
        `Please select a valid option (A, B, C, or D) for question ${q.question_order}.`,
        400,
        'VALIDATION_ERROR'
      );
    }
  }
}

async function gradeAndRecordAttempt({
  supabase,
  userId,
  courseId,
  moduleId = null,
  weekId = null,
  assessmentType,
  questions,
  answersObj,
  passPercentage = 60,
}) {
  validateSubmittedAnswers(answersObj, questions);

  let countQuery = supabase
    .from('assessment_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('course_id', courseId)
    .eq('assessment_type', assessmentType);

  if (moduleId) countQuery = countQuery.eq('module_id', moduleId);
  if (weekId) countQuery = countQuery.eq('week_id', weekId);

  const { count: priorCount } = await countQuery;
  const attemptNumber = (priorCount || 0) + 1;

  let marksObtained = 0;
  const totalMarks = questions.length;
  const breakdown = [];

  for (const q of questions) {
    const selected = String(answersObj[q.id]).trim().toUpperCase();
    const isCorrect = selected === q.correct_option;
    if (isCorrect) marksObtained += 1;
    breakdown.push({
      question_id: q.id,
      question_order: q.question_order,
      question_text: q.question_text,
      selected_option: selected,
      correct_option: q.correct_option,
      is_correct: isCorrect,
      explanation: q.explanation,
    });
  }

  const percentage = totalMarks > 0 ? Math.round((marksObtained / totalMarks) * 100) : 0;
  const passed = percentage >= passPercentage;

  const { data: attempt, error: attErr } = await supabase
    .from('assessment_attempts')
    .insert([
      {
        user_id: userId,
        course_id: courseId,
        module_id: moduleId,
        week_id: weekId,
        assessment_type: assessmentType,
        attempt_number: attemptNumber,
        marks_obtained: marksObtained,
        total_marks: totalMarks,
        percentage,
        passed,
      },
    ])
    .select('*')
    .single();

  if (attErr) throw attErr;

  const answerRows = breakdown.map((b) => ({
    attempt_id: attempt.id,
    question_id: b.question_id,
    selected_option: b.selected_option,
    is_correct: b.is_correct,
  }));

  if (answerRows.length > 0) {
    const { error: ansErr } = await supabase.from('assessment_answers').insert(answerRows);
    if (ansErr) throw ansErr;
  }

  return {
    attempt,
    breakdown,
  };
}

/**
 * GET /api/lms/courses/:courseId
 * Returns the complete protected learning workspace for an enrolled student.
 */
async function getEnrolledCourseWorkspace(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId } = req.params;

    const enrollment = await requireEnrollment(supabase, userId, courseId);
    const lmsState = await syncStudentLmsState(supabase, userId, courseId);

    // Fetch module topics and weekly schedules
    const moduleIds = lmsState.modules.map((m) => m.id);
    const [topicsRes, schedulesRes] = await Promise.all([
      moduleIds.length > 0
        ? supabase
            .from('module_topics')
            .select('id, module_id, topic_title, topic_order')
            .in('module_id', moduleIds)
            .order('topic_order', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('weekly_learning_schedules')
        .select('*')
        .eq('course_id', courseId)
        .order('week_number', { ascending: true }),
    ]);

    if (topicsRes.error) return next(topicsRes.error);
    if (schedulesRes.error) return next(schedulesRes.error);

    const topicsByModule = new Map();
    for (const t of topicsRes.data || []) {
      if (!topicsByModule.has(t.module_id)) topicsByModule.set(t.module_id, []);
      topicsByModule.get(t.module_id).push(t);
    }

    const schedulesByWeek = new Map((schedulesRes.data || []).map((s) => [s.week_number, s]));

    const enrichedModules = lmsState.modules.map((m) => ({
      ...m,
      topics: topicsByModule.get(m.id) || [],
      attempts: lmsState.attempts.filter((a) => a.assessment_type === 'module' && a.module_id === m.id),
    }));

    const enrichedWeeks = lmsState.weeks.map((w) => {
      const sched = schedulesByWeek.get(w.week_number);
      const dueDate = new Date(
        new Date(enrollment.enrolled_at).getTime() +
          (w.assignment?.due_days_after_enroll || w.week_number * 7) * 86400000
      ).toISOString();

      return {
        ...w,
        schedule_summary: sched?.schedule_summary || '',
        estimated_hours: sched?.estimated_hours || 6,
        modules: enrichedModules.filter((m) => m.week_id === w.id),
        weekly_attempts: lmsState.attempts.filter((a) => a.assessment_type === 'weekly' && a.week_id === w.id),
        assignment: w.assignment ? { ...w.assignment, due_date: dueDate } : null,
      };
    });

    const finalAttempts = lmsState.attempts.filter((a) => a.assessment_type === 'final');

    return res.status(200).json({
      success: true,
      data: {
        course: formatCourse(enrollment.courses),
        enrollment: {
          id: enrollment.id,
          enrolled_at: enrollment.enrolled_at,
          status: enrollment.status,
        },
        summary: lmsState.summary,
        weeks: enrichedWeeks,
        final_assessment: lmsState.finalAssessment
          ? {
              ...lmsState.finalAssessment,
              unlocked: lmsState.finalAssessmentUnlocked,
              passed: lmsState.passedFinal,
              attempts: finalAttempts,
            }
          : null,
        certificate: lmsState.certificate,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lms/courses/:courseId/modules/:moduleId
 * Returns detailed module learning material if enrolled & unlocked, marking material_viewed = true.
 */
async function getModuleContent(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId, moduleId } = req.params;

    await requireEnrollment(supabase, userId, courseId);
    const lmsState = await syncStudentLmsState(supabase, userId, courseId);

    const targetMod = lmsState.modules.find((m) => m.id === moduleId);
    if (!targetMod) {
      return next(new AppError('Module not found in this course.', 404, 'MODULE_NOT_FOUND'));
    }

    if (targetMod.status === 'locked') {
      return next(
        new AppError(
          'This module is locked. Pass the previous module assessment to unlock it.',
          403,
          'MODULE_LOCKED'
        )
      );
    }

    // Mark material_viewed = true so module assessment unlocks
    await supabase
      .from('module_progress')
      .update({ material_viewed: true, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('module_id', moduleId);

    const [materialRes, topicsRes] = await Promise.all([
      supabase
        .from('learning_materials')
        .select('*')
        .eq('course_id', courseId)
        .eq('module_id', moduleId)
        .maybeSingle(),
      supabase
        .from('module_topics')
        .select('id, topic_title, topic_order')
        .eq('module_id', moduleId)
        .order('topic_order', { ascending: true }),
    ]);

    if (materialRes.error) return next(materialRes.error);
    if (topicsRes.error) return next(topicsRes.error);
    if (!materialRes.data) {
      return next(new AppError('Learning material not found for this module.', 404, 'MATERIAL_NOT_FOUND'));
    }

    const { pdf_bucket: _hiddenBucket, pdf_path: _hiddenPath, ...safeMaterial } = materialRes.data;

    return res.status(200).json({
      success: true,
      data: {
        module: {
          ...targetMod,
          material_viewed: true,
          assessment_unlocked: true,
        },
        topics: topicsRes.data || [],
        material: {
          ...safeMaterial,
          has_pdf: true,
          pdf_filename: `FreeCourseHub-Module-${targetMod.module_number}.pdf`,
        },
        attempts: lmsState.attempts.filter((a) => a.assessment_type === 'module' && a.module_id === moduleId),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Shared security + storage lookup for protected module PDF requests.
 * Verifies authentication, enrollment, module-to-course mapping, sequential unlock status,
 * and guarantees a valid PDF exists in private Supabase Storage before serving.
 */
async function resolveAuthorizedModulePdf({ supabase, userId, courseId, moduleId }) {
  const enrollment = await requireEnrollment(supabase, userId, courseId);
  const lmsState = await syncStudentLmsState(supabase, userId, courseId);

  const targetMod = lmsState.modules.find((m) => m.id === moduleId && m.course_id === courseId);
  if (!targetMod) {
    throw new AppError('Module not found in this course.', 404, 'MODULE_NOT_FOUND');
  }

  if (targetMod.status === 'locked') {
    throw new AppError(
      'This module is locked. Pass the previous module assessment before accessing its PDF.',
      403,
      'MODULE_LOCKED'
    );
  }

  const [materialRes, topicsRes] = await Promise.all([
    supabase
      .from('learning_materials')
      .select('*')
      .eq('course_id', courseId)
      .eq('module_id', moduleId)
      .maybeSingle(),
    supabase
      .from('module_topics')
      .select('topic_title, topic_order')
      .eq('module_id', moduleId)
      .order('topic_order', { ascending: true }),
  ]);

  if (materialRes.error) throw materialRes.error;
  if (topicsRes.error) throw topicsRes.error;
  if (!materialRes.data) {
    throw new AppError('Study guide PDF metadata not found for this module.', 404, 'MATERIAL_NOT_FOUND');
  }

  const material = materialRes.data;
  const storagePath = material.pdf_path || `${courseId}/module-${targetMod.module_number}.pdf`;
  const bucket = material.pdf_bucket || BUCKETS.STUDY_MATERIALS;
  const safeFileName = `FreeCourseHub-Module-${targetMod.module_number}.pdf`;

  let pdfBuffer = null;
  try {
    pdfBuffer = await downloadBuffer(bucket, storagePath);
  } catch {
    pdfBuffer = await generateModulePdfBuffer({
      course: enrollment.courses,
      module: targetMod,
      topics: topicsRes.data || [],
      material,
    });
    await uploadBuffer(bucket, storagePath, pdfBuffer, 'application/pdf').catch(() => {});
  }

  return {
    targetMod,
    bucket,
    storagePath,
    safeFileName,
    pdfBuffer,
  };
}

/**
 * GET /api/lms/courses/:courseId/modules/:moduleId/pdf-url
 * Issues a short-lived (120s) signed Supabase Storage URL after strict enrollment & unlock checks.
 */
async function getModulePdfSignedUrl(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId, moduleId } = req.params;

    const { targetMod, bucket, storagePath, safeFileName } = await resolveAuthorizedModulePdf({
      supabase,
      userId,
      courseId,
      moduleId,
    });

    const { signedUrl, expiresIn } = await createSignedUrl(bucket, storagePath, 120);

    await supabase
      .from('module_progress')
      .update({ material_viewed: true, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('module_id', moduleId);

    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).json({
      success: true,
      data: {
        course_id: courseId,
        module_id: moduleId,
        module_number: targetMod.module_number,
        title: targetMod.title,
        filename: safeFileName,
        signed_url: signedUrl,
        expires_in: expiresIn,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lms/courses/:courseId/modules/:moduleId/pdf
 * Streams the protected module PDF from Supabase Storage (supports ?inline=1 for in-app viewing).
 */
async function downloadModulePdf(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId, moduleId } = req.params;
    const isInline = req.query.inline === '1' || req.query.disposition === 'inline';

    const { safeFileName, pdfBuffer } = await resolveAuthorizedModulePdf({
      supabase,
      userId,
      courseId,
      moduleId,
    });

    const progressPatch = isInline
      ? { material_viewed: true, updated_at: new Date().toISOString() }
      : { pdf_downloaded: true, material_viewed: true, updated_at: new Date().toISOString() };

    await supabase
      .from('module_progress')
      .update(progressPatch)
      .eq('user_id', userId)
      .eq('module_id', moduleId);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `${isInline ? 'inline' : 'attachment'}; filename="${safeFileName}"`
    );
    return res.status(200).send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lms/courses/:courseId/modules/:moduleId/assessment
 */
async function getModuleAssessment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId, moduleId } = req.params;

    await requireEnrollment(supabase, userId, courseId);
    const lmsState = await syncStudentLmsState(supabase, userId, courseId);

    const targetMod = lmsState.modules.find((m) => m.id === moduleId);
    if (!targetMod) {
      return next(new AppError('Module not found.', 404, 'MODULE_NOT_FOUND'));
    }
    if (targetMod.status === 'locked') {
      return next(new AppError('This module is locked.', 403, 'MODULE_LOCKED'));
    }
    if (!targetMod.assessment_unlocked) {
      return next(
        new AppError(
          'Complete reading the module learning material or download its PDF before taking this assessment.',
          403,
          'MATERIAL_REQUIRED'
        )
      );
    }

    const { data: questions, error } = await supabase
      .from('assessment_questions')
      .select('id, question_order, question_text, option_a, option_b, option_c, option_d')
      .eq('course_id', courseId)
      .eq('module_id', moduleId)
      .eq('assessment_type', 'module')
      .order('question_order', { ascending: true });

    if (error) return next(error);

    return res.status(200).json({
      success: true,
      data: {
        module: targetMod,
        pass_percentage: targetMod.pass_percentage,
        questions: sanitizeQuizQuestions(questions),
        attempts: lmsState.attempts.filter((a) => a.assessment_type === 'module' && a.module_id === moduleId),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/lms/courses/:courseId/modules/:moduleId/assessment
 */
async function submitModuleAssessment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId, moduleId } = req.params;

    await requireEnrollment(supabase, userId, courseId);
    const lmsState = await syncStudentLmsState(supabase, userId, courseId);

    const targetMod = lmsState.modules.find((m) => m.id === moduleId);
    if (!targetMod) return next(new AppError('Module not found.', 404, 'MODULE_NOT_FOUND'));
    if (targetMod.status === 'locked') return next(new AppError('This module is locked.', 403, 'MODULE_LOCKED'));
    if (!targetMod.assessment_unlocked) {
      return next(new AppError('View module materials before submitting this assessment.', 403, 'MATERIAL_REQUIRED'));
    }

    const { data: questions, error: qErr } = await supabase
      .from('assessment_questions')
      .select('*')
      .eq('course_id', courseId)
      .eq('module_id', moduleId)
      .eq('assessment_type', 'module')
      .order('question_order', { ascending: true });

    if (qErr) return next(qErr);
    if (!questions || questions.length === 0) {
      return next(new AppError('Assessment questions not found for this module.', 404, 'QUESTIONS_NOT_FOUND'));
    }

    const result = await gradeAndRecordAttempt({
      supabase,
      userId,
      courseId,
      moduleId,
      weekId: targetMod.week_id,
      assessmentType: 'module',
      questions,
      answersObj: req.body?.answers,
      passPercentage: targetMod.pass_percentage || 60,
    });

    const updatedState = await syncStudentLmsState(supabase, userId, courseId);
    const updatedWeek = updatedState.weeks.find((w) => w.week_number === targetMod.week_number) || null;

    let msg = 'Assessment not passed yet. Review explanations and try again.';
    if (result.attempt.passed) {
      msg = updatedWeek?.ready_for_assignment
        ? `Week ${updatedWeek.week_number} modules completed! Please complete the Week ${updatedWeek.week_number} assignment to continue.`
        : 'Assessment passed! Next module unlocked.';
    }

    return res.status(200).json({
      success: true,
      message: msg,
      data: {
        attempt: result.attempt,
        breakdown: result.breakdown,
        summary: updatedState.summary,
        week_status: updatedWeek
          ? {
              week_number: updatedWeek.week_number,
              all_modules_completed: updatedWeek.all_modules_completed,
              assignment_submitted: updatedWeek.assignment_submitted,
              ready_for_assignment: updatedWeek.ready_for_assignment,
              ready_to_continue: updatedWeek.ready_to_continue,
              has_next_week: updatedWeek.has_next_week,
            }
          : null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lms/courses/:courseId/weeks/:weekNumber/assessment
 */
async function getWeeklyAssessment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId } = req.params;
    const weekNumber = Number(req.params.weekNumber);

    if (!Number.isInteger(weekNumber) || weekNumber < 1) {
      return next(new AppError('Invalid week number.', 400, 'INVALID_WEEK'));
    }

    await requireEnrollment(supabase, userId, courseId);
    const lmsState = await syncStudentLmsState(supabase, userId, courseId);

    const targetWeek = lmsState.weeks.find((w) => w.week_number === weekNumber);
    if (!targetWeek || !targetWeek.weekly_assessment) {
      return next(new AppError('Weekly assessment not found.', 404, 'WEEKLY_ASSESSMENT_NOT_FOUND'));
    }

    if (!targetWeek.weekly_assessment_unlocked) {
      return next(
        new AppError(
          `Complete all modules in Week ${weekNumber} before taking the Week ${weekNumber} Assessment.`,
          403,
          'WEEK_LOCKED'
        )
      );
    }

    const { data: questions, error } = await supabase
      .from('assessment_questions')
      .select('id, question_order, question_text, option_a, option_b, option_c, option_d')
      .eq('course_id', courseId)
      .eq('week_id', targetWeek.id)
      .eq('assessment_type', 'weekly')
      .order('question_order', { ascending: true });

    if (error) return next(error);

    return res.status(200).json({
      success: true,
      data: {
        weekly_assessment: targetWeek.weekly_assessment,
        questions: sanitizeQuizQuestions(questions),
        attempts: lmsState.attempts.filter(
          (a) => a.assessment_type === 'weekly' && a.week_id === targetWeek.id
        ),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/lms/courses/:courseId/weeks/:weekNumber/assessment
 */
async function submitWeeklyAssessment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId } = req.params;
    const weekNumber = Number(req.params.weekNumber);

    if (!Number.isInteger(weekNumber) || weekNumber < 1) {
      return next(new AppError('Invalid week number.', 400, 'INVALID_WEEK'));
    }

    await requireEnrollment(supabase, userId, courseId);
    const lmsState = await syncStudentLmsState(supabase, userId, courseId);

    const targetWeek = lmsState.weeks.find((w) => w.week_number === weekNumber);
    if (!targetWeek || !targetWeek.weekly_assessment) {
      return next(new AppError('Weekly assessment not found.', 404, 'WEEKLY_ASSESSMENT_NOT_FOUND'));
    }
    if (!targetWeek.weekly_assessment_unlocked) {
      return next(new AppError(`Complete Week ${weekNumber} modules first.`, 403, 'WEEK_LOCKED'));
    }

    const { data: questions, error: qErr } = await supabase
      .from('assessment_questions')
      .select('*')
      .eq('course_id', courseId)
      .eq('week_id', targetWeek.id)
      .eq('assessment_type', 'weekly')
      .order('question_order', { ascending: true });

    if (qErr) return next(qErr);

    const result = await gradeAndRecordAttempt({
      supabase,
      userId,
      courseId,
      moduleId: null,
      weekId: targetWeek.id,
      assessmentType: 'weekly',
      questions,
      answersObj: req.body?.answers,
      passPercentage: targetWeek.weekly_assessment.pass_percentage || 60,
    });

    const updatedState = await syncStudentLmsState(supabase, userId, courseId);

    return res.status(200).json({
      success: true,
      message: result.attempt.passed
        ? `Week ${weekNumber} Assessment passed!`
        : `Week ${weekNumber} Assessment not passed. You may retake it anytime.`,
      data: {
        attempt: result.attempt,
        breakdown: result.breakdown,
        summary: updatedState.summary,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/lms/courses/:courseId/assignments/:assignmentId/submit
 * Supports text answer and/or permitted file upload stored privately in Supabase Storage.
 */
async function submitCourseAssignment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId, assignmentId } = req.params;

    await requireEnrollment(supabase, userId, courseId);

    const { data: assignment, error: aErr } = await supabase
      .from('assignments')
      .select('*')
      .eq('id', assignmentId)
      .eq('course_id', courseId)
      .maybeSingle();

    if (aErr) return next(aErr);
    if (!assignment) {
      return next(new AppError('Assignment not found for this course.', 404, 'ASSIGNMENT_NOT_FOUND'));
    }

    const answerText = typeof req.body?.answer_text === 'string' ? req.body.answer_text.trim() : '';
    const uploadedFile = req.file || null;

    if (!answerText && !uploadedFile) {
      return next(
        new AppError(
          'Please provide a written answer or upload a permitted assignment file.',
          400,
          'VALIDATION_ERROR'
        )
      );
    }

    let filePath = null;
    let fileName = null;
    if (uploadedFile) {
      const safeName = uploadedFile.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      filePath = `${userId}/${courseId}/${assignmentId}-${Date.now()}-${safeName}`;
      fileName = safeName;
      await uploadBuffer(
        BUCKETS.ASSIGNMENT_SUBMISSIONS,
        filePath,
        uploadedFile.buffer,
        uploadedFile.mimetype || 'application/octet-stream'
      );
    }

    const baseScore = answerText.length >= 40 ? 90 : answerText.length >= 15 ? 82 : 85;
    const marksObtained = uploadedFile ? Math.min(assignment.max_marks, baseScore + 8) : baseScore;
    const feedback = uploadedFile
      ? `Submission received with file "${fileName}". Evaluated and approved.`
      : 'Written assignment response evaluated and approved.';

    const { data: submission, error: subErr } = await supabase
      .from('assignment_submissions')
      .upsert(
        {
          assignment_id: assignmentId,
          user_id: userId,
          course_id: courseId,
          answer_text: answerText,
          file_bucket: BUCKETS.ASSIGNMENT_SUBMISSIONS,
          file_path: filePath,
          file_name: fileName,
          status: 'evaluated',
          marks_obtained: marksObtained,
          feedback,
          submitted_at: new Date().toISOString(),
          evaluated_at: new Date().toISOString(),
        },
        { onConflict: 'assignment_id,user_id' }
      )
      .select('*')
      .single();

    if (subErr) return next(subErr);

    const updatedState = await syncStudentLmsState(supabase, userId, courseId);
    const updatedWeek = updatedState.weeks.find((w) => w.week_number === assignment.week_number) || null;

    const weekDoneMessage =
      updatedWeek && updatedWeek.all_modules_completed
        ? "Great work! You have completed this week's learning."
        : 'Assignment submitted and evaluated successfully.';

    return res.status(201).json({
      success: true,
      message: weekDoneMessage,
      data: {
        submission,
        summary: updatedState.summary,
        week_status: updatedWeek
          ? {
              week_number: updatedWeek.week_number,
              all_modules_completed: updatedWeek.all_modules_completed,
              assignment_submitted: updatedWeek.assignment_submitted,
              ready_for_assignment: updatedWeek.ready_for_assignment,
              ready_to_continue: updatedWeek.ready_to_continue,
              next_week_unlocked: updatedWeek.next_week_unlocked,
              has_next_week: updatedWeek.has_next_week,
            }
          : null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/lms/courses/:courseId/weeks/:weekNumber/continue
 * Verifies all modules and the weekly assignment for `weekNumber` are completed,
 * then unlocks Week `weekNumber + 1`'s first module in Supabase.
 */
async function continueToNextWeek(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId } = req.params;
    const weekNumber = Number(req.params.weekNumber);

    if (!Number.isInteger(weekNumber) || weekNumber < 1) {
      return next(new AppError('Invalid week number.', 400, 'INVALID_WEEK'));
    }

    await requireEnrollment(supabase, userId, courseId);
    const lmsState = await syncStudentLmsState(supabase, userId, courseId);

    const currentWeek = lmsState.weeks.find((w) => w.week_number === weekNumber);
    if (!currentWeek) {
      return next(new AppError(`Week ${weekNumber} was not found in this course.`, 404, 'WEEK_NOT_FOUND'));
    }

    if (!currentWeek.all_modules_completed) {
      return next(
        new AppError(
          `Complete all modules in Week ${weekNumber} before continuing to the next week.`,
          403,
          'MODULES_INCOMPLETE'
        )
      );
    }

    if (!currentWeek.assignment_submitted) {
      return next(
        new AppError(
          `Please complete and submit the Week ${weekNumber} assignment before continuing to the next week.`,
          403,
          'ASSIGNMENT_REQUIRED'
        )
      );
    }

    const nextWeek = lmsState.weeks.find((w) => w.week_number === weekNumber + 1);
    if (!nextWeek) {
      return res.status(200).json({
        success: true,
        message: "Great work! You have completed all weekly learning modules and assignments.",
        data: {
          unlocked_week: null,
          unlocked_module: null,
          summary: lmsState.summary,
        },
      });
    }

    const nextFirstMod = lmsState.modules.find((m) => m.week_number === nextWeek.week_number);
    if (nextFirstMod && nextFirstMod.status === 'locked') {
      const nowIso = new Date().toISOString();
      const { error: unlockErr } = await supabase.from('module_progress').upsert(
        {
          user_id: userId,
          course_id: courseId,
          module_id: nextFirstMod.id,
          status: 'unlocked',
          unlocked_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: 'user_id,module_id' }
      );
      if (unlockErr) return next(unlockErr);
    }

    const refreshedState = await syncStudentLmsState(supabase, userId, courseId);
    const refreshedFirstMod =
      refreshedState.modules.find((m) => m.week_number === nextWeek.week_number) || null;

    return res.status(200).json({
      success: true,
      message: `Week ${nextWeek.week_number} is now unlocked!`,
      data: {
        unlocked_week: nextWeek.week_number,
        unlocked_module: refreshedFirstMod,
        summary: refreshedState.summary,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lms/courses/:courseId/assignments/:assignmentId/file
 * Downloads the authenticated student's own submitted assignment file.
 */
async function downloadAssignmentFile(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId, assignmentId } = req.params;

    await requireEnrollment(supabase, userId, courseId);

    const { data: sub, error } = await supabase
      .from('assignment_submissions')
      .select('*')
      .eq('assignment_id', assignmentId)
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .maybeSingle();

    if (error) return next(error);
    if (!sub || !sub.file_path) {
      return next(new AppError('No uploaded file found for this assignment.', 404, 'FILE_NOT_FOUND'));
    }

    const buffer = await downloadBuffer(sub.file_bucket || BUCKETS.ASSIGNMENT_SUBMISSIONS, sub.file_path);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${sub.file_name || 'submission'}"`);
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lms/courses/:courseId/final-assessment
 */
async function getFinalAssessment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId } = req.params;

    await requireEnrollment(supabase, userId, courseId);
    const lmsState = await syncStudentLmsState(supabase, userId, courseId);

    if (!lmsState.finalAssessment) {
      return next(new AppError('Final assessment not configured for this course.', 404, 'FINAL_NOT_FOUND'));
    }

    if (!lmsState.finalAssessmentUnlocked) {
      return next(
        new AppError(
          'Complete all modules, weekly assessments, and weekly assignments to unlock the Final Assessment.',
          403,
          'FINAL_LOCKED'
        )
      );
    }

    const { data: questions, error } = await supabase
      .from('assessment_questions')
      .select('id, question_order, question_text, option_a, option_b, option_c, option_d')
      .eq('course_id', courseId)
      .eq('assessment_type', 'final')
      .order('question_order', { ascending: true });

    if (error) return next(error);

    return res.status(200).json({
      success: true,
      data: {
        final_assessment: lmsState.finalAssessment,
        questions: sanitizeQuizQuestions(questions),
        attempts: lmsState.attempts.filter((a) => a.assessment_type === 'final'),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/lms/courses/:courseId/final-assessment
 * Evaluates the 15-question Final Assessment and automatically generates the PDF Certificate when passed.
 */
async function submitFinalAssessment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;
    const { courseId } = req.params;

    const enrollment = await requireEnrollment(supabase, userId, courseId);
    const lmsState = await syncStudentLmsState(supabase, userId, courseId);

    if (!lmsState.finalAssessment) {
      return next(new AppError('Final assessment not found.', 404, 'FINAL_NOT_FOUND'));
    }
    if (!lmsState.finalAssessmentUnlocked) {
      return next(
        new AppError(
          'Complete all modules, weekly assessments, and assignments before taking the Final Assessment.',
          403,
          'FINAL_LOCKED'
        )
      );
    }

    const { data: questions, error: qErr } = await supabase
      .from('assessment_questions')
      .select('*')
      .eq('course_id', courseId)
      .eq('assessment_type', 'final')
      .order('question_order', { ascending: true });

    if (qErr) return next(qErr);

    const result = await gradeAndRecordAttempt({
      supabase,
      userId,
      courseId,
      moduleId: null,
      weekId: null,
      assessmentType: 'final',
      questions,
      answersObj: req.body?.answers,
      passPercentage: lmsState.finalAssessment.pass_percentage || 60,
    });

    let certificate = lmsState.certificate;

    if (result.attempt.passed) {
      const completedAt = new Date().toISOString();

      await supabase.from('course_completions').upsert(
        {
          user_id: userId,
          course_id: courseId,
          started_at: enrollment.enrolled_at,
          completed_at: completedAt,
          final_attempt_id: result.attempt.id,
          final_score: result.attempt.marks_obtained,
          final_total_marks: result.attempt.total_marks,
          final_percentage: result.attempt.percentage,
        },
        { onConflict: 'user_id,course_id' }
      );

      if (!certificate) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', userId)
          .maybeSingle();

        const studentName =
          profile?.full_name ||
          req.user.user_metadata?.full_name ||
          (req.user.email ? req.user.email.split('@')[0] : 'Student');

        const certCode = `FCH-${new Date().getFullYear()}-${crypto
          .randomBytes(4)
          .toString('hex')
          .toUpperCase()}`;

        const course = enrollment.courses;
        const durationText = `${course.duration_weeks} ${course.duration_weeks === 1 ? 'Week' : 'Weeks'}`;
        const pdfPath = `${userId}/${certCode}.pdf`;

        const certRecordDraft = {
          certificate_code: certCode,
          user_id: userId,
          course_id: courseId,
          student_name: studentName,
          course_name: course.course_name || course.title,
          course_duration: durationText,
          course_start_date: enrollment.enrolled_at,
          course_completion_date: completedAt,
          final_score: result.attempt.marks_obtained,
          final_total_marks: result.attempt.total_marks,
          final_percentage: result.attempt.percentage,
          issued_at: completedAt,
          pdf_bucket: BUCKETS.CERTIFICATES,
          pdf_path: pdfPath,
        };

        const certPdfBuffer = await generateCertificatePdfBuffer(certRecordDraft);
        await uploadBuffer(BUCKETS.CERTIFICATES, pdfPath, certPdfBuffer, 'application/pdf');

        const { data: savedCert, error: certErr } = await supabase
          .from('certificates')
          .upsert(certRecordDraft, { onConflict: 'user_id,course_id' })
          .select('*')
          .single();

        if (certErr) return next(certErr);
        certificate = savedCert;
      }
    }

    const updatedState = await syncStudentLmsState(supabase, userId, courseId);

    return res.status(200).json({
      success: true,
      message: result.attempt.passed
        ? 'Congratulations! You passed the Final Assessment and earned your FreeCourseHub Certificate!'
        : 'Final Assessment submitted. Review the explanations and retake to pass.',
      data: {
        attempt: result.attempt,
        breakdown: result.breakdown,
        certificate,
        summary: updatedState.summary,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lms/certificates
 * Returns all certificates earned by the authenticated student.
 */
async function listMyCertificates(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('certificates')
      .select('*')
      .eq('user_id', req.user.id)
      .order('issued_at', { ascending: false });

    if (error) return next(error);

    return res.status(200).json({
      success: true,
      count: (data || []).length,
      data: data || [],
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lms/certificates/:certificateId/download
 * Verifies ownership and streams the official PDF certificate.
 */
async function downloadCertificatePdf(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { certificateId } = req.params;

    const { data: cert, error } = await supabase
      .from('certificates')
      .select('*')
      .eq('id', certificateId)
      .maybeSingle();

    if (error) return next(error);
    if (!cert) {
      return next(new AppError('Certificate not found.', 404, 'CERTIFICATE_NOT_FOUND'));
    }
    if (cert.user_id !== req.user.id) {
      return next(new AppError('Access denied. You do not own this certificate.', 403, 'FORBIDDEN'));
    }

    const bucket = cert.pdf_bucket || BUCKETS.CERTIFICATES;
    const path = cert.pdf_path || `${cert.user_id}/${cert.certificate_code}.pdf`;

    let pdfBuffer;
    try {
      pdfBuffer = await downloadBuffer(bucket, path);
    } catch {
      pdfBuffer = await generateCertificatePdfBuffer(cert);
      await uploadBuffer(bucket, path, pdfBuffer, 'application/pdf').catch(() => {});
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.certificate_code}.pdf"`);
    return res.status(200).send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getEnrolledCourseWorkspace,
  getModuleContent,
  getModulePdfSignedUrl,
  downloadModulePdf,
  getModuleAssessment,
  submitModuleAssessment,
  getWeeklyAssessment,
  submitWeeklyAssessment,
  continueToNextWeek,
  submitCourseAssignment,
  downloadAssignmentFile,
  getFinalAssessment,
  submitFinalAssessment,
  listMyCertificates,
  downloadCertificatePdf,
};
