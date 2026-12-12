(() => {
  const {
    escapeHtml,
    getVisitorId,
    resolveCourseImage,
    buildCourseBannerSvg,
    renderCourseCardHtml,
    showToast,
    initThemeToggle,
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
  const enrollmentFeedback = document.getElementById('enrollment-feedback');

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
    enrolledCountBadge.textContent = String(enrollments.length);

    if (enrollments.length === 0) {
      enrolledEmpty.classList.remove('hidden');
      enrolledGrid.classList.add('hidden');
      enrolledGrid.innerHTML = '';
      return;
    }

    enrolledEmpty.classList.add('hidden');
    enrolledGrid.classList.remove('hidden');

    const loggedIn = window.AppUI.isLoggedIn();
    enrolledGrid.innerHTML = enrollments
      .filter((item) => item.course)
      .map((item) => {
        const course = item.course;
        const imgSrc = resolveCourseImage(course);
        const fallbackSrc = buildCourseBannerSvg(course.course_name, course.domain);
        const duration = Number(course.duration_weeks) || 4;
        const targetHref = loggedIn
          ? `./course-dashboard.html?courseId=${encodeURIComponent(course.id)}`
          : `./syllabus.html?id=${encodeURIComponent(course.id)}`;
        const ctaLabel = loggedIn ? 'Open Course Dashboard' : 'View Syllabus';
        return `
          <article class="course-card enrolled-card" data-enrolled-id="${escapeHtml(course.id)}">
            <a href="${targetHref}" class="enrolled-card-link">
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
                <p class="course-provider">FreeCourse Hub Course</p>
              </div>
              <div class="course-actions">
                <span class="btn btn-secondary btn-sm btn-primary-full">${ctaLabel}</span>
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
    try {
      const response = await window.CourseApi.getEnrollments(getVisitorId());
      enrollments = Array.isArray(response.data) ? response.data : [];
      enrolledCourseIds = new Set(enrollments.map((e) => e.course_id));
      renderEnrolledSection();
    } catch (err) {
      enrollments = [];
      enrolledCourseIds = new Set();
      enrolledEmpty.classList.remove('hidden');
      enrolledEmpty.innerHTML = `<p class="muted-text" style="margin:0;">Unable to load enrolled courses: ${escapeHtml(
        err.message
      )}</p>`;
      enrolledGrid.classList.add('hidden');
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

    btn.disabled = true;
    btn.textContent = 'Enrolling...';

    try {
      await window.CourseApi.enrollCourse(getVisitorId(), course.id);
      enrollmentFeedback.textContent = `Successfully enrolled in "${course.course_name}"! Opening syllabus...`;
      enrollmentFeedback.classList.remove('hidden');
      showToast(`Enrolled in "${course.course_name}"!`, 'success');
      await fetchEnrollments();
      renderCatalog();
      window.location.href = `./syllabus.html?id=${encodeURIComponent(course.id)}&enrolled=1`;
    } catch (err) {
      if (err.code === 'ALREADY_ENROLLED') {
        showToast(`You are already enrolled in "${course.course_name}".`, 'success');
        await fetchEnrollments();
        renderCatalog();
        window.location.href = `./syllabus.html?id=${encodeURIComponent(course.id)}`;
      } else {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Enroll Course';
      }
    }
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
  window.AppUI.syncNavbarAuth();
  Promise.all([fetchEnrollments(), fetchCourses()]);
})();
