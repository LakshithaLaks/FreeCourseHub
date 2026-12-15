const { AppError } = require('./errorHandler');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_LEARNING_STATUSES = ['Active Learner', 'Completed Goal', 'Taking a Break'];

function ensureObjectBody(req, next) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    next(new AppError('Request body must be a JSON object.', 400, 'INVALID_BODY'));
    return false;
  }
  return true;
}

function validateEmailField(value, errors) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    errors.push({ field: 'email', message: 'Email address is required.' });
    return null;
  }
  const normalized = value.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    errors.push({ field: 'email', message: 'Please enter a valid email address.' });
    return null;
  }
  return normalized;
}

function validateStrongPassword(password, fieldName, label, errors) {
  if (typeof password !== 'string' || password.length === 0) {
    errors.push({ field: fieldName, message: `${label} is required.` });
    return;
  }
  const missing = [];
  if (password.length < 8) missing.push('at least 8 characters');
  if (!/[A-Z]/.test(password)) missing.push('an uppercase letter');
  if (!/[a-z]/.test(password)) missing.push('a lowercase letter');
  if (!/[0-9]/.test(password)) missing.push('a number');
  if (!/[^A-Za-z0-9]/.test(password)) missing.push('a special character');

  if (missing.length > 0) {
    errors.push({
      field: fieldName,
      message: `${label} must include ${missing.join(', ')}.`,
    });
  }
}

function validateSignupPayload(req, _res, next) {
  if (!ensureObjectBody(req, next)) return;
  const { full_name, email, password } = req.body;
  const errors = [];

  let cleanName = null;
  if (typeof full_name !== 'string' || full_name.trim().length < 2) {
    errors.push({ field: 'full_name', message: 'Full name must be at least 2 characters.' });
  } else {
    cleanName = full_name.trim();
  }

  const cleanEmail = validateEmailField(email, errors);

  validateStrongPassword(password, 'password', 'Password', errors);

  if (errors.length > 0) {
    return next(new AppError('Validation failed. Please check your signup details.', 400, 'VALIDATION_ERROR', errors));
  }

  req.validatedSignup = { full_name: cleanName, email: cleanEmail, password };
  return next();
}

function validateLoginPayload(req, _res, next) {
  if (!ensureObjectBody(req, next)) return;
  const { email, password } = req.body;
  const errors = [];

  const cleanEmail = validateEmailField(email, errors);
  if (typeof password !== 'string' || password.length === 0) {
    errors.push({ field: 'password', message: 'Password is required.' });
  }

  if (errors.length > 0) {
    return next(new AppError('Validation failed. Please check your login credentials.', 400, 'VALIDATION_ERROR', errors));
  }

  req.validatedLogin = { email: cleanEmail, password };
  return next();
}

function validateForgotPasswordPayload(req, _res, next) {
  if (!ensureObjectBody(req, next)) return;
  const errors = [];
  const cleanEmail = validateEmailField(req.body.email, errors);

  if (errors.length > 0) {
    return next(new AppError('Please provide a valid email address.', 400, 'VALIDATION_ERROR', errors));
  }

  req.validatedEmail = cleanEmail;
  return next();
}

function validateResetPasswordPayload(req, _res, next) {
  if (!ensureObjectBody(req, next)) return;
  const { access_token, new_password } = req.body;
  const errors = [];

  if (typeof access_token !== 'string' || access_token.trim().length === 0) {
    errors.push({ field: 'access_token', message: 'Recovery token is required.' });
  }
  validateStrongPassword(new_password, 'new_password', 'New password', errors);

  if (errors.length > 0) {
    return next(new AppError('Validation failed. Please check your password reset input.', 400, 'VALIDATION_ERROR', errors));
  }

  req.validatedReset = {
    access_token: access_token.trim(),
    new_password,
  };
  return next();
}

