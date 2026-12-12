(() => {
  const {
    escapeHtml,
    getVisitorId,
    resolveCourseImage,
    buildCourseBannerSvg,
    showToast,
    initThemeToggle,
  } = window.AppUI;

  const loadingBox = document.getElementById('syllabus-loading');
  const errorBox = document.getElementById('syllabus-error');
  const errorText = document.getElementById('syllabus-error-text');
  const contentBox = document.getElementById('syllabus-content');
  const enrolledBanner = document.getElementById('enrolled-banner');

  const courseImageEl = document.getElementById('syllabus-course-image');
  const domainEl = document.getElementById('syllabus-domain');
  const durationEl = document.getElementById('syllabus-duration');
  const certEl = document.getElementById('syllabus-cert');
  const titleEl = document.getElementById('syllabus-title');
  const ownerEl = document.getElementById('syllabus-owner');
  const descriptionEl = document.getElementById('syllabus-description');
  const enrollBtn = document.getElementById('syllabus-enroll-btn');
  const dashboardLink = document.getElementById('syllabus-dashboard-link');

  const weeksSummary = document.getElementById('syllabus-weeks-summary');
  const weeksEmpty = document.getElementById('syllabus-weeks-empty');
  const weeksList = document.getElementById('syllabus-weeks-list');
  const expandAllBtn = document.getElementById('expand-all-btn');
  const collapseAllBtn = document.getElementById('collapse-all-btn');

  let currentCourse = null;
  let enrolledSet = new Set();

  function syncEnrollButton() {
    if (!currentCourse) return;
    if (enrolledSet.has(currentCourse.id)) {
      enrollBtn.textContent = 'Enrolled';
      enrollBtn.classList.remove('btn-primary');
      enrollBtn.classList.add('btn-secondary');
      enrollBtn.disabled = true;
      if (dashboardLink && window.AppUI.isLoggedIn()) {
        dashboardLink.href = `./course-dashboard.html?courseId=${encodeURIComponent(currentCourse.id)}`;
        dashboardLink.classList.remove('hidden');
      }
    } else {
      enrollBtn.textContent = 'Enroll Course';
      enrollBtn.classList.add('btn-primary');
      enrollBtn.classList.remove('btn-secondary');
      enrollBtn.disabled = false;
      dashboardLink?.classList.add('hidden');
    }
  }

  function renderWeeks(weeks) {
    if (!Array.isArray(weeks) || weeks.length === 0) {
      weeksEmpty.classList.remove('hidden');
      weeksList.innerHTML = '';
      weeksSummary.textContent = '0 weekly sections';
      return;
    }

    weeksEmpty.classList.add('hidden');
    weeksSummary.textContent = `${weeks.length} ${weeks.length === 1 ? 'week' : 'weeks'} • Click any week to expand or collapse`;

    weeksList.innerHTML = weeks
      .map((week, idx) => {
        const isExpanded = idx === 0;
        const topics = Array.isArray(week.topics) ? week.topics : [];
        const topicsHtml =
          topics.length > 0
            ? `<ul class="topic-list">${topics
                .map(
                  (t) =>
                    `<li class="topic-item"><span class="topic-order">${Number(t.topic_order)}.</span> ${escapeHtml(
                      t.topic_title
                    )}</li>`
                )
                .join('')}</ul>`
            : `<p class="muted-text" style="margin:0;">No topics listed for this week.</p>`;

        return `
          <div class="week-card ${isExpanded ? 'open' : ''}">
            <button
              type="button"
              class="week-toggle-btn"
              aria-expanded="${isExpanded ? 'true' : 'false'}"
            >
              <div class="week-heading">
                <span class="domain-badge">Week ${Number(week.week_number)}</span>
                <span class="week-title-text">${escapeHtml(week.week_title)}</span>
              </div>
              <span class="week-chevron" aria-hidden="true">${isExpanded ? '−' : '+'}</span>
            </button>
            <div class="week-body ${isExpanded ? '' : 'hidden'}">
              ${topicsHtml}
            </div>
          </div>
        `;
      })
      .join('');
  }

  function setAllWeeks(expanded) {
    weeksList.querySelectorAll('.week-card').forEach((card) => {
      const btn = card.querySelector('.week-toggle-btn');
      const body = card.querySelector('.week-body');
      const chevron = card.querySelector('.week-chevron');
      card.classList.toggle('open', expanded);
      btn.setAttribute('aria-expanded', String(expanded));
      body.classList.toggle('hidden', !expanded);
      chevron.textContent = expanded ? '−' : '+';
    });
  }

  async function loadSyllabus() {
    const params = new URLSearchParams(window.location.search);
    const courseId = params.get('id');
    const justEnrolled = params.get('enrolled') === '1';

    if (!courseId) {
      loadingBox.classList.add('hidden');
      errorText.textContent = 'No course ID was provided. Please select a course from the catalog.';
      errorBox.classList.remove('hidden');
      return;
    }

    try {
      const [syllabusRes, enrollmentsRes] = await Promise.all([
        window.CourseApi.getCourseSyllabus(courseId),
        window.CourseApi.getEnrollments(getVisitorId()).catch(() => ({ data: [] })),
      ]);

      const { course, weeks } = syllabusRes.data;
      currentCourse = course;
      const enrollments = Array.isArray(enrollmentsRes.data) ? enrollmentsRes.data : [];
      enrolledSet = new Set(enrollments.map((e) => e.course_id));

      const imgSrc = resolveCourseImage(course);
      const fallbackSrc = buildCourseBannerSvg(course.course_name, course.domain);
      courseImageEl.src = imgSrc;
      courseImageEl.alt = course.course_name;
      courseImageEl.onerror = () => {
        courseImageEl.onerror = null;
        courseImageEl.src = fallbackSrc;
      };

      domainEl.textContent = course.domain;
      const duration = Number(course.duration_weeks) || 4;
      durationEl.textContent = `${duration} ${duration === 1 ? 'week' : 'weeks'}`;
      certEl.textContent = course.certificate_available ? 'Certificate Available' : 'No Certificate';
      certEl.className = `cert-pill ${course.certificate_available ? 'cert-yes' : 'cert-no'}`;

      titleEl.textContent = course.course_name;
      ownerEl.textContent = 'FreeCourse Hub Course';
      descriptionEl.textContent = course.description || 'Explore the weekly syllabus topics below.';

      syncEnrollButton();

      if (justEnrolled && enrolledSet.has(course.id)) {
        enrolledBanner.textContent = `Successfully enrolled in "${course.course_name}"! Review your week-by-week syllabus below.`;
        enrolledBanner.classList.remove('hidden');
      }

      renderWeeks(weeks);

      loadingBox.classList.add('hidden');
      contentBox.classList.remove('hidden');
    } catch (err) {
      loadingBox.classList.add('hidden');
      errorText.textContent = err.message;
      errorBox.classList.remove('hidden');
    }
  }

  enrollBtn.addEventListener('click', async () => {
    if (!currentCourse) return;

    enrollBtn.disabled = true;
    enrollBtn.textContent = 'Enrolling...';

    try {
      await window.CourseApi.enrollCourse(getVisitorId(), currentCourse.id);
      enrolledSet.add(currentCourse.id);
      enrolledBanner.textContent = `Successfully enrolled in "${currentCourse.course_name}"! Added to your Enrolled Courses.`;
      enrolledBanner.classList.remove('hidden');
      showToast(`Enrolled in "${currentCourse.course_name}"!`, 'success');
      syncEnrollButton();
    } catch (err) {
      if (err.code === 'ALREADY_ENROLLED') {
        enrolledSet.add(currentCourse.id);
        showToast(`Already enrolled in "${currentCourse.course_name}".`, 'success');
        syncEnrollButton();
      } else {
        showToast(err.message, 'error');
        syncEnrollButton();
      }
    }
  });

  weeksList.addEventListener('click', (event) => {
    const toggleBtn = event.target.closest('.week-toggle-btn');
    if (!toggleBtn) return;

    const card = toggleBtn.closest('.week-card');
    const body = card.querySelector('.week-body');
    const chevron = card.querySelector('.week-chevron');
    const willOpen = body.classList.contains('hidden');

    card.classList.toggle('open', willOpen);
    toggleBtn.setAttribute('aria-expanded', String(willOpen));
    body.classList.toggle('hidden', !willOpen);
    chevron.textContent = willOpen ? '−' : '+';
  });

  expandAllBtn.addEventListener('click', () => setAllWeeks(true));
  collapseAllBtn.addEventListener('click', () => setAllWeeks(false));

  initThemeToggle();
  window.AppUI.syncNavbarAuth();
  loadSyllabus();
})();
