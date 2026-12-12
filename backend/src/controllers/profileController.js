const { getSupabaseClient } = require('../config/supabase');
const { ensureProfileRow } = require('./authController');
const { formatCourse } = require('./courseController');

const PROFILES_TABLE = 'profiles';
const ENROLLMENTS_TABLE = 'enrollments';
const PROGRESS_TABLE = 'student_course_progress';

/**
 * GET /api/profile
 * Returns authenticated student's profile, registration date, learning status,
 * and enrolled courses with completion percentage.
 */
async function getProfile(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;

    const profile = await ensureProfileRow(supabase, req.user);

    const [enrollmentsRes, progressRes] = await Promise.all([
      supabase
        .from(ENROLLMENTS_TABLE)
        .select('id, course_id, enrolled_at, status, courses(*)')
        .eq('user_id', userId)
        .order('enrolled_at', { ascending: false }),
      supabase
        .from(PROGRESS_TABLE)
        .select('course_id, completion_percentage')
        .eq('user_id', userId),
    ]);

    if (enrollmentsRes.error) return next(enrollmentsRes.error);
    if (progressRes.error) return next(progressRes.error);

    const progressMap = new Map();
    for (const row of progressRes.data || []) {
      progressMap.set(row.course_id, row.completion_percentage || 0);
    }

    const enrolledCourses = (enrollmentsRes.data || [])
      .filter((row) => row.courses)
      .map((row) => {
        const pct = progressMap.get(row.course_id) ?? (row.status === 'completed' ? 100 : 0);
        return {
          enrollment_id: row.id,
          course_id: row.course_id,
          enrolled_at: row.enrolled_at,
          status: pct === 100 ? 'completed' : row.status,
          completion_percentage: pct,
          course: formatCourse(row.courses),
        };
      });

    const completedCount = enrolledCourses.filter((c) => c.completion_percentage === 100).length;

    return res.status(200).json({
      success: true,
      data: {
        profile: {
          id: profile.id,
          full_name: profile.full_name,
          email: profile.email,
          learning_status: profile.learning_status,
          registration_date: profile.created_at,
          updated_at: profile.updated_at,
        },
        summary: {
          enrolled_courses_count: enrolledCourses.length,
          completed_courses_count: completedCount,
          in_progress_courses_count: enrolledCourses.length - completedCount,
        },
        enrolled_courses: enrolledCourses,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/profile
 * Updates permitted profile fields (full_name, learning_status) for the authenticated student.
 */
async function updateProfile(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const userId = req.user.id;

    await ensureProfileRow(supabase, req.user);

    const updateFields = {
      full_name: req.validatedProfile.full_name,
      updated_at: new Date().toISOString(),
    };
    if (req.validatedProfile.learning_status !== undefined) {
      updateFields.learning_status = req.validatedProfile.learning_status;
    }

    const { data: updated, error } = await supabase
      .from(PROFILES_TABLE)
      .update(updateFields)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) {
      return next(error);
    }

    await supabase.auth.admin
      .updateUserById(userId, { user_metadata: { full_name: updated.full_name } })
      .catch(() => {});

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: {
        id: updated.id,
        full_name: updated.full_name,
        email: updated.email,
        learning_status: updated.learning_status,
        registration_date: updated.created_at,
        updated_at: updated.updated_at,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getProfile,
  updateProfile,
};
