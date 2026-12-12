(() => {
  const { escapeHtml, initThemeToggle, syncNavbarAuth, redirectIfAuthenticated } = window.AppUI;

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const errorBox = document.getElementById('auth-error');
  const errorText = document.getElementById('auth-error-text');
  const successBox = document.getElementById('auth-success');

  function showError(message, details = []) {
    if (successBox) successBox.classList.add('hidden');
    if (!errorBox || !errorText) return;
    errorBox.classList.remove('hidden');
    if (details.length > 0) {
      const items = details.map((d) => `<li>${escapeHtml(d)}</li>`).join('');
      errorText.innerHTML = `<strong>${escapeHtml(message)}</strong><ul>${items}</ul>`;
    } else {
      errorText.innerHTML = `<strong>${escapeHtml(message)}</strong>`;
    }
  }

  function showSuccess(message) {
    if (errorBox) errorBox.classList.add('hidden');
    if (!successBox) return;
    successBox.textContent = message;
    successBox.classList.remove('hidden');
  }

  const urlParams = new URLSearchParams(window.location.search);
  const pendingEnrollId = urlParams.get('enroll');

  // Preserve ?enroll=<courseId> when switching between Login and Sign Up pages
  if (pendingEnrollId) {
    document.querySelectorAll('a[href="./signup.html"], a[href="./login.html"]').forEach((link) => {
      const u = new URL(link.getAttribute('href'), window.location.href);
      u.searchParams.set('enroll', pendingEnrollId);
      link.setAttribute('href', `${u.pathname.split('/').pop()}${u.search}`);
    });
  }

  async function finishPostAuthNavigation() {
    if (pendingEnrollId) {
      try {
        await window.CourseApi.enrollCourse(pendingEnrollId);
      } catch (err) {
        if (err.code !== 'ALREADY_ENROLLED') {
          window.location.href = `./courses.html`;
          return;
        }
      }
      window.location.href = `./course-dashboard.html?courseId=${encodeURIComponent(pendingEnrollId)}`;
      return;
    }

    const rawRedirect = urlParams.get('redirect');
    if (rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')) {
      window.location.href = `.${rawRedirect}`;
      return;
    }
    window.location.href = './dashboard.html';
  }

  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    if (!pendingEnrollId) {
      redirectIfAuthenticated();
    }
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox?.classList.add('hidden');

      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;
      const submitBtn = document.getElementById('login-submit-btn');

      const errs = [];
      if (!email || !EMAIL_REGEX.test(email)) errs.push('Please enter a valid email address.');
      if (!password) errs.push('Password is required.');
      if (errs.length > 0) {
        showError('Please fix the following errors:', errs);
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Logging in...';

      try {
        await window.CourseApi.login({ email, password });
        await finishPostAuthNavigation();
      } catch (err) {
        const details = Array.isArray(err.details) ? err.details.map((d) => d.message) : [];
        showError(err.message, details);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Login';
      }
    });
  }

  const signupForm = document.getElementById('signup-form');
  if (signupForm) {
    if (!pendingEnrollId) {
      redirectIfAuthenticated();
    }
    signupForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox?.classList.add('hidden');

      const full_name = document.getElementById('signup-name').value.trim();
      const email = document.getElementById('signup-email').value.trim();
      const password = document.getElementById('signup-password').value;
      const confirm = document.getElementById('signup-confirm').value;
      const submitBtn = document.getElementById('signup-submit-btn');

      const errs = [];
      if (full_name.length < 2) errs.push('Full name must be at least 2 characters.');
      if (!email || !EMAIL_REGEX.test(email)) errs.push('Please enter a valid email address.');
      if (password.length < 6) errs.push('Password must be at least 6 characters long.');
      if (password !== confirm) errs.push('Passwords do not match.');
      if (errs.length > 0) {
        showError('Please fix the following errors:', errs);
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account...';

      try {
        await window.CourseApi.signup({ full_name, email, password });
        await finishPostAuthNavigation();
      } catch (err) {
        const details = Array.isArray(err.details) ? err.details.map((d) => d.message) : [];
        showError(err.message, details);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign Up';
      }
    });
  }

  const forgotForm = document.getElementById('forgot-form');
  const resetForm = document.getElementById('reset-form');
  if (forgotForm && resetForm) {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const recoveryToken = hashParams.get('access_token');
    const recoveryType = hashParams.get('type');

    if (recoveryToken && recoveryType === 'recovery') {
      forgotForm.classList.add('hidden');
      resetForm.classList.remove('hidden');
      document.getElementById('recovery-heading').textContent = 'Set New Password';
      document.getElementById('recovery-subtitle').textContent =
        'Enter your new password below to complete account recovery.';

      resetForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        errorBox?.classList.add('hidden');

        const new_password = document.getElementById('reset-password').value;
        const confirm = document.getElementById('reset-confirm').value;
        const submitBtn = document.getElementById('reset-submit-btn');

        const errs = [];
        if (new_password.length < 6) errs.push('New password must be at least 6 characters long.');
        if (new_password !== confirm) errs.push('Passwords do not match.');
        if (errs.length > 0) {
          showError('Please fix the following errors:', errs);
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Updating password...';

        try {
          const res = await window.CourseApi.resetPassword({
            access_token: recoveryToken,
            new_password,
          });
          showSuccess(res.message || 'Password updated! Redirecting to login...');
          resetForm.reset();
          setTimeout(() => {
            window.location.href = './login.html';
          }, 1500);
        } catch (err) {
          showError(err.message);
          submitBtn.disabled = false;
          submitBtn.textContent = 'Update Password';
        }
      });
    } else {
      forgotForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        errorBox?.classList.add('hidden');

        const email = document.getElementById('forgot-email').value.trim();
        const submitBtn = document.getElementById('forgot-submit-btn');

        if (!email || !EMAIL_REGEX.test(email)) {
          showError('Please enter a valid email address.');
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';

        try {
          const res = await window.CourseApi.forgotPassword(email);
          showSuccess(
            res.message || 'If an account exists for this email, a reset link has been sent.'
          );
          forgotForm.reset();
        } catch (err) {
          showError(err.message);
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Send Reset Link';
        }
      });
    }
  }

  initThemeToggle();
  syncNavbarAuth();
})();
