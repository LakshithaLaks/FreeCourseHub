const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').trim().replace(/\/$/, ''),
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseServiceRoleKey: (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
};

/**
 * Checks whether Supabase credentials look configured (non-empty and non-placeholder).
 * @returns {boolean}
 */
function isSupabaseConfigured() {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    return false;
  }
  const hasPlaceholderUrl = config.supabaseUrl.includes('your-project-id');
  const hasPlaceholderKey = config.supabaseServiceRoleKey.includes('your-supabase-service-role-key');
  if (hasPlaceholderUrl || hasPlaceholderKey) {
    return false;
  }
  try {
    const parsed = new URL(config.supabaseUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

module.exports = {
  config,
  isSupabaseConfigured,
};
