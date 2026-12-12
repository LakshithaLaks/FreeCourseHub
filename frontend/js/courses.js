(() => {
  const {
    escapeHtml,
    isLoggedIn,
    resolveCourseImage,
    buildCourseBannerSvg,
    renderCourseCardHtml,
    handleCourseEnrollClick,
    initThemeToggle,
    syncNavbarAuth,
  } = window.AppUI;

  const STANDARD_DOMAINS = [
    'Web Development',
    'Python',
    'Java',
    'Artificial Intelligence',
    'Machine Learning',
    'Data Science',
    'UI/UX Design',
    'Cybersecurity',
  ];

  let catalogCourses = [];
  let enrollments = [];
  let enrolledCourseIds = new Set();

  const enrolledCountBadge = document.getElementById('enrolled-count-badge');
  const enrolledEmpty = document.getElementById('enrolled-empty');
  const enrolledGrid = document.getElementById('enrolled-grid');

  const searchInput = document.getElementById('search-input');
  const domainFilter = document.getElementById('domain-filter');
  const resultsCountLabel = document.getElementById('results-count-label');

  const loadingBox = document.getElementById('courses-loading');
  const errorBox = document.getElementById('courses-error');
  const errorText = document.getElementById('courses-error-text');
  const emptyBox = document.getElementById('courses-empty');
  const coursesGrid = document.getElementById('courses-grid');

  const refreshCoursesBtn = document.getElementById('refresh-courses-btn');
  const retryFetchBtn = document.getElementById('retry-fetch-btn');
  const clearFiltersBtn = document.getElementById('clear-filters-btn');

  function setCatalogViewState({ loading = false, error = null }) {
    loadingBox.classList.toggle('hidden', !loading);
    if (error) {
      errorText.textContent = error;
      errorBox.classList.remove('hidden');
      coursesGrid.classList.add('hidden');
      emptyBox.classList.add('hidden');
      resultsCountLabel.textContent = 'Error loading courses';
    } else {
      errorBox.classList.add('hidden');
      coursesGrid.classList.toggle('hidden', loading);
      if (loading) {
        emptyBox.classList.add('hidden');
        resultsCountLabel.textContent = 'Loading courses...';
      }
    }
  }

  function syncDomainDropdown(courses) {
    const current = domainFilter.value;
    const dynamicDomains = courses.map((c) => c.domain).filter(Boolean);
    const merged = Array.from(new Set([...STANDARD_DOMAINS, ...dynamicDomains]));

    domainFilter.innerHTML = '<option value="all">All Domains</option>';
    merged.forEach((domain) => {
      const opt = document.createElement('option');
      opt.value = domain;
      opt.textContent = domain;
      domainFilter.appendChild(opt);
    });

    domainFilter.value = merged.includes(current) ? current : 'all';
  }

  function renderEnrolledSection() {
    if (!isLoggedIn()) {
      enrolledCountBadge.textContent = '0';
      enrolledEmpty.classList.remove('hidden');
      enrolledEmpty.innerHTML = `
        <p class="muted-text" style="margin:0 0 0.75rem;">
          Sign in or register as a student to enroll in courses, access PDF study materials, take assessments, and earn certificates.
        </p>
        <div style="display:flex;gap:0.65rem;flex-wrap:wrap;justify-content:center;">
          <a href="./login.html" class="btn btn-outline btn-sm">Login</a>
          <a href="./signup.html" class="btn btn-primary btn-sm">Sign Up</a>
        </div>
      `;
      enrolledGrid.classList.add('hidden');
      enrolledGrid.innerHTML = '';
      return;
    }

    enrolledCountBadge.textContent = String(enrollments.length);

    if (enrollments.length === 0) {
      enrolledEmpty.classList.remove('hidden');
      enrolledEmpty.innerHTML = `
        <p class="muted-text" style="margin:0;">
          You have not enrolled in any courses yet. Click <strong>Enroll</strong> on any course below to start learning.
        </p>
      `;
      enrolledGrid.classList.add('hidden');
      enrolledGrid.innerHTML = '';
      return;
    }

    enrolledEmpty.classList.add('hidden');
    enrolledGrid.classList.remove('hidden');

    enrolledGrid.innerHTML = enrollments
      .filter((item) => item.course)
      .map((item) => {
        const course = item.course;
        const imgSrc = resolveCourseImage(course);
        const fallbackSrc = buildCourseBannerSvg(course.course_name, course.domain);
        const duration = Number(course.duration_weeks) || 4;
        return `
          <article class="course-card enrolled-card" data-enrolled-id="${escapeHtml(course.id)}">
            <a href="./course-dashboard.html?courseId=${encodeURIComponent(course.id)}" class="enrolled-card-link">
              <div class="course-image-wrap">
                <img
                  src="${escapeHtml(imgSrc)}"
                  alt="${escapeHtml(course.course_name)}"
                  loading="lazy"
                  onerror="this.onerror=null;this.src='${escapeHtml(fallbackSrc)}';"
                />
                <span class="free-badge">ENROLLED</span>
              </div>
              <div class="course-body">
                <div class="course-meta-top">
                  <span class="domain-badge">${escapeHtml(course.domain)}</span>
                  <span class="duration-badge">${duration} ${duration === 1 ? 'week' : 'weeks'}</span>
                </div>
                <h3 class="course-title">${escapeHtml(course.course_name)}</h3>
                <p class="course-provider">FreeCourseHub Official Curriculum</p>
              </div>
              <div class="course-actions">
                <span class="btn btn-secondary btn-sm btn-primary-full">Open Learning Dashboard &rarr;</span>
              </div>
            </a>
          </article>
        `;
      })
      .join('');
  }

  function renderCatalog() {
    resultsCountLabel.textContent = `Showing ${catalogCourses.length} ${
      catalogCourses.length === 1 ? 'course' : 'courses'
    }`;

    if (catalogCourses.length === 0) {
      coursesGrid.innerHTML = '';
      emptyBox.classList.remove('hidden');
      return;
    }

    emptyBox.classList.add('hidden');
    coursesGrid.innerHTML = catalogCourses
      .map((course) => renderCourseCardHtml(course, enrolledCourseIds))
      .join('');
  }

  async function fetchEnrollments() {
    if (!isLoggedIn()) {
      enrollments = [];
      enrolledCourseIds = new Set();
      renderEnrolledSection();
      return;
    }

    try {
      const response = await window.CourseApi.getEnrollments();
      enrollments = Array.isArray(response.data) ? response.data : [];
      enrolledCourseIds = new Set(enrollments.map((e) => e.course_id));
      renderEnrolledSection();
    } catch {
      enrollments = [];
      enrolledCourseIds = new Set();
      renderEnrolledSection();
    }
  }

  async function fetchCourses() {
    setCatalogViewState({ loading: true, error: null });
    try {
      const response = await window.CourseApi.getAllCourses({
        search: searchInput.value,
        domain: domainFilter.value,
        page: 1,
        limit: 50,
      });

      catalogCourses = Array.isArray(response.data) ? response.data : [];
      syncDomainDropdown(catalogCourses);
      setCatalogViewState({ loading: false, error: null });
      renderCatalog();
    } catch (err) {
      catalogCourses = [];
      setCatalogViewState({ loading: false, error: err.message });
    }
  }

  coursesGrid.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-action="enroll"]');
    if (!btn) return;
    const course = catalogCourses.find((c) => c.id === btn.dataset.id);
    if (!course) return;
    await handleCourseEnrollClick(course, btn);
  });

  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(fetchCourses, 250);
  });

  domainFilter.addEventListener('change', fetchCourses);

  clearFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    domainFilter.value = 'all';
    fetchCourses();
  });

  refreshCoursesBtn.addEventListener('click', async () => {
    await Promise.all([fetchEnrollments(), fetchCourses()]);
  });
  retryFetchBtn.addEventListener('click', fetchCourses);

  initThemeToggle();
  syncNavbarAuth();
  Promise.all([fetchEnrollments(), fetchCourses()]).then(renderCatalog);
})();
