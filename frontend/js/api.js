const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_ROOT =
  window.FREECOURSE_API_URL ||
  (isLocalHost ? 'http://localhost:5000/api' : 'https://freecoursehub.onrender.com/api');

const SESSION_STORAGE_KEY = 'freecourse_hub_auth_session';

class ApiError extends Error {
  constructor(message, status = 500, code = 'API_ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function readStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveStoredSession(sessionData) {
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionData));
}

function clearStoredSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
}

async function tryRefreshSession() {
  const current = readStoredSession();
  const refreshToken = current?.session?.refresh_token;
  if (!refreshToken) {
    return null;
  }

  try {
    const res = await fetch(`${API_ROOT}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) {
      clearStoredSession();
      return null;
    }
    const json = await res.json();
    if (json?.data?.session) {
      const updated = {
        ...current,
        user: json.data.user || current.user,
        session: json.data.session,
      };
      saveStoredSession(updated);
      return updated;
    }
    return null;
  } catch {
    return null;
  }
}

async function request(url, options = {}, { retryOn401 = true } = {}) {
  const stored = readStoredSession();
  const accessToken = stored?.session?.access_token;

  const headers = {
    'Content-Type': 'application/json',
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      `Unable to reach the backend API server at ${API_ROOT}. Please ensure the Express server is running.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (response.status === 401 && retryOn401 && !url.includes('/auth/login') && !url.includes('/auth/refresh')) {
    const refreshed = await tryRefreshSession();
    if (refreshed?.session?.access_token) {
      return request(url, options, { retryOn401: false });
    }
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
  API_ROOT,
  SESSION_STORAGE_KEY,
  readStoredSession,
  saveStoredSession,
  clearStoredSession,

  // Public Courses & Syllabus
  async getAllCourses({ search = '', domain = 'all', page = 1, limit = 20 } = {}) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (domain && domain !== 'all') params.set('domain', domain);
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

  // Enrollments (uses JWT automatically when logged in, or visitor_id when logged out)
  async getEnrollments(visitorId) {
    const stored = readStoredSession();
    if (stored?.session?.access_token) {
      return request(`${API_ROOT}/enrollments`, { method: 'GET' });
    }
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

  // Authentication
  async signup({ full_name, email, password }) {
    const res = await request(
      `${API_ROOT}/auth/signup`,
      { method: 'POST', body: JSON.stringify({ full_name, email, password }) },
      { retryOn401: false }
    );
    if (res?.data?.session) {
      saveStoredSession(res.data);
    }
    return res;
  },

  async login({ email, password }) {
    const res = await request(
      `${API_ROOT}/auth/login`,
      { method: 'POST', body: JSON.stringify({ email, password }) },
      { retryOn401: false }
    );
    if (res?.data?.session) {
      saveStoredSession(res.data);
    }
    return res;
  },

  async logout() {
    try {
      const stored = readStoredSession();
      if (stored?.session?.access_token) {
        await request(`${API_ROOT}/auth/logout`, { method: 'POST' }, { retryOn401: false });
      }
    } finally {
      clearStoredSession();
    }
  },

  async forgotPassword(email) {
    return request(
      `${API_ROOT}/auth/forgot-password`,
      { method: 'POST', body: JSON.stringify({ email }) },
      { retryOn401: false }
    );
  },

  async resetPassword({ access_token, new_password }) {
    return request(
      `${API_ROOT}/auth/reset-password`,
      { method: 'POST', body: JSON.stringify({ access_token, new_password }) },
      { retryOn401: false }
    );
  },

  async getMe() {
    return request(`${API_ROOT}/auth/me`, { method: 'GET' });
  },

  // Student Profile (Protected)
  async getProfile() {
    return request(`${API_ROOT}/profile`, { method: 'GET' });
  },

  async updateProfile({ full_name, learning_status }) {
    return request(`${API_ROOT}/profile`, {
      method: 'PUT',
      body: JSON.stringify({ full_name, learning_status }),
    });
  },

  // Dashboard & Course Progress (Protected)
  async getDashboard() {
    return request(`${API_ROOT}/progress/dashboard`, { method: 'GET' });
  },

  async getCourseProgress(courseId) {
    return request(`${API_ROOT}/progress/${encodeURIComponent(courseId)}`, { method: 'GET' });
  },

  async toggleModuleProgress(courseId, topicId, completed) {
    return request(
      `${API_ROOT}/progress/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(topicId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ completed }),
      }
    );
  },

  async submitAssignment(courseId, weekNumber) {
    return request(`${API_ROOT}/progress/${encodeURIComponent(courseId)}/assignments`, {
      method: 'POST',
      body: JSON.stringify({ week_number: weekNumber }),
    });
  },

  async submitAssessment(courseId, { week_number, score, max_score = 100 }) {
    return request(`${API_ROOT}/progress/${encodeURIComponent(courseId)}/assessments`, {
      method: 'POST',
      body: JSON.stringify({ week_number, score, max_score }),
    });
  },
};
