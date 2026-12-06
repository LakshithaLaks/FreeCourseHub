const { createClient } = require('@supabase/supabase-js');
const { config, isSupabaseConfigured } = require('./env');

let supabaseClient = null;

if (isSupabaseConfigured()) {
  supabaseClient = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Returns the initialized Supabase client or throws a structured 500 error
 * if environment credentials have not been configured yet.
 */
function getSupabaseClient() {
  if (!supabaseClient) {
    const error = new Error(
      'Database connection is not configured. Set valid SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY values in backend/.env.'
    );
    error.statusCode = 500;
    error.code = 'SUPABASE_NOT_CONFIGURED';
    throw error;
  }
  return supabaseClient;
}

module.exports = {
  getSupabaseClient,
  isSupabaseConfigured,
};
