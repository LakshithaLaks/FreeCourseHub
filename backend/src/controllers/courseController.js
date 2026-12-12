const { getSupabaseClient } = require('../config/supabase');
const { AppError } = require('../middleware/errorHandler');

const COURSES_TABLE = 'courses';
const WEEKS_TABLE = 'course_weeks';
const TOPICS_TABLE = 'course_topics';

/**
 * Formats a database course row into the platform-owned courses schema.
 * Never exposes provider or external URL fields.
 */
function formatCourse(row) {
  if (!row) return null;
  return {
    id: row.id,
    course_name: row.course_name || row.title,
    domain: row.domain,
    description: row.description || '',
    duration_weeks: row.duration_weeks,
    certificate_available: Boolean(row.certificate_available),
    course_image: row.course_image || null,
    created_at: row.created_at,
  };
}

/**
 * GET /api/courses
 * Supports course_name search (?search=), domain filtering (?domain=), and pagination (?page=&limit=).
 */
async function getAllCourses(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { search, domain } = req.query;
    const { page, limit, from, to } = req.pagination;

    let query = supabase
      .from(COURSES_TABLE)
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (typeof search === 'string' && search.trim().length > 0) {
      query = query.ilike('course_name', `%${search.trim()}%`);
    }

    if (typeof domain === 'string' && domain.trim().length > 0 && domain.trim().toLowerCase() !== 'all') {
      query = query.eq('domain', domain.trim());
    }

    const { data, count, error } = await query;

    if (error) {
      return next(error);
    }

    const total = typeof count === 'number' ? count : data.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return res.status(200).json({
      success: true,
      count: data.length,
      total,
      page,
      limit,
      totalPages,
      data: data.map(formatCourse),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/courses/:id
 * Retrieve one course by UUID.
 */
async function getCourseById(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { id } = req.params;

    const { data, error } = await supabase
      .from(COURSES_TABLE)
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      return next(error);
    }

    if (!data) {
      return next(new AppError(`Course with ID "${id}" was not found.`, 404, 'COURSE_NOT_FOUND'));
    }

    return res.status(200).json({
      success: true,
      data: formatCourse(data),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/courses
 * Create a new course record.
 */
async function createCourse(req, res, next) {
  try {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from(COURSES_TABLE)
      .insert([req.validatedCourse])
      .select('*')
      .single();

    if (error) {
      return next(error);
    }

    return res.status(201).json({
      success: true,
      message: 'Course created successfully.',
      data: formatCourse(data),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/courses/:id
 * Update an existing course record.
 */
async function updateCourse(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { id } = req.params;

    const { data, error } = await supabase
      .from(COURSES_TABLE)
      .update(req.validatedCourse)
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) {
      return next(error);
    }

    if (!data) {
      return next(new AppError(`Course with ID "${id}" was not found.`, 404, 'COURSE_NOT_FOUND'));
    }

    return res.status(200).json({
      success: true,
      message: 'Course updated successfully.',
      data: formatCourse(data),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/courses/:id
 * Delete a course record (related course_weeks, course_topics, and enrollments cascade via FK).
 */
async function deleteCourse(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { id } = req.params;

    const { data, error } = await supabase
      .from(COURSES_TABLE)
      .delete()
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) {
      return next(error);
    }

    if (!data) {
      return next(new AppError(`Course with ID "${id}" was not found.`, 404, 'COURSE_NOT_FOUND'));
    }

    return res.status(200).json({
      success: true,
      message: 'Course deleted successfully.',
      data: formatCourse(data),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/courses/:id/weeks
 * Retrieve weekly sections for a course ordered by week_number ascending.
 */
async function getCourseWeeks(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { id } = req.params;

    const { data: course, error: courseError } = await supabase
      .from(COURSES_TABLE)
      .select('id')
      .eq('id', id)
      .maybeSingle();

    if (courseError) {
      return next(courseError);
    }

    if (!course) {
      return next(new AppError(`Course with ID "${id}" was not found.`, 404, 'COURSE_NOT_FOUND'));
    }

    const { data: weeks, error: weeksError } = await supabase
      .from(WEEKS_TABLE)
      .select('id, course_id, week_number, week_title')
      .eq('course_id', id)
      .order('week_number', { ascending: true });

    if (weeksError) {
      return next(weeksError);
    }

    return res.status(200).json({
      success: true,
      course_id: id,
      count: weeks.length,
      data: weeks,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/courses/:id/syllabus
 * Retrieve full course details alongside week-by-week syllabus topics.
 */
async function getCourseSyllabus(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { id } = req.params;

    const { data: course, error: courseError } = await supabase
      .from(COURSES_TABLE)
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (courseError) {
      return next(courseError);
    }

    if (!course) {
      return next(new AppError(`Course with ID "${id}" was not found.`, 404, 'COURSE_NOT_FOUND'));
    }

    const { data: weeks, error: weeksError } = await supabase
      .from(WEEKS_TABLE)
      .select('id, course_id, week_number, week_title')
      .eq('course_id', id)
      .order('week_number', { ascending: true });

    if (weeksError) {
      return next(weeksError);
    }

    const topicsByWeekId = new Map();
    if (weeks.length > 0) {
      const weekIds = weeks.map((w) => w.id);
      const { data: topics, error: topicsError } = await supabase
        .from(TOPICS_TABLE)
        .select('id, week_id, topic_title, topic_order')
        .in('week_id', weekIds)
        .order('topic_order', { ascending: true });

      if (topicsError) {
        return next(topicsError);
      }

      for (const topic of topics) {
        if (!topicsByWeekId.has(topic.week_id)) {
          topicsByWeekId.set(topic.week_id, []);
        }
        topicsByWeekId.get(topic.week_id).push(topic);
      }
    }

    const { data: modules } = await supabase
      .from('course_modules')
      .select('week_id, module_number, title')
      .eq('course_id', id)
      .order('module_number', { ascending: true });

    const modulesByWeekId = new Map();
    for (const m of modules || []) {
      if (!modulesByWeekId.has(m.week_id)) {
        modulesByWeekId.set(m.week_id, []);
      }
      modulesByWeekId.get(m.week_id).push({
        module_number: m.module_number,
        title: m.title,
      });
    }

    const structuredWeeks = weeks.map((week) => ({
      ...week,
      modules: modulesByWeekId.get(week.id) || [],
      topics: topicsByWeekId.get(week.id) || [],
    }));

    return res.status(200).json({
      success: true,
      data: {
        course: formatCourse(course),
        weeks: structuredWeeks,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  formatCourse,
  getAllCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
  getCourseWeeks,
  getCourseSyllabus,
};
