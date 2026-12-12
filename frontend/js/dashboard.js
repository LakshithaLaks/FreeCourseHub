(() => {
  const {
    escapeHtml,
    formatDate,
    resolveCourseImage,
    buildCourseBannerSvg,
    initThemeToggle,
    syncNavbarAuth,
    requireAuthPage,
  } = window.AppUI;

  const sidebar = document.getElementById('dashboard-sidebar');
  const mobileSidebarBtn = document.getElementById('mobile-sidebar-btn');
  const sidebarName = document.getElementById('sidebar-name');
  const sidebarEmail = document.getElementById('sidebar-email');

  const loadingBox = document.getElementById('dashboard-loading');
  const errorBox = document.getElementById('dashboard-error');
  const errorText = document.getElementById('dashboard-error-text');
  const contentBox = document.getElementById('dashboard-content');
  const retryBtn = document.getElementById('dashboard-retry-btn');

  const statTotalEnrolled = document.getElementById('stat-total-enrolled');
  const statCompletedCourses = document.getElementById('stat-completed-courses');
  const statCurrentlyLearning = document.getElementById('stat-currently-learning');
  const statOverallProgress = document.getElementById('stat-overall-progress');
  const statOverallBar = document.getElementById('stat-overall-bar');
  const statCompletedAssessments = document.getElementById('stat-completed-assessments');
  const statPendingAssessments = document.getElementById('stat-pending-assessments');

  const ongoingEmpty = document.getElementById('currently-learning-empty');
  const ongoingGrid = document.getElementById('currently-learning-grid');
  const completedEmpty = document.getElementById('completed-courses-empty');
  const completedGrid = document.getElementById('completed-courses-grid');

  function renderDashboardCourseCard(item) {
    const imgSrc = resolveCourseImage(item);
    const fallbackSrc = buildCourseBannerSvg(item.course_name, item.domain);
    const pct = Number(item.completion_percentage) || 0;
    const isCompleted = pct === 100;
    const duration = Number(item.duration_weeks) || 4;

    return `
      <article class="course-card">
        <a href="./course-dashboard.html?courseId=${encodeURIComponent(item.course_id)}" class="enrolled-card-link">
          <div class="course-image-wrap">
            <img
              src="${escapeHtml(imgSrc)}"
              alt="${escapeHtml(item.course_name)}"
              loading="lazy"
              onerror="this.onerror=null;this.src='${escapeHtml(fallbackSrc)}';"
            />
            <span class="free-badge">${isCompleted ? 'COMPLETED' : 'LEARNING'}</span>
          </div>
          <div class="course-body">
            <div class="course-meta-top">
              <span class="domain-badge">${escapeHtml(item.domain)}</span>
              <span class="duration-badge">${duration} ${duration === 1 ? 'week' : 'weeks'}</span>
            </div>
            <h3 class="course-title">${escapeHtml(item.course_name)}</h3>
            <p class="muted-text" style="margin:0;font-size:0.84rem;">
              Enrolled: ${escapeHtml(formatDate(item.enrolled_at))}
            </p>
            <p class="muted-text" style="margin:0;font-size:0.84rem;">
              Status: <strong>${escapeHtml(item.status)}</strong>
            </p>
            <div class="progress-wrap">
              <div class="progress-meta">
                <span>Progress</span>
                <span>${pct}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill ${isCompleted ? 'completed' : ''}" style="width:${pct}%"></div>
              </div>
            </div>
          </div>
          <div class="course-actions">
            <span class="btn btn-primary btn-sm btn-primary-full">
              ${isCompleted ? 'Review Course Progress' : 'Continue Learning'}
            </span>
          </div>
        </a>
      </article>
    `;
  }

  async function loadDashboard() {
    loadingBox.classList.remove('hidden');
    errorBox.classList.add('hidden');
    contentBox.classList.add('hidden');

    try {
      const response = await window.CourseApi.getDashboard();
      const { overview, currently_learning, completed_courses } = response.data;

      statTotalEnrolled.textContent = String(overview.total_enrolled_courses);
      statCompletedCourses.textContent = String(overview.completed_courses);
      statCurrentlyLearning.textContent = String(overview.currently_learning_courses);
      statOverallProgress.textContent = `${overview.overall_learning_progress}%`;
      statOverallBar.style.width = `${overview.overall_learning_progress}%`;
      statCompletedAssessments.textContent = String(overview.completed_assessments);
      statPendingAssessments.textContent = String(overview.pending_assessments);

      if (currently_learning.length === 0) {
        ongoingEmpty.classList.remove('hidden');
        ongoingGrid.innerHTML = '';
      } else {
        ongoingEmpty.classList.add('hidden');
        ongoingGrid.innerHTML = currently_learning.map(renderDashboardCourseCard).join('');
      }

      if (completed_courses.length === 0) {
        completedEmpty.classList.remove('hidden');
        completedGrid.innerHTML = '';
      } else {
        completedEmpty.classList.add('hidden');
        completedGrid.innerHTML = completed_courses.map(renderDashboardCourseCard).join('');
      }

      loadingBox.classList.add('hidden');
      contentBox.classList.remove('hidden');
    } catch (err) {
      loadingBox.classList.add('hidden');
      errorText.textContent = err.message;
      errorBox.classList.remove('hidden');
    }
  }

  mobileSidebarBtn?.addEventListener('click', () => {
    sidebar.classList.toggle('open');
  });

  retryBtn.addEventListener('click', loadDashboard);

  (async () => {
    initThemeToggle();
    syncNavbarAuth();
    const authData = await requireAuthPage();
    if (!authData) return;

    sidebarName.textContent = authData.profile?.full_name || 'Student';
    sidebarEmail.textContent = authData.user?.email || '';
    await loadDashboard();
  })();
})();
