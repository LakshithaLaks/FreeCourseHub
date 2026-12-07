const API_ROOT = window.FREECOURSE_API_URL || 'https://freecoursehub.onrender.com/api';

class ApiError extends Error {
  constructor(message, status = 500, code = 'API_ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the backend API server at https://freecoursehub.onrender.com. Please ensure the Express server is running.',
      0,
      'NETWORK_ERROR'
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errObj = payload && payload.error ? payload.error : {};
    throw new ApiError(
      errObj.message || `Request failed with HTTP status ${response.status}.`,
      response.status,
      errObj.code || 'HTTP_ERROR',
      errObj.details || null
    );
  }

  return payload;
}

window.CourseApi = {
  ApiError,

  async getAllCourses({ search = '', domain = 'all', page = 1, limit = 20 } = {}) {
    const params = new URLSearchParams();
    if (search.trim()) {
      params.set('search', search.trim());
    }
    if (domain && domain !== 'all') {
      params.set('domain', domain);
    }
    params.set('page', String(page));
    params.set('limit', String(limit));
    return request(`${API_ROOT}/courses?${params.toString()}`, { method: 'GET' });
  },

  async getCourseById(id) {
    return request(`${API_ROOT}/courses/${encodeURIComponent(id)}`, { method: 'GET' });
  },

  async getCourseWeeks(id) {
    return request(`${API_ROOT}/courses/${encodeURIComponent(id)}/weeks`, { method: 'GET' });
  },

  async getCourseSyllabus(id) {
    return request(`${API_ROOT}/courses/${encodeURIComponent(id)}/syllabus`, { method: 'GET' });
  },

  async getEnrollments(visitorId) {
    const params = new URLSearchParams({ visitor_id: visitorId });
    return request(`${API_ROOT}/enrollments?${params.toString()}`, { method: 'GET' });
  },

  async enrollCourse(visitorId, courseId) {
    return request(`${API_ROOT}/enrollments`, {
      method: 'POST',
      body: JSON.stringify({
        visitor_id: visitorId,
        course_id: courseId,
      }),
    });
  },
};
