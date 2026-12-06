const { getSupabaseClient } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');
const { formatCourse } = require('./courseController');

const COURSES_TABLE = 'courses';
const ENROLLMENTS_TABLE = 'enrollments';

/**
 * GET /api/enrollments?visitor_id=<id>
 * Retrieve all enrolled courses for a visitor from Supabase.
 */
async function getEnrollmentsByVisitor(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const visitorId = req.visitorId;

    const { data, error } = await supabase
      .from(ENROLLMENTS_TABLE)
      .select('id, visitor_id, course_id, enrolled_at, status, courses(*)')
      .eq('visitor_id', visitorId)
      .order('enrolled_at', { ascending: false });

    if (error) {
      return next(error);
    }

    const formatted = data.map((row) => ({
      id: row.id,
      visitor_id: row.visitor_id,
      course_id: row.course_id,
      enrolled_at: row.enrolled_at,
      status: row.status,
      course: formatCourse(row.courses),
    }));

    return res.status(200).json({
      success: true,
      visitor_id: visitorId,
      count: formatted.length,
      data: formatted,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/enrollments
 * Enroll a visitor in a course and prevent duplicate enrollment.
 */
async function createEnrollment(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { visitor_id, course_id } = req.validatedEnrollment;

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
      .eq('visitor_id', visitor_id)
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
      .insert([{ visitor_id, course_id, status: 'enrolled' }])
      .select('id, visitor_id, course_id, enrolled_at, status')
      .single();

    if (insertError) {
      if (insertError.code === '23505') {
        return next(new AppError('You are already enrolled in this course.', 409, 'ALREADY_ENROLLED'));
      }
      return next(insertError);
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
  getEnrollmentsByVisitor,
  createEnrollment,
};
