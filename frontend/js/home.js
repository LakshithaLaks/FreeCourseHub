(() => {
  const { getVisitorId, renderCourseCardHtml, showToast, initThemeToggle } = window.AppUI;

  const loadingBox = document.getElementById('featured-loading');
  const errorBox = document.getElementById('featured-error');
  const errorText = document.getElementById('featured-error-text');
  const emptyBox = document.getElementById('featured-empty');
  const grid = document.getElementById('featured-grid');
  const retryBtn = document.getElementById('featured-retry-btn');

  let featuredCourses = [];
  let enrolledIds = new Set();

  function renderFeatured() {
    grid.innerHTML = featuredCourses
      .map((course) => renderCourseCardHtml(course, enrolledIds))
      .join('');
  }

  async function loadFeaturedCourses() {
    loadingBox.classList.remove('hidden');
    errorBox.classList.add('hidden');
    emptyBox.classList.add('hidden');
    grid.innerHTML = '';

    try {
      const visitorId = getVisitorId();
      const [coursesRes, enrollmentsRes] = await Promise.all([
        window.CourseApi.getAllCourses({ page: 1, limit: 3 }),
        window.CourseApi.getEnrollments(visitorId).catch(() => ({ data: [] })),
      ]);

      featuredCourses = Array.isArray(coursesRes.data) ? coursesRes.data : [];
      const enrollments = Array.isArray(enrollmentsRes.data) ? enrollmentsRes.data : [];
      enrolledIds = new Set(enrollments.map((e) => e.course_id));

      loadingBox.classList.add('hidden');

      if (featuredCourses.length === 0) {
        emptyBox.classList.remove('hidden');
        return;
      }

      renderFeatured();
    } catch (err) {
      loadingBox.classList.add('hidden');
      errorText.textContent = err.message;
      errorBox.classList.remove('hidden');
    }
  }

  grid.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-action="enroll"]');
    if (!btn) return;

    const course = featuredCourses.find((c) => c.id === btn.dataset.id);
    if (!course) return;

    btn.disabled = true;
    btn.textContent = 'Enrolling...';

    try {
      await window.CourseApi.enrollCourse(getVisitorId(), course.id);
      enrolledIds.add(course.id);
      showToast(`Enrolled in "${course.course_name}"!`, 'success');
      renderFeatured();
      window.location.href = `./syllabus.html?id=${encodeURIComponent(course.id)}&enrolled=1`;
    } catch (err) {
      if (err.code === 'ALREADY_ENROLLED') {
        enrolledIds.add(course.id);
        showToast(`You are already enrolled in "${course.course_name}".`, 'success');
        renderFeatured();
        window.location.href = `./syllabus.html?id=${encodeURIComponent(course.id)}`;
      } else {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Enroll Course';
      }
    }
  });

  retryBtn.addEventListener('click', loadFeaturedCourses);

  initThemeToggle();
  window.AppUI.syncNavbarAuth();
  loadFeaturedCourses();
})();
