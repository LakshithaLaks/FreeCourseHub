const { getSupabaseClient } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');
const { formatCourse } = require('./courseController');
const { syncStudentLmsState } = require('../services/lmsProgressService');

const COURSES_TABLE = 'courses';
const ENROLLMENTS_TABLE = 'enrollments';

/**
 * GET /api/enrollments
 * Returns enrollments owned by the authenticated student.
 */
async function getEnrollments(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from(ENROLLMENTS_TABLE)
      .select('id, user_id, course_id, enrolled_at, status, courses(*)')
      .eq('user_id', req.user.id)
      .order('enrolled_at', { ascending: false });

    if (error) {
      return next(error);
    }

    const formatted = (data || [])
      .filter((row) => row.courses)
      .map((row) => ({
        id: row.id,
        user_id: row.user_id,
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
 * Enrolls the authenticated student in a course, prevents duplicate enrollment,
 * and initializes sequential module/week progress in Supabase.
 */
async function createEnrollment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { course_id } = req.validatedEnrollment;
    const userId = req.user.id;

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

    const { data: existing, error: checkError } = await supabase
      .from(ENROLLMENTS_TABLE)
      .select('id')
      .eq('user_id', userId)
      .eq('course_id', course_id)
      .maybeSingle();

    if (checkError) {
      return next(checkError);
    }

    if (existing) {
      return next(new AppError('You are already enrolled in this course.', 409, 'ALREADY_ENROLLED'));
    }

    const { data: inserted, error: insertError } = await supabase
      .from(ENROLLMENTS_TABLE)
      .insert([{ user_id: userId, course_id, status: 'enrolled' }])
      .select('id, user_id, course_id, enrolled_at, status')
      .single();

    if (insertError) {
      if (insertError.code === '23505') {
        return next(new AppError('You are already enrolled in this course.', 409, 'ALREADY_ENROLLED'));
      }
      return next(insertError);
    }

    try {
      await syncStudentLmsState(supabase, userId, course_id);
    } catch (syncErr) {
      if (syncErr?.code !== 'PGRST205') {
        throw syncErr;
      }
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
