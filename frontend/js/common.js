(() => {
  const VISITOR_ID_KEY = 'freecourse_hub_visitor_id';

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getVisitorId() {
    let id = localStorage.getItem(VISITOR_ID_KEY);
    if (id && id.trim().length > 0) {
      return id;
    }
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      id = `visitor-${window.crypto.randomUUID()}`;
    } else {
      id = `visitor-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    localStorage.setItem(VISITOR_ID_KEY, id);
    return id;
  }

  function isLoggedIn() {
    const stored = window.CourseApi?.readStoredSession?.();
    return Boolean(stored?.session?.access_token);
  }

  function formatDate(isoString) {
    if (!isoString) return 'N/A';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return 'N/A';
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function buildCourseBannerSvg(courseName, domain) {
    const safeDomain = (domain || 'Course').slice(0, 26);
    const safeName = (courseName || 'FreeCourse Hub').slice(0, 34);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="320" viewBox="0 0 600 320">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1e3a8a"/>
          <stop offset="100%" stop-color="#2563eb"/>
        </linearGradient>
      </defs>
      <rect width="600" height="320" fill="url(#bg)"/>
      <circle cx="520" cy="60" r="90" fill="rgba(255,255,255,0.08)"/>
      <circle cx="90" cy="280" r="70" fill="rgba(255,255,255,0.06)"/>
      <text x="40" y="130" fill="#bfdbfe" font-family="Arial, sans-serif" font-size="18" font-weight="bold">${escapeHtml(safeDomain)}</text>
      <text x="40" y="175" fill="#ffffff" font-family="Arial, sans-serif" font-size="24" font-weight="bold">${escapeHtml(safeName)}</text>
      <text x="40" y="218" fill="#dbeafe" font-family="Arial, sans-serif" font-size="15">FreeCourse Hub Official Course</text>
    </svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  function resolveCourseImage(course) {
    const raw = (course?.course_image || '').trim();
    if (raw) {
      if (raw.startsWith('/')) return raw;
      try {
        const parsed = new URL(raw);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return parsed.href;
        }
      } catch {
        // Fallback below
      }
    }
    return buildCourseBannerSvg(course?.course_name, course?.domain);
  }

  function renderCourseCardHtml(course, enrolledCourseIds = new Set()) {
    const safeId = escapeHtml(course.id);
    const safeName = escapeHtml(course.course_name);
    const safeDomain = escapeHtml(course.domain);
    const safeDesc = escapeHtml(course.description || 'Explore this FreeCourse Hub weekly syllabus.');
    const duration = Number(course.duration_weeks) || 4;
    const hasCert = Boolean(course.certificate_available);
    const imgSrc = resolveCourseImage(course);
    const fallbackSrc = buildCourseBannerSvg(course.course_name, course.domain);
    const enrolled = enrolledCourseIds.has(course.id);

    const actionHtml = enrolled
      ? `<a href="./syllabus.html?id=${encodeURIComponent(course.id)}" class="btn btn-secondary btn-sm btn-primary-full">Enrolled &bull; View Syllabus</a>`
      : `<button type="button" class="btn btn-primary btn-sm btn-primary-full" data-action="enroll" data-id="${safeId}">Enroll Course</button>`;

    return `
      <article class="course-card" data-course-id="${safeId}">
        <div class="course-image-wrap">
          <img
            src="${escapeHtml(imgSrc)}"
            alt="${safeName}"
            loading="lazy"
            onerror="this.onerror=null;this.src='${escapeHtml(fallbackSrc)}';"
          />
          <span class="free-badge">FREE</span>
        </div>
        <div class="course-body">
          <div class="course-meta-top">
            <span class="domain-badge">${safeDomain}</span>
            <span class="duration-badge">${duration} ${duration === 1 ? 'week' : 'weeks'}</span>
          </div>
          <h3 class="course-title">${safeName}</h3>
          <p class="course-provider">FreeCourse Hub Course</p>
          <p class="course-description">${safeDesc}</p>
          <div class="course-cert-row">
            <span class="cert-pill ${hasCert ? 'cert-yes' : 'cert-no'}">
              ${hasCert ? 'Certificate Available' : 'No Certificate'}
            </span>
          </div>
        </div>
        <div class="course-actions">
          ${actionHtml}
        </div>
      </article>
    `;
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  function initThemeToggle() {
    const buttons = document.querySelectorAll('#theme-toggle-btn, [data-theme-toggle]');
    const htmlEl = document.documentElement;
    const apply = (theme) => {
      htmlEl.setAttribute('data-theme', theme);
      buttons.forEach((btn) => {
        btn.textContent = theme === 'dark' ? 'Light Mode' : 'Dark Mode';
      });
      localStorage.setItem('freecourse-theme', theme);
    };

    const saved = localStorage.getItem('freecourse-theme');
    apply(saved === 'dark' ? 'dark' : 'light');

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        apply(next);
      });
    });
  }

  /**
   * Injects or updates auth buttons in `.main-nav` and binds logout handlers.
   */
  function syncNavbarAuth() {
    const loggedIn = isLoggedIn();
    const nav = document.querySelector('.main-nav');
    if (nav && !nav.querySelector('[data-auth-controls]')) {
      const themeBtn = nav.querySelector('#theme-toggle-btn');
      const authWrap = document.createElement('div');
      authWrap.className = 'nav-auth-controls';
      authWrap.setAttribute('data-auth-controls', 'true');
      authWrap.innerHTML = `
        <a href="./dashboard.html" class="nav-link auth-only hidden">Dashboard</a>
        <a href="./profile.html" class="nav-link auth-only hidden">Profile</a>
        <a href="./login.html" class="btn btn-outline btn-sm guest-only">Login</a>
        <a href="./signup.html" class="btn btn-primary btn-sm guest-only">Sign Up</a>
        <button type="button" class="btn btn-outline btn-sm auth-only hidden" data-logout-btn>Logout</button>
      `;
      if (themeBtn) {
        nav.insertBefore(authWrap, themeBtn);
      } else {
        nav.appendChild(authWrap);
      }
    }

    document.querySelectorAll('.guest-only').forEach((el) => {
      el.classList.toggle('hidden', loggedIn);
    });
    document.querySelectorAll('.auth-only').forEach((el) => {
      el.classList.toggle('hidden', !loggedIn);
    });

    document.querySelectorAll('[data-logout-btn]').forEach((btn) => {
      if (btn.dataset.boundLogout) return;
      btn.dataset.boundLogout = 'true';
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = 'Logging out...';
        await window.CourseApi.logout();
        window.location.href = './login.html';
      });
    });
  }

  /**
   * Verifies active Supabase session on protected pages. Redirects to login.html
   * if unauthenticated or if the stored session is invalid/expired.
   */
  async function requireAuthPage() {
    const stored = window.CourseApi.readStoredSession();
    if (!stored?.session?.access_token) {
      const target = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace(`./login.html?redirect=${target}`);
      return null;
    }

    try {
      const meRes = await window.CourseApi.getMe();
      const updated = {
        ...window.CourseApi.readStoredSession(),
        user: meRes.data.user,
        profile: meRes.data.profile,
      };
      window.CourseApi.saveStoredSession(updated);
      syncNavbarAuth();
      return meRes.data;
    } catch {
      window.CourseApi.clearStoredSession();
      const target = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace(`./login.html?redirect=${target}`);
      return null;
    }
  }

  /**
   * On login/signup pages, automatically redirects already-authenticated users to dashboard.
   */
  async function redirectIfAuthenticated() {
    const stored = window.CourseApi.readStoredSession();
    if (!stored?.session?.access_token) return false;
    try {
      await window.CourseApi.getMe();
      window.location.replace('./dashboard.html');
      return true;
    } catch {
      window.CourseApi.clearStoredSession();
      syncNavbarAuth();
      return false;
    }
  }

  window.AppUI = {
    escapeHtml,
    getVisitorId,
    isLoggedIn,
    formatDate,
    buildCourseBannerSvg,
    resolveCourseImage,
    renderCourseCardHtml,
    showToast,
    initThemeToggle,
    syncNavbarAuth,
    requireAuthPage,
    redirectIfAuthenticated,
  };
})();
