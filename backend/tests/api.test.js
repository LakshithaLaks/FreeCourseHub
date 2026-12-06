const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const app = require('../src/app');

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

test('FreeCourse Hub Platform-Owned Courses & Enrollments API', async (t) => {
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.close();
  });

  await t.test('GET /api/health returns 200 OK and confirms Supabase is configured', async () => {
    const res = await requestJson(baseUrl, 'GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.supabaseConfigured, true);
  });

  await t.test('CORS allows localhost and 127.0.0.1 development origins', async () => {
    const res = await requestJson(baseUrl, 'GET', '/api/health', null, null, {
      Origin: 'http://127.0.0.1:5173',
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers['access-control-allow-origin'], 'http://127.0.0.1:5173');
  });

  await t.test('GET /api/unknown returns 404 JSON', async () => {
    const res = await requestJson(baseUrl, 'GET', '/api/unknown');
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'ROUTE_NOT_FOUND');
  });

  await t.test('Invalid UUIDs return 400 INVALID_ID across course, syllabus, and enrollment endpoints', async () => {
    const validCourseBody = {
      course_name: 'Test Course',
      domain: 'Python',
      duration_weeks: 4,
      certificate_available: true,
    };

    for (const [method, endpoint, body] of [
      ['GET', '/api/courses/invalid-id', null],
      ['PUT', '/api/courses/invalid-id', validCourseBody],
      ['DELETE', '/api/courses/invalid-id', null],
      ['GET', '/api/courses/invalid-id/weeks', null],
      ['GET', '/api/courses/invalid-id/syllabus', null],
      ['POST', '/api/enrollments', { visitor_id: 'visitor-1', course_id: 'invalid-id' }],
    ]) {
      const res = await requestJson(baseUrl, method, endpoint, body);
      assert.equal(res.status, 400, `${method} ${endpoint} should return 400`);
    }
  });

  await t.test('POST /api/courses validates course_name, domain, duration 3-8, boolean cert, and image URL', async () => {
    const res = await requestJson(baseUrl, 'POST', '/api/courses', {
      course_name: '  ',
      domain: '',
      duration_weeks: 9,
      certificate_available: 'yes',
      course_image: 'not-a-url',
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    const fields = res.body.error.details.map((d) => d.field);
    assert.ok(fields.includes('course_name'));
    assert.ok(fields.includes('domain'));
    assert.ok(fields.includes('duration_weeks'));
    assert.ok(fields.includes('certificate_available'));
    assert.ok(fields.includes('course_image'));
  });

  await t.test('GET /api/enrollments and POST /api/enrollments validate visitor_id', async () => {
    const getRes = await requestJson(baseUrl, 'GET', '/api/enrollments');
    assert.equal(getRes.status, 400);
    assert.equal(getRes.body.error.code, 'VALIDATION_ERROR');

    const postRes = await requestJson(baseUrl, 'POST', '/api/enrollments', {
      visitor_id: ' ',
      course_id: '00000000-0000-0000-0000-000000000000',
    });
    assert.equal(postRes.status, 400);
    assert.equal(postRes.body.error.code, 'VALIDATION_ERROR');
  });

  await t.test('Public frontend contains no Add/Edit/Delete controls and no provider/external URL exposure', async () => {
    const frontendDir = path.resolve(__dirname, '../../frontend');
    for (const file of ['index.html', 'courses.html', 'syllabus.html', 'about.html', 'contact.html']) {
      const html = fs.readFileSync(path.join(frontendDir, file), 'utf8');
      assert.ok(!/Add New Course|Add Course|Edit Course|Delete Course/i.test(html), `Management UI found in ${file}`);
      assert.ok(!/enrollment_link|provider_name|provider_url/i.test(html), `External provider markup found in ${file}`);
    }
    const apiJs = fs.readFileSync(path.join(frontendDir, 'js/api.js'), 'utf8');
    assert.ok(!/createCourse|updateCourse|deleteCourse/.test(apiJs), 'Public frontend api.js must not expose course mutation helpers');
  });

  await t.test('Live Supabase: GET /api/courses, ?domain=, GET /api/courses/:id, /weeks, and /syllabus work without provider fields', async () => {
    const allRes = await requestJson(baseUrl, 'GET', '/api/courses');
    assert.equal(allRes.status, 200);
    assert.ok(allRes.body.data.length >= 12);

    const firstCourse = allRes.body.data[0];
    assert.ok(firstCourse.course_name);
    assert.equal('provider' in firstCourse, false);
    assert.equal('enrollment_link' in firstCourse, false);

    const domainRes = await requestJson(baseUrl, 'GET', '/api/courses?domain=Web%20Development');
    assert.equal(domainRes.status, 200);
    assert.ok(domainRes.body.data.length >= 1);
    assert.ok(domainRes.body.data.every((c) => c.domain === 'Web Development'));

    const detailRes = await requestJson(baseUrl, 'GET', `/api/courses/${firstCourse.id}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.id, firstCourse.id);

    const weeksRes = await requestJson(baseUrl, 'GET', `/api/courses/${firstCourse.id}/weeks`);
    assert.equal(weeksRes.status, 200);
    assert.ok(weeksRes.body.data.length >= 3);

    const syllabusRes = await requestJson(baseUrl, 'GET', `/api/courses/${firstCourse.id}/syllabus`);
    assert.equal(syllabusRes.status, 200);
    assert.equal(syllabusRes.body.data.course.id, firstCourse.id);
    assert.ok(syllabusRes.body.data.weeks.length >= 3);
    assert.ok(syllabusRes.body.data.weeks[0].topics.length >= 1);
  });

  await t.test('Live Supabase (post-migration): course_name search, CRUD lifecycle, and enrollments duplicate prevention', async () => {
    const createRes = await requestJson(baseUrl, 'POST', '/api/courses', {
      course_name: '__Task3 Owned Course Test__',
      domain: 'Python',
      description: 'Temporary test course verifying owned-course schema.',
      duration_weeks: 4,
      certificate_available: true,
      course_image: 'https://placehold.co/600x360/1e40af/ffffff.png?text=Test',
    });

    if (createRes.status === 500 && createRes.body?.error?.code === 'COLUMN_NOT_FOUND') {
      assert.fail('Run backend/sql/migration_owned_courses_and_enrollments.sql in Supabase SQL Editor to enable course_name and enrollments.');
    }

    assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
    const createdId = createRes.body.data.id;

    try {
      const searchRes = await requestJson(baseUrl, 'GET', '/api/courses?search=__Task3');
      assert.equal(searchRes.status, 200);
      assert.ok(searchRes.body.data.some((c) => c.id === createdId));

      const updateRes = await requestJson(baseUrl, 'PUT', `/api/courses/${createdId}`, {
        course_name: '__Task3 Owned Course Updated__',
        domain: 'Python',
        description: 'Updated description.',
        duration_weeks: 5,
        certificate_available: false,
        course_image: 'https://placehold.co/600x360/1e40af/ffffff.png?text=Updated',
      });
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.body.data.course_name, '__Task3 Owned Course Updated__');

      const visitorId = `test-visitor-${Date.now()}`;
      const enrollRes = await requestJson(baseUrl, 'POST', '/api/enrollments', {
        visitor_id: visitorId,
        course_id: createdId,
      });
      assert.equal(enrollRes.status, 201, JSON.stringify(enrollRes.body));

      const dupRes = await requestJson(baseUrl, 'POST', '/api/enrollments', {
        visitor_id: visitorId,
        course_id: createdId,
      });
      assert.equal(dupRes.status, 409);
      assert.equal(dupRes.body.error.code, 'ALREADY_ENROLLED');

      const listEnrollRes = await requestJson(baseUrl, 'GET', `/api/enrollments?visitor_id=${encodeURIComponent(visitorId)}`);
      assert.equal(listEnrollRes.status, 200);
      assert.equal(listEnrollRes.body.data.length, 1);
      assert.equal(listEnrollRes.body.data[0].course_id, createdId);
    } finally {
      const deleteRes = await requestJson(baseUrl, 'DELETE', `/api/courses/${createdId}`);
      assert.equal(deleteRes.status, 200);
    }
  });
});