function validateRefreshPayload(req, _res, next) {
  if (!ensureObjectBody(req, next)) return;
  const { refresh_token } = req.body;
  if (typeof refresh_token !== 'string' || refresh_token.trim().length === 0) {
    return next(
      new AppError('Refresh token is required.', 400, 'VALIDATION_ERROR', [
        { field: 'refresh_token', message: 'refresh_token is required.' },
      ])
    );
  }
  req.refreshToken = refresh_token.trim();
  return next();
}

function validateProfileUpdatePayload(req, _res, next) {
  if (!ensureObjectBody(req, next)) return;
  const { full_name, learning_status } = req.body;
  const errors = [];

  let cleanName = null;
  if (typeof full_name !== 'string' || full_name.trim().length < 2) {
    errors.push({ field: 'full_name', message: 'Full name must be at least 2 characters.' });
  } else {
    cleanName = full_name.trim();
  }

  let cleanStatus = undefined;
  if (learning_status !== undefined) {
    if (typeof learning_status !== 'string' || !ALLOWED_LEARNING_STATUSES.includes(learning_status.trim())) {
      errors.push({
        field: 'learning_status',
        message: `Learning status must be one of: ${ALLOWED_LEARNING_STATUSES.join(', ')}.`,
      });
    } else {
      cleanStatus = learning_status.trim();
    }
  }

  if (errors.length > 0) {
    return next(new AppError('Validation failed. Please check your profile fields.', 400, 'VALIDATION_ERROR', errors));
  }

  req.validatedProfile = { full_name: cleanName };
  if (cleanStatus !== undefined) {
    req.validatedProfile.learning_status = cleanStatus;
  }
  return next();
}

function validateModuleTogglePayload(req, _res, next) {
  if (!ensureObjectBody(req, next)) return;
  if (typeof req.body.completed !== 'boolean') {
    return next(
      new AppError('Validation failed.', 400, 'VALIDATION_ERROR', [
        { field: 'completed', message: 'completed must be a boolean (true or false).' },
      ])
    );
  }
  req.moduleCompleted = req.body.completed;
  return next();
}

function validateAssignmentPayload(req, _res, next) {
  if (!ensureObjectBody(req, next)) return;
  const weekNumber = req.body.week_number;
  if (typeof weekNumber !== 'number' || !Number.isInteger(weekNumber) || weekNumber < 1) {
    return next(
      new AppError('Validation failed.', 400, 'VALIDATION_ERROR', [
        { field: 'week_number', message: 'week_number must be a positive whole number.' },
      ])
    );
  }
  req.validatedAssignment = { week_number: weekNumber };
  return next();
}

function validateAssessmentPayload(req, _res, next) {
  if (!ensureObjectBody(req, next)) return;
  const { week_number, score, max_score, title } = req.body;
  const errors = [];

  if (typeof week_number !== 'number' || !Number.isInteger(week_number) || week_number < 1) {
    errors.push({ field: 'week_number', message: 'week_number must be a positive whole number.' });
  }

  const maxScore = max_score === undefined ? 100 : max_score;
  if (typeof maxScore !== 'number' || !Number.isFinite(maxScore) || maxScore <= 0) {
    errors.push({ field: 'max_score', message: 'max_score must be a positive number.' });
  }

  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > maxScore) {
    errors.push({
      field: 'score',
      message: `score must be a number between 0 and ${typeof maxScore === 'number' ? maxScore : 100}.`,
    });
  }

  if (errors.length > 0) {
    return next(new AppError('Validation failed.', 400, 'VALIDATION_ERROR', errors));
  }

  req.validatedAssessment = {
    week_number,
    score: Math.round(score),
    max_score: Math.round(maxScore),
    title: typeof title === 'string' && title.trim() ? title.trim() : `Week ${week_number} Assessment`,
  };
  return next();
}

module.exports = {
  ALLOWED_LEARNING_STATUSES,
  validateSignupPayload,
  validateLoginPayload,
  validateForgotPasswordPayload,
  validateResetPasswordPayload,
  validateRefreshPayload,
  validateProfileUpdatePayload,
  validateModuleTogglePayload,
  validateAssignmentPayload,
  validateAssessmentPayload,
};
