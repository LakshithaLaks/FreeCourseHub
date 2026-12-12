const { AppError } = require('./errorHandler');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function validateRequiredText(value, field, label, errors) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    errors.push({ field, message: `${label} is required and cannot be empty.` });
    return null;
  }
  return value.trim();
}

function validateOptionalUrl(value, field, label, errors) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    errors.push({ field, message: `${label} must be a valid URL string.` });
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (!isValidHttpUrl(trimmed)) {
    errors.push({
      field,
      message: `${label} must be a valid http:// or https:// URL.`,
    });
    return null;
  }
  return trimmed;
}

/**
 * Middleware factory: validates any `:param` route parameter as a UUID.
 */
function validateUuidParam(paramName = 'id', label = 'Resource') {
  return (req, _res, next) => {
    const val = req.params[paramName];
    if (!val || !UUID_REGEX.test(val)) {
      return next(
        new AppError(`Invalid ${label.toLowerCase()} ID format. Expected a valid UUID.`, 400, 'INVALID_ID', [
          { field: paramName, message: `${label} ID must be a valid UUID.` },
        ])
      );
    }
    return next();
  };
}

/**
 * Middleware: validates `:id` route parameter as a UUID.
 */
const validateCourseId = validateUuidParam('id', 'Course');

/**
 * Middleware: validates optional pagination query params (`page`, `limit`).
 */
function validateCourseQuery(req, _res, next) {
  const { page, limit } = req.query;
  const errors = [];

  let parsedPage = 1;
  if (page !== undefined && page !== '') {
    const num = Number(page);
    if (!Number.isInteger(num) || num < 1) {
      errors.push({ field: 'page', message: 'Page must be a positive whole number (>= 1).' });
    } else {
      parsedPage = num;
    }
  }

  let parsedLimit = 20;
  if (limit !== undefined && limit !== '') {
    const num = Number(limit);
    if (!Number.isInteger(num) || num < 1 || num > 100) {
      errors.push({ field: 'limit', message: 'Limit must be a whole number between 1 and 100.' });
    } else {
      parsedLimit = num;
    }
  }

  if (errors.length > 0) {
    return next(new AppError('Invalid query parameters.', 400, 'VALIDATION_ERROR', errors));
  }

  req.pagination = {
    page: parsedPage,
    limit: parsedLimit,
    from: (parsedPage - 1) * parsedLimit,
    to: (parsedPage - 1) * parsedLimit + parsedLimit - 1,
  };
  return next();
}

/**
 * Middleware: validates request body for creating or updating a FreeCourse Hub-owned course.
 */
function validateCoursePayload(req, _res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return next(new AppError('Request body must be a JSON object.', 400, 'INVALID_BODY'));
  }

  const errors = [];

  const course_name = validateRequiredText(body.course_name, 'course_name', 'Course name', errors);
  const domain = validateRequiredText(body.domain, 'domain', 'Domain', errors);

  let description = null;
  if (body.description !== undefined && body.description !== null) {
    if (typeof body.description !== 'string') {
      errors.push({ field: 'description', message: 'Description must be a text string.' });
    } else {
      description = body.description.trim() || null;
    }
  }

  const durationWeeks = body.duration_weeks;
  if (
    typeof durationWeeks !== 'number' ||
    !Number.isInteger(durationWeeks) ||
    durationWeeks < 3 ||
    durationWeeks > 8
  ) {
    errors.push({
      field: 'duration_weeks',
      message: 'Duration must be a whole number between 3 and 8 weeks.',
    });
  }

  if (typeof body.certificate_available !== 'boolean') {
    errors.push({
      field: 'certificate_available',
      message: 'Certificate availability must be a valid boolean (true or false).',
    });
  }

  const course_image = validateOptionalUrl(
    body.course_image,
    'course_image',
    'Course image URL',
    errors
  );

  if (errors.length > 0) {
    return next(new AppError('Validation failed. Please check your input fields.', 400, 'VALIDATION_ERROR', errors));
  }

  req.validatedCourse = {
    course_name,
    domain,
    description,
    duration_weeks: durationWeeks,
    certificate_available: body.certificate_available,
    course_image,
  };

  return next();
}

/**
 * Middleware: validates query parameter `visitor_id` when unauthenticated.
 */
function validateEnrollmentQuery(req, _res, next) {
  if (req.user) {
    return next();
  }
  const { visitor_id } = req.query;
  if (typeof visitor_id !== 'string' || visitor_id.trim().length === 0) {
    return next(
      new AppError('Visitor ID or login is required to fetch enrollments.', 400, 'VALIDATION_ERROR', [
        { field: 'visitor_id', message: 'Query parameter visitor_id is required when logged out.' },
      ])
    );
  }
  req.visitorId = visitor_id.trim();
  return next();
}

/**
 * Middleware: validates request body for POST /api/enrollments.
 */
function validateEnrollmentPayload(req, _res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return next(new AppError('Request body must be a JSON object.', 400, 'INVALID_BODY'));
  }

  const errors = [];
  let visitor_id = null;
  if (!req.user) {
    visitor_id = validateRequiredText(body.visitor_id, 'visitor_id', 'Visitor ID', errors);
  } else if (typeof body.visitor_id === 'string' && body.visitor_id.trim().length > 0) {
    visitor_id = body.visitor_id.trim();
  }

  if (typeof body.course_id !== 'string' || !UUID_REGEX.test(body.course_id.trim())) {
    errors.push({ field: 'course_id', message: 'Course ID must be a valid UUID.' });
  }

  if (errors.length > 0) {
    return next(new AppError('Validation failed. Please check enrollment fields.', 400, 'VALIDATION_ERROR', errors));
  }

  req.validatedEnrollment = {
    visitor_id,
    course_id: body.course_id.trim(),
  };
  return next();
}

module.exports = {
  validateUuidParam,
  validateCourseId,
  validateCourseQuery,
  validateCoursePayload,
  validateEnrollmentQuery,
  validateEnrollmentPayload,
};
