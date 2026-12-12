class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/**
 * Handles requests to undefined API routes.
 */
function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
}

/**
 * Maps Supabase / PostgreSQL / network errors to clean HTTP status codes and messages.
 */
function normalizeDatabaseError(err) {
  if (!err || typeof err !== 'object') {
    return null;
  }

  const rawMsg = typeof err.message === 'string' ? err.message : '';
  if (rawMsg.includes('fetch failed') || rawMsg.includes('ENOTFOUND') || rawMsg.includes('ECONNREFUSED')) {
    return new AppError(
      'Unable to connect to the Supabase database. Check your network connection and SUPABASE_URL.',
      503,
      'DATABASE_CONNECTION_ERROR'
    );
  }

  if (err.code === 'PGRST116') {
    return new AppError('Requested record was not found.', 404, 'RECORD_NOT_FOUND');
  }

  if (err.code === '22P02') {
    return new AppError('Invalid input format for database query.', 400, 'INVALID_INPUT');
  }

  if (err.code === '23505') {
    return new AppError(
      'A duplicate record already exists for this resource.',
      409,
      'DUPLICATE_RECORD'
    );
  }

  if (err.code === '23503') {
    return new AppError('Referenced course record does not exist.', 404, 'COURSE_NOT_FOUND');
  }

  if (err.code === '23514' || err.code === '23502') {
    return new AppError(err.message || 'Database constraint validation failed.', 400, 'CONSTRAINT_VIOLATION');
  }

  if (err.code === '42P01' || err.code === 'PGRST205') {
    return new AppError(
      'Required database table was not found. Run backend/sql/task5_lms_complete.sql in your Supabase SQL Editor.',
      500,
      'TABLE_NOT_FOUND'
    );
  }

  if (err.code === '42703' || err.code === 'PGRST204') {
    return new AppError(
      'Required database column was not found. Run backend/sql/task5_lms_complete.sql in your Supabase SQL Editor.',
      500,
      'COLUMN_NOT_FOUND'
    );
  }

  return null;
}

/**
 * Centralized Express error-handling middleware.
 */
function errorHandler(err, req, res, _next) {
  if (err && err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Uploaded file exceeds the 5 MB size limit.',
          code: 'FILE_TOO_LARGE',
        },
      });
    }
    return res.status(400).json({
      success: false,
      error: {
        message: err.message || 'File upload failed.',
        code: 'UPLOAD_ERROR',
      },
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      error: {
        message: 'Invalid JSON request body.',
        code: 'INVALID_JSON',
      },
    });
  }

  const normalizedDbError = normalizeDatabaseError(err);
  const resolvedError = normalizedDbError || err;

  const statusCode = resolvedError.statusCode || 500;
  const code = resolvedError.code || (statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR');
  const message =
    statusCode >= 500 && !(resolvedError instanceof AppError) && !resolvedError.code
      ? 'An unexpected internal server error occurred.'
      : resolvedError.message || 'An error occurred.';

  if (statusCode >= 500) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err.message || err);
  }

  const payload = {
    success: false,
    error: {
      message,
      code,
    },
  };

  if (Array.isArray(resolvedError.details) && resolvedError.details.length > 0) {
    payload.error.details = resolvedError.details;
  }

  return res.status(statusCode).json(payload);
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};
