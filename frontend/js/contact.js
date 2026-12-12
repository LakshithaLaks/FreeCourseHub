(() => {
  const { escapeHtml, initThemeToggle } = window.AppUI;

  const form = document.getElementById('contact-form');
  const nameInput = document.getElementById('contact-name');
  const emailInput = document.getElementById('contact-email');
  const messageInput = document.getElementById('contact-message');
  const errorBox = document.getElementById('contact-error');
  const errorText = document.getElementById('contact-error-text');
  const successBox = document.getElementById('contact-success');

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function showError(message, details = []) {
    successBox.classList.add('hidden');
    errorBox.classList.remove('hidden');
    if (details.length > 0) {
      const items = details.map((d) => `<li>${escapeHtml(d)}</li>`).join('');
      errorText.innerHTML = `<strong>${escapeHtml(message)}</strong><ul>${items}</ul>`;
    } else {
      errorText.innerHTML = `<strong>${escapeHtml(message)}</strong>`;
    }
  }

  function showSuccess(message) {
    errorBox.classList.add('hidden');
    successBox.textContent = message;
    successBox.classList.remove('hidden');
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const message = messageInput.value.trim();

    const validationErrors = [];
    if (!name) validationErrors.push('Name is required.');
    if (!email || !EMAIL_REGEX.test(email)) validationErrors.push('Please enter a valid email address.');
    if (!message || message.length < 5) {
      validationErrors.push('Message must be at least 5 characters long.');
    }

    if (validationErrors.length > 0) {
      showError('Please fix the following errors:', validationErrors);
      return;
    }

    showSuccess(`Thank you, ${name}! Your message has been received.`);
    form.reset();
  });

  initThemeToggle();
  window.AppUI.syncNavbarAuth();
})();
