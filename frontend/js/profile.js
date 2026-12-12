(() => {
  const { escapeHtml, formatDate, showToast, initThemeToggle, syncNavbarAuth, requireAuthPage } =
    window.AppUI;

  const sidebar = document.getElementById('dashboard-sidebar');
  const mobileSidebarBtn = document.getElementById('mobile-sidebar-btn');
  const sidebarName = document.getElementById('sidebar-name');
  const sidebarEmail = document.getElementById('sidebar-email');

  const loadingBox = document.getElementById('profile-loading');
  const errorBox = document.getElementById('profile-error');
  const errorText = document.getElementById('profile-error-text');
  const contentBox = document.getElementById('profile-content');

  const form = document.getElementById('profile-form');
  const formError = document.getElementById('profile-form-error');
  const formErrorText = document.getElementById('profile-form-error-text');
  const formSuccess = document.getElementById('profile-form-success');

  const nameInput = document.getElementById('profile-name');
  const emailInput = document.getElementById('profile-email');
  const regDateInput = document.getElementById('profile-reg-date');
  const statusSelect = document.getElementById('profile-status');
  const saveBtn = document.getElementById('profile-save-btn');

  const coursesSummary = document.getElementById('profile-courses-summary');
  const coursesEmpty = document.getElementById('profile-courses-empty');
  const coursesList = document.getElementById('profile-courses-list');

  async function loadProfile() {
    try {
      const response = await window.CourseApi.getProfile();
      const { profile, summary, enrolled_courses } = response.data;

      sidebarName.textContent = profile.full_name;
      sidebarEmail.textContent = profile.email;

      nameInput.value = profile.full_name || '';
      emailInput.value = profile.email || '';
      regDateInput.value = formatDate(profile.registration_date);
      statusSelect.value = profile.learning_status || 'Active Learner';

      coursesSummary.textContent = `${summary.enrolled_courses_count} enrolled (${summary.completed_courses_count} completed, ${summary.in_progress_courses_count} in progress)`;

      if (!Array.isArray(enrolled_courses) || enrolled_courses.length === 0) {
        coursesEmpty.classList.remove('hidden');
        coursesList.innerHTML = '';
      } else {
        coursesEmpty.classList.add('hidden');
        coursesList.innerHTML = enrolled_courses
          .map((item) => {
            const pct = Number(item.completion_percentage) || 0;
            return `
              <a href="./course-dashboard.html?courseId=${encodeURIComponent(item.course_id)}" class="note-nav-item">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
                  <span class="note-nav-title">${escapeHtml(item.course.course_name)}</span>
                  <span class="domain-badge">${pct}%</span>
                </div>
                <span class="muted-text" style="font-size:0.82rem;">
                  ${escapeHtml(item.course.domain)} &bull; Enrolled ${escapeHtml(formatDate(item.enrolled_at))} &bull; ${
                    pct === 100 ? 'Completed' : 'In Progress'
                  }
                </span>
              </a>
            `;
          })
          .join('');
      }

      loadingBox.classList.add('hidden');
      contentBox.classList.remove('hidden');
    } catch (err) {
      loadingBox.classList.add('hidden');
      errorText.textContent = err.message;
      errorBox.classList.remove('hidden');
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    formError.classList.add('hidden');
    formSuccess.classList.add('hidden');

    const full_name = nameInput.value.trim();
    const learning_status = statusSelect.value;

    if (full_name.length < 2) {
      formErrorText.textContent = 'Full name must be at least 2 characters.';
      formError.classList.remove('hidden');
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      const res = await window.CourseApi.updateProfile({ full_name, learning_status });
      sidebarName.textContent = res.data.full_name;

      const stored = window.CourseApi.readStoredSession();
      if (stored) {
        stored.profile = { ...stored.profile, ...res.data };
        window.CourseApi.saveStoredSession(stored);
      }

      formSuccess.textContent = 'Profile updated successfully!';
      formSuccess.classList.remove('hidden');
      showToast('Profile updated!', 'success');
    } catch (err) {
      formErrorText.textContent = err.message;
      formError.classList.remove('hidden');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Profile Changes';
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
    await loadProfile();
  })();
})();
