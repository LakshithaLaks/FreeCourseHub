const { getSupabaseClient } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');
const { formatCourse } = require('./courseController');
const { syncProgressAndEnrollment } = require('./progressController');

const COURSES_TABLE = 'courses';
const ENROLLMENTS_TABLE = 'enrollments';

/**
 * GET /api/enrollments
 * When authenticated, returns the student's enrollments (`user_id = req.user.id`).
 * When unauthenticated, preserves Task 3 lookup by `?visitor_id=` for anonymous rows.
 */
async function getEnrollments(req, res, next) {
  try {
    const supabase = getSupabaseClient();

    let query = supabase
      .from(ENROLLMENTS_TABLE)
      .select('id, user_id, visitor_id, course_id, enrolled_at, status, courses(*)')
      .order('enrolled_at', { ascending: false });

    if (req.user) {
      query = query.eq('user_id', req.user.id);
    } else {
      query = query.eq('visitor_id', req.visitorId).is('user_id', null);
    }

    const { data, error } = await query;

    if (error) {
      return next(error);
    }

    const formatted = data.map((row) => ({
      id: row.id,
      user_id: row.user_id || null,
      visitor_id: row.visitor_id || null,
      course_id: row.course_id,
      enrolled_at: row.enrolled_at,
      status: row.status,
      course: formatCourse(row.courses),
    }));

    return res.status(200).json({
      success: true,
      count: formatted.length,
      data: formatted,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/enrollments
 * Enrolls the authenticated student (or anonymous visitor) in a course
 * and initializes student_course_progress for authenticated students.
 */
async function createEnrollment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { visitor_id, course_id } = req.validatedEnrollment;
    const userId = req.user ? req.user.id : null;

    const { data: course, error: courseError } = await supabase
      .from(COURSES_TABLE)
      .select('*')
      .eq('id', course_id)
      .maybeSingle();

    if (courseError) {
      return next(courseError);
    }

    if (!course) {
      return next(new AppError(`Course with ID "${course_id}" was not found.`, 404, 'COURSE_NOT_FOUND'));
    }

    let dupQuery = supabase
      .from(ENROLLMENTS_TABLE)
      .select('id')
      .eq('course_id', course_id);

    if (userId) {
      dupQuery = dupQuery.eq('user_id', userId);
    } else {
      dupQuery = dupQuery.eq('visitor_id', visitor_id).is('user_id', null);
    }

    const { data: existing, error: checkError } = await dupQuery.maybeSingle();
    if (checkError) {
      return next(checkError);
    }

    if (existing) {
      return next(new AppError('You are already enrolled in this course.', 409, 'ALREADY_ENROLLED'));
    }

    const insertRow = userId
      ? { user_id: userId, visitor_id: visitor_id || null, course_id, status: 'enrolled' }
      : { visitor_id, course_id, status: 'enrolled' };

    const { data: inserted, error: insertError } = await supabase
      .from(ENROLLMENTS_TABLE)
      .insert([insertRow])
      .select('id, user_id, visitor_id, course_id, enrolled_at, status')
      .single();

    if (insertError) {
      if (insertError.code === '23505') {
        return next(new AppError('You are already enrolled in this course.', 409, 'ALREADY_ENROLLED'));
      }
      return next(insertError);
    }

    if (userId) {
      await syncProgressAndEnrollment(supabase, {
        userId,
        courseId: course_id,
        completedTopicIds: [],
        submittedWeekNumbers: [],
        assessmentScores: [],
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Enrolled in course successfully.',
      data: {
        ...inserted,
        course: formatCourse(course),
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getEnrollments,
  createEnrollment,
};
