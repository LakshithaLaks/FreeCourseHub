const { getSupabaseClient } = require('../config/supabase');
const { AppError } = require('./errorHandler');

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * Middleware: requires a valid Supabase Auth JWT in `Authorization: Bearer <token>`.
 */
async function requireAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401, 'AUTH_REQUIRED'));
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data || !data.user) {
      return next(
        new AppError('Invalid or expired session. Please log in again.', 401, 'INVALID_TOKEN')
      );
    }

    req.user = data.user;
    req.accessToken = token;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Middleware: attaches `req.user` when a Bearer token is supplied; allows
 * unauthenticated requests to continue with `req.user = null`.
 */
async function optionalAuth(req, _res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      req.user = null;
      req.accessToken = null;
      return next();
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data || !data.user) {
      return next(
        new AppError('Invalid or expired session. Please log in again.', 401, 'INVALID_TOKEN')
      );
    }

    req.user = data.user;
    req.accessToken = token;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  requireAuth,
  optionalAuth,
};
