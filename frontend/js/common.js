(() => {
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="55%" stop-color="#1e3a8a"/>
          <stop offset="100%" stop-color="#2563eb"/>
        </linearGradient>
      </defs>
      <rect width="600" height="320" fill="url(#bg)"/>
      <circle cx="520" cy="60" r="95" fill="rgba(255,255,255,0.09)"/>
      <circle cx="90" cy="280" r="75" fill="rgba(255,255,255,0.06)"/>
      <text x="40" y="128" fill="#93c5fd" font-family="Arial, sans-serif" font-size="18" font-weight="bold">${escapeHtml(safeDomain)}</text>
      <text x="40" y="174" fill="#ffffff" font-family="Arial, sans-serif" font-size="24" font-weight="bold">${escapeHtml(safeName)}</text>
      <text x="40" y="218" fill="#dbeafe" font-family="Arial, sans-serif" font-size="14">FreeCourseHub • Structured Weekly LMS</text>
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

  /**
   * Renders a course card with TWO distinct buttons:
   *   1) View Course -> public syllabus-only view (syllabus.html?id=...)
   *   2) Enroll (or Go to Course if already enrolled by logged-in student)
   */
  function renderCourseCardHtml(course, enrolledCourseIds = new Set()) {
    const safeId = escapeHtml(course.id);
    const safeName = escapeHtml(course.course_name);
    const safeDomain = escapeHtml(course.domain);
    const safeDesc = escapeHtml(
      course.description || 'Explore this FreeCourseHub course syllabus and weekly schedule.'
    );
    const duration = Number(course.duration_weeks) || 4;
    const hasCert = Boolean(course.certificate_available);
    const imgSrc = resolveCourseImage(course);
    const fallbackSrc = buildCourseBannerSvg(course.course_name, course.domain);
    const enrolled = enrolledCourseIds.has(course.id);

    const enrollControl = enrolled
      ? `<a href="./course-dashboard.html?courseId=${encodeURIComponent(course.id)}" class="btn btn-secondary btn-sm btn-enroll-action">Enrolled &bull; Open Course</a>`
      : `<button type="button" class="btn btn-primary btn-sm btn-enroll-action" data-action="enroll" data-id="${safeId}">Enroll</button>`;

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
          <p class="course-provider">FreeCourseHub Official Curriculum</p>
          <p class="course-description">${safeDesc}</p>
          <div class="course-cert-row">
            <span class="cert-pill ${hasCert ? 'cert-yes' : 'cert-no'}">
              ${hasCert ? 'Certificate Available' : 'Certificate Upon Completion'}
            </span>
          </div>
        </div>
        <div class="course-actions course-actions-dual">
          <a href="./syllabus.html?id=${encodeURIComponent(course.id)}" class="btn btn-outline btn-sm btn-view-action">
            View Course
          </a>
          ${enrollControl}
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
    setTimeout(() => toast.remove(), 3800);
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
      if (btn.dataset.boundTheme) return;
      btn.dataset.boundTheme = 'true';
      btn.addEventListener('click', () => {
        const next = htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        apply(next);
      });
    });
  }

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
        window.location.replace('./login.html');
      });
    });
  }

  async function requireAuthPage() {
    window.addEventListener('pageshow', (event) => {
      if (event.persisted && !isLoggedIn()) {
        const target = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.replace(`./login.html?reason=session_expired&redirect=${target}`);
      }
    });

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
      window.location.replace(`./login.html?reason=session_expired&redirect=${target}`);
      return null;
    }
  }

  function evaluatePasswordStrength(password) {
    const val = String(password || '');
    const checks = {
      length: val.length >= 8,
      upper: /[A-Z]/.test(val),
      lower: /[a-z]/.test(val),
      number: /[0-9]/.test(val),
      special: /[^A-Za-z0-9]/.test(val),
    };
    const passedCount = Object.values(checks).filter(Boolean).length;
    const valid = passedCount === 5;

    let level = 'Weak';
    let colorClass = 'weak';
    if (valid) {
      level = 'Strong';
      colorClass = 'strong';
    } else if (passedCount >= 3 && val.length >= 6) {
      level = 'Medium';
      colorClass = 'medium';
    }

    const missingMessages = [];
    if (!checks.length) missingMessages.push('at least 8 characters');
    if (!checks.upper) missingMessages.push('an uppercase letter (A-Z)');
    if (!checks.lower) missingMessages.push('a lowercase letter (a-z)');
    if (!checks.number) missingMessages.push('a number (0-9)');
    if (!checks.special) missingMessages.push('a special character (!@#$...)');

    return {
      score: passedCount,
      level,
      colorClass,
      valid,
      checks,
      missingMessages,
    };
  }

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

  /**
   * Handles clicking Enroll on a course card:
   * - Unauthenticated visitors are redirected to Login (with ?enroll=<courseId>).
   * - Authenticated students enroll in Supabase and open the course learning dashboard.
   */
  async function handleCourseEnrollClick(course, btnEl) {
    if (!isLoggedIn()) {
      window.location.href = `./login.html?enroll=${encodeURIComponent(course.id)}`;
      return false;
    }

    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = 'Enrolling...';
    }

    try {
      await window.CourseApi.enrollCourse(course.id);
      showToast(`Enrolled in "${course.course_name}"! Redirecting to dashboard...`, 'success');
      window.location.href = `./course-dashboard.html?courseId=${encodeURIComponent(course.id)}`;
      return true;
    } catch (err) {
      if (err.code === 'ALREADY_ENROLLED') {
        showToast(`You are already enrolled in "${course.course_name}". Opening course...`, 'success');
        window.location.href = `./course-dashboard.html?courseId=${encodeURIComponent(course.id)}`;
        return true;
      }
      showToast(err.message, 'error');
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = 'Enroll';
      }
      return false;
    }
  }

  window.AppUI = {
    escapeHtml,
    isLoggedIn,
    formatDate,
    buildCourseBannerSvg,
    resolveCourseImage,
    renderCourseCardHtml,
    handleCourseEnrollClick,
    showToast,
    initThemeToggle,
    syncNavbarAuth,
    requireAuthPage,
    redirectIfAuthenticated,
    evaluatePasswordStrength,
  };
})();
