const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const API_ROOT =
  window.FREECOURSE_API_URL ||
  (isLocalHost ? 'http://localhost:5000/api' : 'https://freecoursehub.onrender.com/api');

const SESSION_STORAGE_KEY = 'freecourse_hub_auth_session';
const PROTECTED_PAGE_PATHS = ['dashboard.html', 'course-dashboard.html', 'profile.html'];

function isProtectedPage() {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  return PROTECTED_PAGE_PATHS.some((p) => path.endsWith(`/${p}`) || path.endsWith(p));
}

function redirectToLoginOnExpiry() {
  if (typeof window === 'undefined' || !isProtectedPage()) return;
  const target = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.replace(`./login.html?reason=session_expired&redirect=${target}`);
}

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
    // Ensure legacy persistent localStorage tokens are always purged
    localStorage.removeItem(SESSION_STORAGE_KEY);
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveStoredSession(sessionData) {
  localStorage.removeItem(SESSION_STORAGE_KEY);
  sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionData));
}

function clearStoredSession() {
  localStorage.removeItem(SESSION_STORAGE_KEY);
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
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

async function request(url, options = {}, { retryOn401 = true, isFormData = false } = {}) {
  const stored = readStoredSession();
  const accessToken = stored?.session?.access_token;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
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

  if (
    response.status === 401 &&
    retryOn401 &&
    !url.includes('/auth/login') &&
    !url.includes('/auth/refresh')
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed?.session?.access_token) {
      return request(url, options, { retryOn401: false, isFormData });
    }
    clearStoredSession();
    redirectToLoginOnExpiry();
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

async function fetchProtectedResponse(url, options = {}) {
  const stored = readStoredSession();
  const accessToken = stored?.session?.access_token;

  const doFetch = (token) =>
    fetch(url, {
      method: options.method || 'GET',
      headers: {
        ...(options.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

  let response = await doFetch(accessToken);
  if (response.status === 401) {
    const refreshed = await tryRefreshSession();
    if (refreshed?.session?.access_token) {
      response = await doFetch(refreshed.session.access_token);
    } else {
      clearStoredSession();
      redirectToLoginOnExpiry();
    }
  }

  if (!response.ok) {
    let errMsg = `Request failed (HTTP ${response.status}).`;
    let errCode = 'HTTP_ERROR';
    try {
      const json = await response.json();
      if (json?.error?.message) errMsg = json.error.message;
      if (json?.error?.code) errCode = json.error.code;
    } catch {
      // Ignore non-JSON error
    }
    throw new ApiError(errMsg, response.status, errCode);
  }

  return response;
}

async function downloadProtectedBlob(url, filenameFallback) {
  const response = await fetchProtectedResponse(url);
  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filenameFallback;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
}

window.CourseApi = {
  ApiError,
  API_ROOT,
  SESSION_STORAGE_KEY,
  readStoredSession,
  saveStoredSession,
  clearStoredSession,

  // Public Courses & Syllabus (NO protected learning materials or assessments)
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

  async getCourseSyllabus(id) {
    return request(`${API_ROOT}/courses/${encodeURIComponent(id)}/syllabus`, { method: 'GET' });
  },

  // Enrollments (Protected — authenticated students only)
  async getEnrollments() {
    return request(`${API_ROOT}/enrollments`, { method: 'GET' });
  },

  async enrollCourse(courseId) {
    return request(`${API_ROOT}/enrollments`, {
      method: 'POST',
      body: JSON.stringify({ course_id: courseId }),
    });
  },

  // Authentication
  async signup({ full_name, email, password }) {
    const res = await request(
      `${API_ROOT}/auth/signup`,
      { method: 'POST', body: JSON.stringify({ full_name, email, password }) },
      { retryOn401: false }
    );
    if (res?.data?.session) saveStoredSession(res.data);
    return res;
  },

  async login({ email, password }) {
    const res = await request(
      `${API_ROOT}/auth/login`,
      { method: 'POST', body: JSON.stringify({ email, password }) },
      { retryOn401: false }
    );
    if (res?.data?.session) saveStoredSession(res.data);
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

  // Dashboard Summary (Protected)
  async getDashboard() {
    return request(`${API_ROOT}/progress/dashboard`, { method: 'GET' });
  },

  // Task 5 Protected LMS APIs
  async getLmsCourseWorkspace(courseId) {
    return request(`${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}`, { method: 'GET' });
  },

  async getLmsModuleContent(courseId, moduleId) {
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}`,
      { method: 'GET' }
    );
  },

  async getModulePdfSignedUrl(courseId, moduleId) {
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/pdf-url`,
      { method: 'GET' }
    );
  },

  async fetchModulePdfBuffer(courseId, moduleId) {
    const response = await fetchProtectedResponse(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/pdf?inline=1`
    );
    return response.arrayBuffer();
  },

  async downloadModulePdf(courseId, moduleId, moduleNumber) {
    return downloadProtectedBlob(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/pdf`,
      `FreeCourseHub-Module-${moduleNumber || 'Guide'}.pdf`
    );
  },

  async getModuleAssessment(courseId, moduleId) {
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/assessment`,
      { method: 'GET' }
    );
  },

  async submitModuleAssessment(courseId, moduleId, answers) {
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/assessment`,
      { method: 'POST', body: JSON.stringify({ answers }) }
    );
  },

  async getWeeklyAssessment(courseId, weekNumber) {
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekNumber)}/assessment`,
      { method: 'GET' }
    );
  },

  async submitWeeklyAssessment(courseId, weekNumber, answers) {
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekNumber)}/assessment`,
      { method: 'POST', body: JSON.stringify({ answers }) }
    );
  },

  async continueToNextWeek(courseId, weekNumber) {
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/weeks/${encodeURIComponent(weekNumber)}/continue`,
      { method: 'POST' }
    );
  },

  async submitAssignment(courseId, assignmentId, { answerText, file }) {
    const formData = new FormData();
    formData.append('answer_text', answerText || '');
    if (file) {
      formData.append('file', file);
    }
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}/submit`,
      { method: 'POST', body: formData },
      { isFormData: true }
    );
  },

  async downloadAssignmentFile(courseId, assignmentId, fileName) {
    return downloadProtectedBlob(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(assignmentId)}/file`,
      fileName || 'assignment-submission'
    );
  },

  async getFinalAssessment(courseId) {
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/final-assessment`,
      { method: 'GET' }
    );
  },

  async submitFinalAssessment(courseId, answers) {
    return request(
      `${API_ROOT}/lms/courses/${encodeURIComponent(courseId)}/final-assessment`,
      { method: 'POST', body: JSON.stringify({ answers }) }
    );
  },

  async getCertificates() {
    return request(`${API_ROOT}/lms/certificates`, { method: 'GET' });
  },

  async downloadCertificatePdf(certificateId, certificateCode) {
    return downloadProtectedBlob(
      `${API_ROOT}/lms/certificates/${encodeURIComponent(certificateId)}/download`,
      `${certificateCode || 'FreeCourseHub-Certificate'}.pdf`
    );
  },
};
