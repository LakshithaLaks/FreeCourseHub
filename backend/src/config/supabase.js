const { createClient } = require('@supabase/supabase-js');
const { config, isSupabaseConfigured } = require('./env');

let supabaseClient = null;

const CLIENT_OPTIONS = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};

if (isSupabaseConfigured()) {
  supabaseClient = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, CLIENT_OPTIONS);
}

function ensureConfigured() {
  if (!isSupabaseConfigured()) {
    const error = new Error(
      'Database connection is not configured. Set valid SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY values in backend/.env.'
    );
    error.statusCode = 500;
    error.code = 'SUPABASE_NOT_CONFIGURED';
    throw error;
  }
}

/**
 * Returns the singleton server-side Supabase client (for DB & auth.admin operations).
 */
function getSupabaseClient() {
  ensureConfigured();
  return supabaseClient;
}

/**
 * Creates an isolated per-request Supabase client for user-session auth actions
 * (signInWithPassword, refreshSession, resetPasswordForEmail) so the shared
 * admin client's Authorization header is never overwritten by a user JWT.
 */
function createAuthClient() {
  ensureConfigured();
  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, CLIENT_OPTIONS);
}

module.exports = {
  getSupabaseClient,
  createAuthClient,
  isSupabaseConfigured,
};
