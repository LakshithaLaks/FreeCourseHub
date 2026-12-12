(() => {
  const { escapeHtml, showToast, initThemeToggle, syncNavbarAuth, requireAuthPage } =
    window.AppUI;

  const sidebar = document.getElementById('dashboard-sidebar');
  const mobileSidebarBtn = document.getElementById('mobile-sidebar-btn');
  const sidebarName = document.getElementById('sidebar-name');
  const sidebarEmail = document.getElementById('sidebar-email');

  const loadingBox = document.getElementById('course-dash-loading');
  const errorBox = document.getElementById('course-dash-error');
  const errorText = document.getElementById('course-dash-error-text');
  const contentBox = document.getElementById('course-dash-content');
  const viewSyllabusLink = document.getElementById('view-syllabus-link');

  const cdDomain = document.getElementById('cd-domain');
  const cdDuration = document.getElementById('cd-duration');
  const cdStatus = document.getElementById('cd-status');
  const cdTitle = document.getElementById('cd-title');
  const cdDescription = document.getElementById('cd-description');
  const cdCompletionPct = document.getElementById('cd-completion-pct');
  const cdCompletionBar = document.getElementById('cd-completion-bar');

  const mTotalModules = document.getElementById('m-total-modules');
  const mCompletedModules = document.getElementById('m-completed-modules');
  const mPendingModules = document.getElementById('m-pending-modules');
  const mCompletedWeeks = document.getElementById('m-completed-weeks');
  const mRemainingWeeks = document.getElementById('m-remaining-weeks');
  const mAssignmentsSubmitted = document.getElementById('m-assignments-submitted');
  const mPendingAssignments = document.getElementById('m-pending-assignments');
  const mOverallPct = document.getElementById('m-overall-pct');
  const mAssessmentsSummary = document.getElementById('m-assessments-summary');
  const mAssessmentScoresList = document.getElementById('m-assessment-scores-list');
  const cdWeeksList = document.getElementById('cd-weeks-list');

  let activeCourseId = null;

  function renderMetrics(progress) {
    const pct = progress.completion_percentage || 0;
    cdCompletionPct.textContent = `${pct}%`;
    cdCompletionBar.style.width = `${pct}%`;
    cdCompletionBar.classList.toggle('completed', pct === 100);
    cdStatus.textContent =
      pct === 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Enrolled';

    mTotalModules.textContent = String(progress.total_modules);
    mCompletedModules.textContent = String(progress.completed_modules);
    mPendingModules.textContent = String(progress.pending_modules);
    mCompletedWeeks.textContent = String(progress.completed_weeks);
    mRemainingWeeks.textContent = String(progress.remaining_weeks);
    mAssignmentsSubmitted.textContent = String(progress.assignments_submitted);
    mPendingAssignments.textContent = String(progress.pending_assignments);
    mOverallPct.textContent = `${pct}%`;

    const scores = Array.isArray(progress.assessment_scores) ? progress.assessment_scores : [];
    if (scores.length === 0) {
      mAssessmentsSummary.textContent = `0 of ${progress.total_assessments} assessments completed.`;
      mAssessmentScoresList.innerHTML =
        '<span class="muted-text" style="font-size:0.88rem;">No assessment scores recorded yet.</span>';
    } else {
      const avg = Math.round(
        scores.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / scores.length
      );
      mAssessmentsSummary.textContent = `${scores.length} of ${progress.total_assessments} assessments completed (Average Score: ${avg}/100)`;
      mAssessmentScoresList.innerHTML = scores
        .map(
          (s) =>
            `<span class="cert-pill cert-yes">Week ${Number(s.week_number)}: ${Number(s.score)}/${Number(
              s.max_score || 100
            )}</span>`
        )
        .join('');
    }
  }

  function renderWeeks(weeks) {
    cdWeeksList.innerHTML = weeks
      .map((week) => {
        const topicsHtml = (week.topics || [])
          .map(
            (topic) => `
              <li class="topic-item">
                <label class="topic-check-item">
                  <input
                    type="checkbox"
                    data-topic-id="${escapeHtml(topic.id)}"
                    ${topic.completed ? 'checked' : ''}
                  />
                  <span><span class="topic-order">${Number(topic.topic_order)}.</span> ${escapeHtml(
                    topic.topic_title
                  )}</span>
                </label>
              </li>
            `
          )
          .join('');

        const assignHtml = week.assignment_submitted
          ? `<span class="cert-pill cert-yes">Week ${Number(week.week_number)} Assignment Submitted</span>`
          : `<button type="button" class="btn btn-secondary btn-sm" data-submit-assignment="${Number(
              week.week_number
            )}">Submit Week ${Number(week.week_number)} Assignment</button>`;

        const existingScore = week.assessment ? Number(week.assessment.score) : '';
        const assessBtnLabel = week.assessment ? 'Update Score' : 'Save Assessment';

        return `
          <div class="week-card open">
            <div class="week-toggle-btn" style="cursor:default;">
              <div class="week-heading">
                <span class="domain-badge">Week ${Number(week.week_number)}</span>
                <span class="week-title-text">${escapeHtml(week.week_title)}</span>
              </div>
              <span class="cert-pill ${week.completed ? 'cert-yes' : 'cert-no'}">
                ${week.completed ? 'Week Completed' : 'In Progress'}
              </span>
            </div>
            <div class="week-body">
              <ul class="topic-list">${topicsHtml}</ul>
              <div class="week-activity-bar">
                <div>${assignHtml}</div>
                <form class="assessment-inline-form" data-assessment-week="${Number(week.week_number)}">
                  <label style="font-size:0.84rem;font-weight:600;">Week ${Number(
                    week.week_number
                  )} Score:</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    placeholder="0-100"
                    value="${escapeHtml(existingScore)}"
                    required
                  />
                  <button type="submit" class="btn btn-outline btn-sm">${assessBtnLabel}</button>
                </form>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  async function loadCourseDashboard() {
    if (!activeCourseId) {
      loadingBox.classList.add('hidden');
      errorText.textContent = 'No course ID provided.';
      errorBox.classList.remove('hidden');
      return;
    }

    try {
      const response = await window.CourseApi.getCourseProgress(activeCourseId);
      const { course, progress, weeks } = response.data;

      cdDomain.textContent = course.domain;
      cdDuration.textContent = `${course.duration_weeks} weeks`;
      cdTitle.textContent = course.course_name;
      cdDescription.textContent = course.description || '';
      viewSyllabusLink.href = `./syllabus.html?id=${encodeURIComponent(course.id)}`;

      renderMetrics(progress);
      renderWeeks(weeks);

      loadingBox.classList.add('hidden');
      contentBox.classList.remove('hidden');
    } catch (err) {
      loadingBox.classList.add('hidden');
      errorText.textContent = err.message;
      errorBox.classList.remove('hidden');
    }
  }

  cdWeeksList.addEventListener('change', async (event) => {
    const checkbox = event.target.closest('input[data-topic-id]');
    if (!checkbox) return;

    const topicId = checkbox.dataset.topicId;
    const completed = checkbox.checked;
    checkbox.disabled = true;

    try {
      await window.CourseApi.toggleModuleProgress(activeCourseId, topicId, completed);
      showToast(completed ? 'Module completed!' : 'Module marked pending.', 'success');
      await loadCourseDashboard();
    } catch (err) {
      checkbox.checked = !completed;
      checkbox.disabled = false;
      showToast(err.message, 'error');
    }
  });

  cdWeeksList.addEventListener('click', async (event) => {
    const btn = event.target.closest('button[data-submit-assignment]');
    if (!btn) return;

    const weekNum = Number(btn.dataset.submitAssignment);
    btn.disabled = true;
    btn.textContent = 'Submitting...';

    try {
      const res = await window.CourseApi.submitAssignment(activeCourseId, weekNum);
      showToast(res.message || `Week ${weekNum} assignment submitted!`, 'success');
      await loadCourseDashboard();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = `Submit Week ${weekNum} Assignment`;
      showToast(err.message, 'error');
    }
  });

  cdWeeksList.addEventListener('submit', async (event) => {
    const form = event.target.closest('form[data-assessment-week]');
    if (!form) return;
    event.preventDefault();

    const weekNum = Number(form.dataset.assessmentWeek);
    const input = form.querySelector('input[type="number"]');
    const btn = form.querySelector('button[type="submit"]');
    const score = Number(input.value);

    if (!Number.isFinite(score) || score < 0 || score > 100) {
      showToast('Please enter a score between 0 and 100.', 'error');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Saving...';

    try {
      const res = await window.CourseApi.submitAssessment(activeCourseId, {
        week_number: weekNum,
        score,
        max_score: 100,
      });
      showToast(res.message || 'Assessment score saved!', 'success');
      await loadCourseDashboard();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Save Assessment';
      showToast(err.message, 'error');
    }
  });

  mobileSidebarBtn?.addEventListener('click', () => {
    sidebar.classList.toggle('open');
  });

  (async () => {
    initThemeToggle();
    syncNavbarAuth();
    const authData = await requireAuthPage();
    if (!authData) return;

    sidebarName.textContent = authData.profile?.full_name || 'Student';
    sidebarEmail.textContent = authData.user?.email || '';

    activeCourseId = new URLSearchParams(window.location.search).get('courseId');
    await loadCourseDashboard();
  })();
})();
