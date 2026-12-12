const { getSupabaseClient, createAuthClient } = require('../config/supabase');
const { config } = require('../config/env');
const { AppError } = require('../middleware/errorHandler');

const PROFILES_TABLE = 'profiles';

/**
 * Ensures a `profiles` row exists for an authenticated Supabase Auth user.
 */
async function ensureProfileRow(supabase, user, fallbackName = null) {
  const { data: existing, error: fetchError } = await supabase
    .from(PROFILES_TABLE)
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (fetchError) {
    throw fetchError;
  }

  if (existing) {
    return existing;
  }

  const derivedName =
    fallbackName ||
    user.user_metadata?.full_name ||
    (user.email ? user.email.split('@')[0] : 'Student');

  const { data: created, error: insertError } = await supabase
    .from(PROFILES_TABLE)
    .insert([
      {
        id: user.id,
        full_name: derivedName,
        email: user.email,
      },
    ])
    .select('*')
    .single();

  if (insertError) {
    throw insertError;
  }

  return created;
}

function formatSession(session) {
  if (!session) return null;
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    token_type: session.token_type || 'bearer',
  };
}

/**
 * POST /api/auth/signup
 * Registers a new student in Supabase Auth, ensures their profile exists, and signs them in.
 */
async function signup(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const authClient = createAuthClient();
    const { full_name, email, password } = req.validatedSignup;

    const { data: createdData, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name },
    });

    if (createError) {
      const msg = (createError.message || '').toLowerCase();
      if (msg.includes('already') || msg.includes('exists') || createError.code === 'email_exists') {
        return next(new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS'));
      }
      return next(new AppError(createError.message || 'Unable to register user.', 400, 'SIGNUP_FAILED'));
    }

    const user = createdData.user;
    const profile = await ensureProfileRow(supabase, user, full_name);

    const { data: loginData, error: loginError } = await authClient.auth.signInWithPassword({
      email,
      password,
    });

    if (loginError || !loginData?.session) {
      return next(new AppError('Account created, but unable to start session.', 500, 'SESSION_ERROR'));
    }

    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data: {
        user: {
          id: user.id,
          email: user.email,
          created_at: user.created_at,
        },
        profile,
        session: formatSession(loginData.session),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/login
 * Authenticates a student via email and password using Supabase Auth.
 */
async function login(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const authClient = createAuthClient();
    const { email, password } = req.validatedLogin;

    const { data, error } = await authClient.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.user || !data?.session) {
      return next(new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS'));
    }

    const profile = await ensureProfileRow(supabase, data.user);

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: {
        user: {
          id: data.user.id,
          email: data.user.email,
          created_at: data.user.created_at,
        },
        profile,
        session: formatSession(data.session),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/logout
 * Revokes the current user's Supabase Auth session.
 */
async function logout(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    if (req.accessToken) {
      await supabase.auth.admin.signOut(req.accessToken).catch(() => {});
    }
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/forgot-password
 * Sends a Supabase password recovery email to the user.
 */
async function forgotPassword(req, res, next) {
  try {
    const authClient = createAuthClient();
    const email = req.validatedEmail;
    const redirectTo = `${config.frontendUrl}/forgot-password.html`;

    const { error } = await authClient.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (error) {
      if (error.status === 429) {
        return next(
          new AppError(
            'Too many password reset requests. Please wait a minute and try again.',
            429,
            'RATE_LIMITED'
          )
        );
      }
      return next(new AppError(error.message || 'Unable to process password reset request.', 400, 'RESET_EMAIL_FAILED'));
    }

    return res.status(200).json({
      success: true,
      message: 'If an account exists for that email address, a password reset link has been sent.',
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/reset-password
 * Updates a student's password using a verified Supabase recovery access token.
 */
async function resetPassword(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { access_token, new_password } = req.validatedReset;

    const { data: userData, error: userError } = await supabase.auth.getUser(access_token);
    if (userError || !userData?.user) {
      return next(new AppError('Invalid or expired password reset token.', 401, 'INVALID_RESET_TOKEN'));
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(userData.user.id, {
      password: new_password,
    });

    if (updateError) {
      return next(new AppError(updateError.message || 'Failed to update password.', 400, 'RESET_FAILED'));
    }

    return res.status(200).json({
      success: true,
      message: 'Password has been reset successfully. You can now log in.',
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/refresh
 * Refreshes an expired access token using a valid Supabase refresh token.
 */
async function refreshSession(req, res, next) {
  try {
    const authClient = createAuthClient();
    const { data, error } = await authClient.auth.refreshSession({
      refresh_token: req.refreshToken,
    });

    if (error || !data?.session || !data?.user) {
      return next(new AppError('Session expired. Please log in again.', 401, 'REFRESH_FAILED'));
    }

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: data.user.id,
          email: data.user.email,
          created_at: data.user.created_at,
        },
        session: formatSession(data.session),
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/auth/me
 * Returns the authenticated student and their profile.
 */
async function getCurrentUser(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const profile = await ensureProfileRow(supabase, req.user);

    return res.status(200).json({
      success: true,
      data: {
        user: {
          id: req.user.id,
          email: req.user.email,
          created_at: req.user.created_at,
        },
        profile,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  ensureProfileRow,
  signup,
  login,
  logout,
  forgotPassword,
  resetPassword,
  refreshSession,
  getCurrentUser,
};
