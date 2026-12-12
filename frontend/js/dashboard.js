(() => {
  const {
    escapeHtml,
    formatDate,
    resolveCourseImage,
    buildCourseBannerSvg,
    showToast,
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
  const statSubmittedAssignments = document.getElementById('stat-submitted-assignments');
  const statPendingAssignments = document.getElementById('stat-pending-assignments');
  const statEarnedCertificates = document.getElementById('stat-earned-certificates');

  const ongoingEmpty = document.getElementById('currently-learning-empty');
  const ongoingGrid = document.getElementById('currently-learning-grid');
  const completedEmpty = document.getElementById('completed-courses-empty');
  const completedGrid = document.getElementById('completed-courses-grid');

  const assessmentsEmpty = document.getElementById('assessments-empty');
  const assessmentsList = document.getElementById('assessments-list');
  const assignmentsEmpty = document.getElementById('assignments-empty');
  const assignmentsList = document.getElementById('assignments-list');
  const certificatesEmpty = document.getElementById('certificates-empty');
  const certificatesGrid = document.getElementById('certificates-grid');

  function renderDashboardCourseCard(item) {
    const imgSrc = resolveCourseImage(item);
    const fallbackSrc = buildCourseBannerSvg(item.course_name, item.domain);
    const pct = Number(item.completion_percentage) || 0;
    const isCompleted = item.status === 'Completed';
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
            <p class="muted-text" style="margin:0;font-size:0.83rem;">
              Modules: ${item.completed_modules}/${item.total_modules} &bull; Weeks: ${item.completed_weeks}/${item.total_weeks}
            </p>
            <p class="muted-text" style="margin:0;font-size:0.83rem;">
              Enrolled: ${escapeHtml(formatDate(item.enrolled_at))} &bull; Status: <strong>${escapeHtml(item.status)}</strong>
            </p>
            <div class="progress-wrap">
              <div class="progress-meta">
                <span>Overall Progress</span>
                <span>${pct}%</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill ${isCompleted ? 'completed' : ''}" style="width:${pct}%"></div>
              </div>
            </div>
          </div>
          <div class="course-actions">
            <span class="btn btn-primary btn-sm btn-primary-full">
              ${isCompleted ? 'Open Course & Certificate' : 'Continue Learning'} &rarr;
            </span>
          </div>
        </a>
      </article>
    `;
  }

  function renderAssessmentsHistory(history) {
    if (!Array.isArray(history) || history.length === 0) {
      assessmentsEmpty.classList.remove('hidden');
      assessmentsList.innerHTML = '';
      return;
    }

    assessmentsEmpty.classList.add('hidden');
    assessmentsList.innerHTML = history
      .map(
        (att) => `
          <div class="card-panel dash-item-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;">
              <div>
                <span class="domain-badge">${escapeHtml(att.course_name)}</span>
                <h4 style="margin:0.4rem 0 0.2rem;">${escapeHtml(att.label)} (Attempt #${att.attempt_number})</h4>
              </div>
              <span class="cert-pill ${att.passed ? 'cert-yes' : 'cert-no'}">
                ${att.passed ? 'PASSED' : 'NOT PASSED'}
              </span>
            </div>
            <p class="muted-text" style="margin:0.35rem 0 0;font-size:0.88rem;">
              Score: <strong>${att.marks_obtained}/${att.total_marks}</strong> (${att.percentage}%) &bull;
              Submitted: ${escapeHtml(formatDate(att.submitted_at))}
            </p>
          </div>
        `
      )
      .join('');
  }

  function renderAssignments(assignments) {
    if (!Array.isArray(assignments) || assignments.length === 0) {
      assignmentsEmpty.classList.remove('hidden');
      assignmentsList.innerHTML = '';
      return;
    }

    assignmentsEmpty.classList.add('hidden');
    assignmentsList.innerHTML = assignments
      .map(
        (a) => `
          <div class="card-panel dash-item-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;">
              <div>
                <span class="domain-badge">${escapeHtml(a.course_name)}</span>
                <h4 style="margin:0.4rem 0 0.2rem;">${escapeHtml(a.title)}</h4>
              </div>
              <span class="cert-pill ${a.submitted ? 'cert-yes' : 'cert-no'}">
                ${a.submitted ? `Evaluated (${a.marks_obtained}/${a.max_marks})` : 'Pending'}
              </span>
            </div>
            <p class="muted-text" style="margin:0.35rem 0 0.6rem;font-size:0.86rem;">
              Due: ${escapeHtml(formatDate(a.due_date))} ${
                a.feedback ? ` &bull; ${escapeHtml(a.feedback)}` : ''
              }
            </p>
            <a href="./course-dashboard.html?courseId=${encodeURIComponent(a.course_id)}&tab=assignments" class="btn btn-outline btn-sm">
              ${a.submitted ? 'View Submission' : 'Submit Assignment'}
            </a>
          </div>
        `
      )
      .join('');
  }

  function renderCertificates(certificates) {
    if (!Array.isArray(certificates) || certificates.length === 0) {
      certificatesEmpty.classList.remove('hidden');
      certificatesGrid.innerHTML = '';
      return;
    }

    certificatesEmpty.classList.add('hidden');
    certificatesGrid.innerHTML = certificates
      .map(
        (cert) => `
          <article class="card-panel certificate-card">
            <div class="cert-card-top">
              <span class="pill-badge">Official Certificate</span>
              <span class="cert-code">${escapeHtml(cert.certificate_code)}</span>
            </div>
            <h3 style="margin:0.4rem 0 0.25rem;">${escapeHtml(cert.course_name)}</h3>
            <p class="muted-text" style="margin:0 0 0.6rem;font-size:0.88rem;">
              Awarded to <strong>${escapeHtml(cert.student_name)}</strong>
            </p>
            <p class="muted-text" style="margin:0 0 0.85rem;font-size:0.84rem;">
              Final Score: <strong>${cert.final_percentage}%</strong> (${cert.final_score}/${cert.final_total_marks}) &bull;
              Issued: ${escapeHtml(formatDate(cert.issued_at))}
            </p>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              data-download-cert="${escapeHtml(cert.id)}"
              data-cert-code="${escapeHtml(cert.certificate_code)}"
            >
              Download Certificate PDF
            </button>
          </article>
        `
      )
      .join('');
  }

  async function loadDashboard() {
    loadingBox.classList.remove('hidden');
    errorBox.classList.add('hidden');
    contentBox.classList.add('hidden');

    try {
      const response = await window.CourseApi.getDashboard();
      const {
        overview,
        currently_learning,
        completed_courses,
        assessment_history,
        assignments,
        certificates,
      } = response.data;

      statTotalEnrolled.textContent = String(overview.total_enrolled_courses);
      statCompletedCourses.textContent = String(overview.completed_courses);
      statCurrentlyLearning.textContent = String(overview.currently_learning_courses);
      statOverallProgress.textContent = `${overview.overall_learning_progress}%`;
      statOverallBar.style.width = `${overview.overall_learning_progress}%`;
      statCompletedAssessments.textContent = String(overview.completed_assessments);
      statPendingAssessments.textContent = String(overview.pending_assessments);
      statSubmittedAssignments.textContent = String(overview.submitted_assignments || 0);
      statPendingAssignments.textContent = String(overview.pending_assignments || 0);
      statEarnedCertificates.textContent = String(overview.earned_certificates || 0);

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

      renderAssessmentsHistory(assessment_history);
      renderAssignments(assignments);
      renderCertificates(certificates);

      loadingBox.classList.add('hidden');
      contentBox.classList.remove('hidden');
    } catch (err) {
      loadingBox.classList.add('hidden');
      errorText.textContent = err.message;
      errorBox.classList.remove('hidden');
    }
  }

  certificatesGrid.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-download-cert]');
    if (!btn) return;

    const certId = btn.dataset.downloadCert;
    const code = btn.dataset.certCode;
    btn.disabled = true;
    btn.textContent = 'Downloading...';

    try {
      await window.CourseApi.downloadCertificatePdf(certId, code);
      showToast('Certificate PDF downloaded!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Download Certificate PDF';
    }
  });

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
