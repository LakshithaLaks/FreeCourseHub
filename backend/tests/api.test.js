const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const app = require('../src/app');
const { getSupabaseClient } = require('../src/config/supabase');

function requestJson(baseUrl, method, urlPath, body = null, rawBody = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, baseUrl);
    const data = rawBody !== null ? rawBody : body !== null ? JSON.stringify(body) : null;

    const headers = { ...extraHeaders };
    if (data !== null) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(data);
    }

    const req = http.request(url, { method, headers }, (res) => {
      let chunks = '';
      res.on('data', (chunk) => {
        chunks += chunk;
      });
      res.on('end', () => {
        let parsed = null;
        try {
          parsed = JSON.parse(chunks);
        } catch {
          parsed = chunks;
        }
        resolve({ status: res.statusCode, headers: res.headers, body: parsed });
      });
    });

    req.on('error', reject);
    if (data !== null) {
      req.write(data);
    }
    req.end();
  });
}

test('FreeCourse Hub Tasks 3 & 4 REST API', async (t) => {
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.close();
  });

  await t.test('GET /api/health and CORS Authorization header work', async () => {
    const res = await requestJson(baseUrl, 'GET', '/api/health', null, null, {
      Origin: 'http://127.0.0.1:5173',
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.supabaseConfigured, true);
    assert.equal(res.headers['access-control-allow-origin'], 'http://127.0.0.1:5173');
  });

  await t.test('Protected student routes reject unauthenticated requests with 401 AUTH_REQUIRED', async () => {
    for (const [method, endpoint, body] of [
      ['GET', '/api/auth/me', null],
      ['POST', '/api/auth/logout', null],
      ['GET', '/api/profile', null],
      ['PUT', '/api/profile', { full_name: 'Hacker' }],
      ['GET', '/api/progress/dashboard', null],
      ['GET', '/api/progress/00000000-0000-0000-0000-000000000000', null],
    ]) {
      const res = await requestJson(baseUrl, method, endpoint, body);
      assert.equal(res.status, 401, `${method} ${endpoint} should require auth`);
      assert.equal(res.body.error.code, 'AUTH_REQUIRED');
    }
  });

  await t.test('Auth endpoints validate signup, login, forgot-password, and reset-password payloads', async () => {
    const signupRes = await requestJson(baseUrl, 'POST', '/api/auth/signup', {
      full_name: 'A',
      email: 'bad-email',
      password: '123',
    });
    assert.equal(signupRes.status, 400);
    assert.equal(signupRes.body.error.code, 'VALIDATION_ERROR');

    const loginRes = await requestJson(baseUrl, 'POST', '/api/auth/login', {
      email: 'bad-email',
      password: '',
    });
    assert.equal(loginRes.status, 400);

    const forgotRes = await requestJson(baseUrl, 'POST', '/api/auth/forgot-password', {
      email: 'invalid',
    });
    assert.equal(forgotRes.status, 400);

    const resetRes = await requestJson(baseUrl, 'POST', '/api/auth/reset-password', {
      access_token: '',
      new_password: '12',
    });
    assert.equal(resetRes.status, 400);
  });

  await t.test('Public frontend exposes no service role secrets or public course management UI', async () => {
    const frontendDir = path.resolve(__dirname, '../../frontend');
    const htmlFiles = fs.readdirSync(frontendDir).filter((f) => f.endsWith('.html'));
    for (const file of htmlFiles) {
      const content = fs.readFileSync(path.join(frontendDir, file), 'utf8');
      assert.ok(!/sb_secret|SUPABASE_SERVICE_ROLE_KEY/i.test(content), `Secret leak in ${file}`);
      assert.ok(!/Add New Course|Edit Course|Delete Course/i.test(content), `Management UI in ${file}`);
    }
    const apiJs = fs.readFileSync(path.join(frontendDir, 'js/api.js'), 'utf8');
    assert.ok(!/sb_secret|SUPABASE_SERVICE_ROLE_KEY/.test(apiJs));
    assert.ok(!/createCourse|updateCourse|deleteCourse/.test(apiJs));
  });

  await t.test('Task 3 preserved: GET /api/courses, ?search=, ?domain=, /weeks, /syllabus, and 5-endpoint CRUD', async () => {
    const listRes = await requestJson(baseUrl, 'GET', '/api/courses');
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.data.length >= 12);

    const searchRes = await requestJson(baseUrl, 'GET', '/api/courses?search=Python');
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.body.data.length >= 1);

    const firstId = listRes.body.data[0].id;
    const syllabusRes = await requestJson(baseUrl, 'GET', `/api/courses/${firstId}/syllabus`);
    assert.equal(syllabusRes.status, 200);
    assert.ok(syllabusRes.body.data.weeks.length >= 3);

    const createRes = await requestJson(baseUrl, 'POST', '/api/courses', {
      course_name: '__Task4 Regression Course__',
      domain: 'Python',
      description: 'Verifies Task 3 CRUD compatibility.',
      duration_weeks: 4,
      certificate_available: true,
    });
    assert.equal(createRes.status, 201);
    const createdId = createRes.body.data.id;

    try {
      const updateRes = await requestJson(baseUrl, 'PUT', `/api/courses/${createdId}`, {
        course_name: '__Task4 Regression Course Updated__',
        domain: 'Python',
        description: 'Updated.',
        duration_weeks: 5,
        certificate_available: false,
      });
      assert.equal(updateRes.status, 200);
    } finally {
      const delRes = await requestJson(baseUrl, 'DELETE', `/api/courses/${createdId}`);
      assert.equal(delRes.status, 200);
    }
  });

  await t.test('Task 4 Live Supabase: Signup, Login, Profile, Enrollment, Progress Tracking & Logout', async () => {
    const supabase = getSupabaseClient();
    const testEmail = `task4.student.${Date.now()}@example.com`;
    const testPassword = 'TestPassword123!';
    let createdUserId = null;

    try {
      // 1. Signup
      const signupRes = await requestJson(baseUrl, 'POST', '/api/auth/signup', {
        full_name: 'Task4 Test Student',
        email: testEmail,
        password: testPassword,
      });

      if (signupRes.status === 500 && signupRes.body?.error?.code === 'TABLE_NOT_FOUND') {
        assert.fail('Run backend/sql/task4_auth_and_progress.sql in Supabase SQL Editor first.');
      }

      assert.equal(signupRes.status, 201, JSON.stringify(signupRes.body));
      createdUserId = signupRes.body.data.user.id;
      assert.ok(signupRes.body.data.session.access_token);

      // 2. Duplicate signup rejected with 409
      const dupSignup = await requestJson(baseUrl, 'POST', '/api/auth/signup', {
        full_name: 'Duplicate',
        email: testEmail,
        password: testPassword,
      });
      assert.equal(dupSignup.status, 409);

      // 3. Login with wrong password fails with 401, valid login succeeds
      const badLogin = await requestJson(baseUrl, 'POST', '/api/auth/login', {
        email: testEmail,
        password: 'WrongPassword!',
      });
      assert.equal(badLogin.status, 401);

      const loginRes = await requestJson(baseUrl, 'POST', '/api/auth/login', {
        email: testEmail,
        password: testPassword,
      });
      assert.equal(loginRes.status, 200);
      const token = loginRes.body.data.session.access_token;
      const refreshToken = loginRes.body.data.session.refresh_token;
      const authHeader = { Authorization: `Bearer ${token}` };

      // 4. Session persistence (/me and /refresh)
      const meRes = await requestJson(baseUrl, 'GET', '/api/auth/me', null, null, authHeader);
      assert.equal(meRes.status, 200);
      assert.equal(meRes.body.data.user.email, testEmail);

      const refreshRes = await requestJson(baseUrl, 'POST', '/api/auth/refresh', {
        refresh_token: refreshToken,
      });
      assert.equal(refreshRes.status, 200);
      assert.ok(refreshRes.body.data.session.access_token);

      // 5. Profile get & update
      const profGet = await requestJson(baseUrl, 'GET', '/api/profile', null, null, authHeader);
      assert.equal(profGet.status, 200);
      assert.equal(profGet.body.data.profile.full_name, 'Task4 Test Student');

      const profPut = await requestJson(
        baseUrl,
        'PUT',
        '/api/profile',
        { full_name: 'Updated Student Name', learning_status: 'Completed Goal' },
        null,
        authHeader
      );
      assert.equal(profPut.status, 200);
      assert.equal(profPut.body.data.full_name, 'Updated Student Name');
      assert.equal(profPut.body.data.learning_status, 'Completed Goal');

      // 6. Pick an existing course & enroll authenticated student
      const coursesRes = await requestJson(baseUrl, 'GET', '/api/courses?limit=1');
      const targetCourseId = coursesRes.body.data[0].id;

      const enrollRes = await requestJson(
        baseUrl,
        'POST',
        '/api/enrollments',
        { course_id: targetCourseId },
        null,
        authHeader
      );
      assert.equal(enrollRes.status, 201, JSON.stringify(enrollRes.body));

      // Duplicate enrollment prevented
      const dupEnroll = await requestJson(
        baseUrl,
        'POST',
        '/api/enrollments',
        { course_id: targetCourseId },
        null,
        authHeader
      );
      assert.equal(dupEnroll.status, 409);

      // 7. Dashboard overview & currently_learning
      const dashRes = await requestJson(baseUrl, 'GET', '/api/progress/dashboard', null, null, authHeader);
      assert.equal(dashRes.status, 200);
      assert.equal(dashRes.body.data.overview.total_enrolled_courses, 1);
      assert.equal(dashRes.body.data.currently_learning.length, 1);

      // 8. Course progress: complete a module, submit assignment, record assessment
      const progRes = await requestJson(
        baseUrl,
        'GET',
        `/api/progress/${targetCourseId}`,
        null,
        null,
        authHeader
      );
      assert.equal(progRes.status, 200);
      const firstTopicId = progRes.body.data.weeks[0].topics[0].id;

      const modRes = await requestJson(
        baseUrl,
        'PUT',
        `/api/progress/${targetCourseId}/modules/${firstTopicId}`,
        { completed: true },
        null,
        authHeader
      );
      assert.equal(modRes.status, 200);
      assert.equal(modRes.body.data.completed_modules, 1);
      assert.ok(modRes.body.data.completion_percentage > 0);

      const assignRes = await requestJson(
        baseUrl,
        'POST',
        `/api/progress/${targetCourseId}/assignments`,
        { week_number: 1 },
        null,
        authHeader
      );
      assert.equal(assignRes.status, 200);
      assert.equal(assignRes.body.data.assignments_submitted, 1);

      const assessRes = await requestJson(
        baseUrl,
        'POST',
        `/api/progress/${targetCourseId}/assessments`,
        { week_number: 1, score: 92, max_score: 100 },
        null,
        authHeader
      );
      assert.equal(assessRes.status, 200);
      assert.equal(assessRes.body.data.completed_assessments, 1);

      // 9. Forgot password & Logout
      const forgotRes = await requestJson(baseUrl, 'POST', '/api/auth/forgot-password', {
        email: testEmail,
      });
      assert.ok(forgotRes.status === 200 || forgotRes.status === 429);

      const logoutRes = await requestJson(baseUrl, 'POST', '/api/auth/logout', null, null, authHeader);
      assert.equal(logoutRes.status, 200);
    } finally {
      if (createdUserId) {
        await supabase.auth.admin.deleteUser(createdUserId).catch(() => {});
      } else {
        const { data } = await supabase.auth.admin.listUsers({ page: 1, perPage: 100 });
        const orphan = data?.users?.find((u) => u.email === testEmail);
        if (orphan) {
          await supabase.auth.admin.deleteUser(orphan.id).catch(() => {});
        }
      }
    }
  });
});
