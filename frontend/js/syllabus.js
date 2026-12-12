(() => {
  const {
    escapeHtml,
    isLoggedIn,
    resolveCourseImage,
    buildCourseBannerSvg,
    handleCourseEnrollClick,
    initThemeToggle,
    syncNavbarAuth,
  } = window.AppUI;

  const loadingBox = document.getElementById('syllabus-loading');
  const errorBox = document.getElementById('syllabus-error');
  const errorText = document.getElementById('syllabus-error-text');
  const contentBox = document.getElementById('syllabus-content');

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
      if (dashboardLink) {
        dashboardLink.href = `./course-dashboard.html?courseId=${encodeURIComponent(currentCourse.id)}`;
        dashboardLink.classList.remove('hidden');
      }
    } else {
      enrollBtn.textContent = 'Enroll to Access Materials';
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
    weeksSummary.textContent = `${weeks.length} ${
      weeks.length === 1 ? 'week' : 'weeks'
    } • Public syllabus overview (enroll to unlock learning materials, PDFs, assignments, and assessments)`;

    weeksList.innerHTML = weeks
      .map((week, idx) => {
        const isExpanded = idx === 0;
        const modules = Array.isArray(week.modules) ? week.modules : [];
        const topics = Array.isArray(week.topics) ? week.topics : [];

        const modulesHtml =
          modules.length > 0
            ? `<div style="margin-top:0.85rem;">
                <p class="muted-text" style="font-size:0.84rem;font-weight:700;margin:0 0 0.45rem;">Modules Included:</p>
                <ul class="topic-list">${modules
                  .map(
                    (m) =>
                      `<li class="topic-item"><span class="topic-order">Module ${Number(
                        m.module_number
                      )}:</span> ${escapeHtml(m.title)}</li>`
                  )
                  .join('')}</ul>
              </div>`
            : '';

        const topicsHtml =
          topics.length > 0
            ? `<div style="margin-top:0.85rem;">
                <p class="muted-text" style="font-size:0.84rem;font-weight:700;margin:0 0 0.45rem;">Topics Covered:</p>
                <ul class="topic-list">${topics
                  .map(
                    (t) =>
                      `<li class="topic-item"><span class="topic-order">${Number(
                        t.topic_order
                      )}.</span> ${escapeHtml(t.topic_title)}</li>`
                  )
                  .join('')}</ul>
              </div>`
            : `<p class="muted-text" style="margin:0.75rem 0 0;">No topics listed for this week.</p>`;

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
              ${modulesHtml}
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

    if (!courseId) {
      loadingBox.classList.add('hidden');
      errorText.textContent = 'No course ID was provided. Please select a course from the catalog.';
      errorBox.classList.remove('hidden');
      return;
    }

    try {
      const syllabusRes = await window.CourseApi.getCourseSyllabus(courseId);
      const { course, weeks } = syllabusRes.data;
      currentCourse = course;

      if (isLoggedIn()) {
        try {
          const enRes = await window.CourseApi.getEnrollments();
          enrolledSet = new Set((enRes.data || []).map((e) => e.course_id));
        } catch {
          enrolledSet = new Set();
        }
      } else {
        enrolledSet = new Set();
      }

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
      certEl.textContent = course.certificate_available ? 'Certificate Available' : 'Certificate Upon Completion';
      certEl.className = `cert-pill ${course.certificate_available ? 'cert-yes' : 'cert-no'}`;

      titleEl.textContent = course.course_name;
      ownerEl.textContent = 'FreeCourseHub Official Curriculum • Public Syllabus Preview';
      descriptionEl.textContent = course.description || 'Explore the weekly syllabus topics below.';

      syncEnrollButton();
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
    await handleCourseEnrollClick(currentCourse, enrollBtn);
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
  syncNavbarAuth();
  loadSyllabus();
})();
