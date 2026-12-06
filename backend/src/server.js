const app = require('./app');
const { config, isSupabaseConfigured } = require('./config/env');

const server = app.listen(config.port, () => {
  console.log(`FreeCourse Hub API running at http://localhost:${config.port}`);
  if (!isSupabaseConfigured()) {
    console.warn(
      '[WARNING] Supabase credentials are not configured yet. Copy backend/.env.example to backend/.env and add your SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }
});

module.exports = server;
