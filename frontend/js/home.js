(() => {
  const { isLoggedIn, renderCourseCardHtml, handleCourseEnrollClick, initThemeToggle, syncNavbarAuth } =
    window.AppUI;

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
      const coursesRes = await window.CourseApi.getAllCourses({ page: 1, limit: 3 });
      featuredCourses = Array.isArray(coursesRes.data) ? coursesRes.data : [];

      if (isLoggedIn()) {
        try {
          const enRes = await window.CourseApi.getEnrollments();
          enrolledIds = new Set((enRes.data || []).map((e) => e.course_id));
        } catch {
          enrolledIds = new Set();
        }
      } else {
        enrolledIds = new Set();
      }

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
    await handleCourseEnrollClick(course, btn);
  });

  retryBtn.addEventListener('click', loadFeaturedCourses);

  initThemeToggle();
  syncNavbarAuth();
  loadFeaturedCourses();
})();
