const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const app = require('../src/app');
const { getSupabaseClient } = require('../src/config/supabase');
const pdfjs = require('../../frontend/js/vendor/pdf.min.js');

pdfjs.GlobalWorkerOptions.workerSrc = require.resolve('../../frontend/js/vendor/pdf.worker.min.js');

async function assertPdfHasNoBlankPages(pdfBuffer) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfBuffer), verbosity: 0 }).promise;
  assert.ok(doc.numPages >= 1, 'PDF must have at least 1 page');
  for (let p = 1; p <= doc.numPages; p += 1) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const txt = tc.items.map((item) => item.str).join(' ').trim();
    assert.ok(txt.length > 60, `PDF page ${p} of ${doc.numPages} appears blank/sparse (${txt.length} chars)`);
  }
  await doc.destroy();
}

function requestRaw(baseUrl, method, urlPath, bodyBuffer = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, baseUrl);
    const headers = { ...extraHeaders };
    if (bodyBuffer !== null) {
      headers['Content-Length'] = bodyBuffer.length;
    }

    const req = http.request(url, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        const contentType = String(res.headers['content-type'] || '');
        let parsed = buffer;
        if (contentType.includes('application/json') || contentType.startsWith('text/')) {
          const text = buffer.toString('utf8');
          try {
            parsed = JSON.parse(text);
          } catch {
            parsed = text;
          }
        }
        resolve({ status: res.statusCode, headers: res.headers, body: parsed, buffer });
      });
    });

    req.on('error', reject);
    if (bodyBuffer !== null) {
      req.write(bodyBuffer);
    }
    req.end();
  });
}

function requestJson(baseUrl, method, urlPath, body = null, rawBody = null, extraHeaders = {}) {
  const data = rawBody !== null ? rawBody : body !== null ? JSON.stringify(body) : null;
  const headers = { ...extraHeaders };
  if (data !== null) {
    headers['Content-Type'] = 'application/json';
  }
  return requestRaw(baseUrl, method, urlPath, data !== null ? Buffer.from(data, 'utf8') : null, headers);
}

function buildMultipartForm(fieldName, fieldValue, fileField, fileName, fileMime, fileBuffer) {
  const boundary = `----FreeCourseHubTestBoundary${Date.now()}`;
  const parts = [];
  if (fieldName && fieldValue !== undefined) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"\r\n\r\n${fieldValue}\r\n`
      )
    );
  }
  if (fileField && fileBuffer) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${fileField}"; filename="${fileName}"\r\nContent-Type: ${fileMime}\r\n\r\n`
      )
    );
    parts.push(fileBuffer);
    parts.push(Buffer.from('\r\n'));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    boundary,
    buffer: Buffer.concat(parts),
  };
}

test('FreeCourse Hub Tasks 3, 4 & 5 REST API', async (t) => {
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const dummyUuid = '00000000-0000-0000-0000-000000000000';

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

  await t.test('Protected Task 4 & Task 5 routes reject unauthenticated requests with 401 AUTH_REQUIRED', async () => {
    for (const [method, endpoint, body] of [
      ['GET', '/api/auth/me', null],
      ['POST', '/api/auth/logout', null],
      ['GET', '/api/profile', null],
      ['PUT', '/api/profile', { full_name: 'Hacker' }],
      ['GET', '/api/enrollments', null],
      ['POST', '/api/enrollments', { course_id: dummyUuid }],
      ['GET', '/api/progress/dashboard', null],
      ['GET', `/api/lms/courses/${dummyUuid}`, null],
      ['GET', `/api/lms/courses/${dummyUuid}/modules/${dummyUuid}`, null],
      ['GET', `/api/lms/courses/${dummyUuid}/modules/${dummyUuid}/pdf-url`, null],
      ['GET', `/api/lms/courses/${dummyUuid}/modules/${dummyUuid}/pdf`, null],
      ['GET', `/api/lms/courses/${dummyUuid}/modules/${dummyUuid}/assessment`, null],
      ['POST', `/api/lms/courses/${dummyUuid}/modules/${dummyUuid}/assessment`, { answers: {} }],
      ['GET', `/api/lms/courses/${dummyUuid}/weeks/1/assessment`, null],
      ['POST', `/api/lms/courses/${dummyUuid}/weeks/1/assessment`, { answers: {} }],
      ['POST', `/api/lms/courses/${dummyUuid}/assignments/${dummyUuid}/submit`, { answer_text: 'x' }],
      ['GET', `/api/lms/courses/${dummyUuid}/assignments/${dummyUuid}/file`, null],
      ['GET', `/api/lms/courses/${dummyUuid}/final-assessment`, null],
      ['POST', `/api/lms/courses/${dummyUuid}/final-assessment`, { answers: {} }],
      ['GET', '/api/lms/certificates', null],
      ['GET', `/api/lms/certificates/${dummyUuid}/download`, null],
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

    const weakSignup = await requestJson(baseUrl, 'POST', '/api/auth/signup', {
      full_name: 'Weak Pass Student',
      email: 'weak.student@gmail.com',
      password: 'weakpassword',
    });
    assert.equal(weakSignup.status, 400);
    assert.equal(weakSignup.body.error.code, 'VALIDATION_ERROR');
  });

  await t.test('Public frontend exposes no service role secrets, uses sessionStorage, and has separate View Course + Enroll controls', async () => {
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
    assert.ok(apiJs.includes('sessionStorage.setItem'), 'Auth session must use sessionStorage');

    const commonJs = fs.readFileSync(path.join(frontendDir, 'js/common.js'), 'utf8');
    assert.ok(commonJs.includes('View Course'), 'Separate View Course button missing in common.js');
    assert.ok(commonJs.includes('data-action="enroll"'), 'Separate Enroll action button missing in common.js');
  });

  await t.test('Task 3 & 5 Public Endpoints: /api/courses, syllabus-only preview (no notes/PDFs/questions), and 5-endpoint CRUD', async () => {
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

    // Enforce Task 5 public syllabus rule: NEVER include notes, PDF paths, signed URLs, or questions
    const rawSyllabus = JSON.stringify(syllabusRes.body.data);
    assert.ok(!rawSyllabus.includes('theory_explanation'));
    assert.ok(!rawSyllabus.includes('pdf_path'));
    assert.ok(!rawSyllabus.includes('signed_url'));
    assert.ok(!rawSyllabus.includes('correct_option'));
    assert.ok(!rawSyllabus.includes('question_text'));

    const createRes = await requestJson(baseUrl, 'POST', '/api/courses', {
      course_name: '__Task5 Regression Course__',
      domain: 'Python',
      description: 'Verifies Task 3 CRUD compatibility.',
      duration_weeks: 4,
      certificate_available: true,
    });
    assert.equal(createRes.status, 201);
    const createdId = createRes.body.data.id;

    try {
      const updateRes = await requestJson(baseUrl, 'PUT', `/api/courses/${createdId}`, {
        course_name: '__Task5 Regression Course Updated__',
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

  await t.test('Task 4 & 5 Live Supabase: Signup, Login, Profile, Non-Enrolled 403 Protection, Enrollment & Logout', async () => {
    const supabase = getSupabaseClient();
    const testEmail = `task5.student.${Date.now()}@gmail.com`;
    const testPassword = 'TestPassword123!';
    let createdUserId = null;

    try {
      const signupRes = await requestJson(baseUrl, 'POST', '/api/auth/signup', {
        full_name: 'Task5 Test Student',
        email: testEmail,
        password: testPassword,
      });

      assert.equal(signupRes.status, 201, JSON.stringify(signupRes.body));
      createdUserId = signupRes.body.data.user.id;
      assert.ok(signupRes.body.data.session.access_token);

      const dupSignup = await requestJson(baseUrl, 'POST', '/api/auth/signup', {
        full_name: 'Duplicate',
        email: testEmail,
        password: testPassword,
      });
      assert.equal(dupSignup.status, 409);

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

      const meRes = await requestJson(baseUrl, 'GET', '/api/auth/me', null, null, authHeader);
      assert.equal(meRes.status, 200);
      assert.equal(meRes.body.data.user.email, testEmail);

      const refreshRes = await requestJson(baseUrl, 'POST', '/api/auth/refresh', {
        refresh_token: refreshToken,
      });
      assert.equal(refreshRes.status, 200);
      assert.ok(refreshRes.body.data.session.access_token);

      const profGet = await requestJson(baseUrl, 'GET', '/api/profile', null, null, authHeader);
      assert.equal(profGet.status, 200);
      assert.equal(profGet.body.data.profile.full_name, 'Task5 Test Student');

      const profPut = await requestJson(
        baseUrl,
        'PUT',
        '/api/profile',
        { full_name: 'Updated Task5 Student', learning_status: 'Active Learner' },
        null,
        authHeader
      );
      assert.equal(profPut.status, 200);
      assert.equal(profPut.body.data.full_name, 'Updated Task5 Student');

      const coursesRes = await requestJson(baseUrl, 'GET', '/api/courses?limit=1');
      const targetCourseId = coursesRes.body.data[0].id;

      // Before enrollment, LMS routes MUST return 403 NOT_ENROLLED
      const blockedWorkspace = await requestJson(
        baseUrl,
        'GET',
        `/api/lms/courses/${targetCourseId}`,
        null,
        null,
        authHeader
      );
      assert.equal(blockedWorkspace.status, 403);
      assert.equal(blockedWorkspace.body.error.code, 'NOT_ENROLLED');

      const enrollRes = await requestJson(
        baseUrl,
        'POST',
        '/api/enrollments',
        { course_id: targetCourseId },
        null,
        authHeader
      );
      assert.equal(enrollRes.status, 201, JSON.stringify(enrollRes.body));

      const dupEnroll = await requestJson(
        baseUrl,
        'POST',
        '/api/enrollments',
        { course_id: targetCourseId },
        null,
        authHeader
      );
      assert.equal(dupEnroll.status, 409);

      const forgotRes = await requestJson(baseUrl, 'POST', '/api/auth/forgot-password', {
        email: testEmail,
      });
      assert.ok(
        forgotRes.status === 200 || forgotRes.status === 429 || forgotRes.status === 400,
        `Unexpected forgot-password status: ${forgotRes.status}`
      );

      const logoutRes = await requestJson(baseUrl, 'POST', '/api/auth/logout', null, null, authHeader);
      assert.equal(logoutRes.status, 200);
    } finally {
      if (createdUserId) {
        await supabase.auth.admin.deleteUser(createdUserId).catch(() => {});
      }
    }
  });

  await t.test('Task 5 End-to-End LMS Journey: Sequential Modules, PDF Download, Assessments, Final 15, Assignment & Certificate PDF', async (t2) => {
    const supabase = getSupabaseClient();
    const { data: modProbe, error: probeError } = await supabase
      .from('course_modules')
      .select('id, course_id')
      .limit(1);

    if (probeError || !modProbe || modProbe.length === 0) {
      t2.skip('Task 5 LMS tables are not created or seeded yet. Execute backend/sql/task5_lms_complete.sql and run node src/scripts/seedLms.js.');
      return;
    }

    const emailA = `lms.student.a.${Date.now()}@gmail.com`;
    const emailB = `lms.student.b.${Date.now()}@gmail.com`;
    const password = 'TestPassword123!';
    let userAId = null;
    let userBId = null;

    try {
      const [signupA, signupB] = await Promise.all([
        requestJson(baseUrl, 'POST', '/api/auth/signup', { full_name: 'LMS Journey Student', email: emailA, password }),
        requestJson(baseUrl, 'POST', '/api/auth/signup', { full_name: 'Other Student', email: emailB, password }),
      ]);
      assert.equal(signupA.status, 201);
      assert.equal(signupB.status, 201);
      userAId = signupA.body.data.user.id;
      userBId = signupB.body.data.user.id;
      const authA = { Authorization: `Bearer ${signupA.body.data.session.access_token}` };
      const authB = { Authorization: `Bearer ${signupB.body.data.session.access_token}` };

      // Pick a seeded 4-week Python course (or first seeded course) and a distinct second course
      const coursesRes = await requestJson(baseUrl, 'GET', '/api/courses?search=Python');
      const targetCourse = (coursesRes.body.data || []).find((c) => c.duration_weeks >= 4) || coursesRes.body.data[0];
      const courseId = targetCourse.id;
      const allCoursesList = await requestJson(baseUrl, 'GET', '/api/courses?limit=20');
      const otherCourse = (allCoursesList.body.data || []).find((c) => c.id !== courseId);

      // Enroll student A (and student B in another course for cross-course checks)
      const enrollRes = await requestJson(baseUrl, 'POST', '/api/enrollments', { course_id: courseId }, null, authA);
      assert.equal(enrollRes.status, 201);
      if (otherCourse) {
        await requestJson(baseUrl, 'POST', '/api/enrollments', { course_id: otherCourse.id }, null, authB);
      }

      // Dashboard shows course enrolled
      const dash1 = await requestJson(baseUrl, 'GET', '/api/progress/dashboard', null, null, authA);
      assert.equal(dash1.status, 200);
      assert.equal(dash1.body.data.overview.total_enrolled_courses, 1);

      // Load workspace
      const wsRes = await requestJson(baseUrl, 'GET', `/api/lms/courses/${courseId}`, null, null, authA);
      assert.equal(wsRes.status, 200);
      const weeks = wsRes.body.data.weeks;
      const allModules = weeks.flatMap((w) => w.modules);
      assert.ok(allModules.length >= 2, 'Expected at least 2 modules in seeded course');

      const firstMod = allModules[0];
      const secondMod = allModules[1];
      assert.equal(firstMod.status, 'unlocked');
      assert.equal(secondMod.status, 'locked');

      // Unauthorized student B cannot fetch module 1 PDF or signed URL from courseId
      const unauthSignedUrl = await requestJson(
        baseUrl,
        'GET',
        `/api/lms/courses/${courseId}/modules/${firstMod.id}/pdf-url`,
        null,
        null,
        authB
      );
      assert.equal(unauthSignedUrl.status, 403);
      assert.equal(unauthSignedUrl.body.error.code, 'NOT_ENROLLED');

      // Cross-course module-to-PDF mapping protection
      if (otherCourse) {
        const crossCoursePdf = await requestJson(
          baseUrl,
          'GET',
          `/api/lms/courses/${otherCourse.id}/modules/${firstMod.id}/pdf-url`,
          null,
          null,
          authB
        );
        assert.equal(crossCoursePdf.status, 404);
        assert.equal(crossCoursePdf.body.error.code, 'MODULE_NOT_FOUND');
      }

      // Sequential protection: Module 2 content, PDF & signed URL rejected while locked
      const lockedModRes = await requestJson(
        baseUrl,
        'GET',
        `/api/lms/courses/${courseId}/modules/${secondMod.id}`,
        null,
        null,
        authA
      );
      assert.equal(lockedModRes.status, 403);
      assert.equal(lockedModRes.body.error.code, 'MODULE_LOCKED');

      const lockedSignedRes = await requestJson(
        baseUrl,
        'GET',
        `/api/lms/courses/${courseId}/modules/${secondMod.id}/pdf-url`,
        null,
        null,
        authA
      );
      assert.equal(lockedSignedRes.status, 403);
      assert.equal(lockedSignedRes.body.error.code, 'MODULE_LOCKED');

      const lockedPdfRes = await requestRaw(
        baseUrl,
        'GET',
        `/api/lms/courses/${courseId}/modules/${secondMod.id}/pdf`,
        null,
        authA
      );
      assert.equal(lockedPdfRes.status, 403);

      // Material prerequisite: Module 1 assessment rejected before viewing material
      const earlyAssess = await requestJson(
        baseUrl,
        'GET',
        `/api/lms/courses/${courseId}/modules/${firstMod.id}/assessment`,
        null,
        null,
        authA
      );
      assert.equal(earlyAssess.status, 403);
      assert.equal(earlyAssess.body.error.code, 'MATERIAL_REQUIRED');

      // Progress week-by-week: modules -> assignment gate -> Continue to Next Week -> weekly assessment
      const { data: allCorrectQuestions } = await supabase
        .from('assessment_questions')
        .select('id, assessment_type, module_id, week_id, correct_option')
        .eq('course_id', courseId);

      let module1PdfBuf = null;

      for (let wIdx = 0; wIdx < weeks.length; wIdx += 1) {
        const week = weeks[wIdx];
        const nextWeek = weeks[wIdx + 1] || null;
        const weekMods = week.modules || [];

        for (let mIdx = 0; mIdx < weekMods.length; mIdx += 1) {
          const mod = weekMods[mIdx];
          const modContent = await requestJson(
            baseUrl,
            'GET',
            `/api/lms/courses/${courseId}/modules/${mod.id}`,
            null,
            null,
            authA
          );
          assert.equal(modContent.status, 200);
          assert.ok(modContent.body.data.material.theory_explanation.length > 50);
          assert.equal(modContent.body.data.material.pdf_path, undefined);
          assert.equal(modContent.body.data.material.has_pdf, true);

          if (wIdx === 0 && mIdx === 0) {
            // Verify short-lived signed URL + zero empty PDF pages
            const signedRes = await requestJson(
              baseUrl,
              'GET',
              `/api/lms/courses/${courseId}/modules/${mod.id}/pdf-url`,
              null,
              null,
              authA
            );
            assert.equal(signedRes.status, 200);
            assert.equal(signedRes.body.data.module_id, mod.id);
            assert.equal(signedRes.body.data.course_id, courseId);
            assert.equal(signedRes.body.data.expires_in, 120);
            assert.ok(signedRes.body.data.signed_url.startsWith('https://'));

            const storageResp = await fetch(signedRes.body.data.signed_url);
            assert.equal(storageResp.status, 200);
            const storageBuf = Buffer.from(await storageResp.arrayBuffer());
            assert.equal(storageBuf.slice(0, 5).toString('utf8'), '%PDF-');
            await assertPdfHasNoBlankPages(storageBuf);
            module1PdfBuf = storageBuf;

            // Verify inline stream mode + attachment download mode
            const inlineRes = await requestRaw(
              baseUrl,
              'GET',
              `/api/lms/courses/${courseId}/modules/${mod.id}/pdf?inline=1`,
              null,
              authA
            );
            assert.equal(inlineRes.status, 200);
            assert.ok(String(inlineRes.headers['content-disposition']).startsWith('inline;'));
            assert.ok(String(inlineRes.headers['cache-control']).includes('no-store'));

            const pdfRes = await requestRaw(
              baseUrl,
              'GET',
              `/api/lms/courses/${courseId}/modules/${mod.id}/pdf`,
              null,
              authA
            );
            assert.equal(pdfRes.status, 200);
            assert.ok(String(pdfRes.headers['content-type']).includes('application/pdf'));
            assert.ok(String(pdfRes.headers['content-disposition']).startsWith('attachment;'));
            assert.equal(pdfRes.buffer.slice(0, 5).toString('utf8'), '%PDF-');
          } else if (wIdx === 0 && mIdx === 1) {
            // Verify Module 2 loads its own distinct non-empty PDF
            const signedRes2 = await requestJson(
              baseUrl,
              'GET',
              `/api/lms/courses/${courseId}/modules/${mod.id}/pdf-url`,
              null,
              null,
              authA
            );
            assert.equal(signedRes2.status, 200);
            assert.equal(signedRes2.body.data.module_id, mod.id);
            assert.equal(signedRes2.body.data.filename, 'FreeCourseHub-Module-2.pdf');
            const storageResp2 = await fetch(signedRes2.body.data.signed_url);
            assert.equal(storageResp2.status, 200);
            const storageBuf2 = Buffer.from(await storageResp2.arrayBuffer());
            await assertPdfHasNoBlankPages(storageBuf2);
            assert.notEqual(Buffer.compare(storageBuf2, module1PdfBuf), 0);
          }

          const qGet = await requestJson(
            baseUrl,
            'GET',
            `/api/lms/courses/${courseId}/modules/${mod.id}/assessment`,
            null,
            null,
            authA
          );
          assert.equal(qGet.status, 200);
          assert.equal(qGet.body.data.questions[0].correct_option, undefined, 'Must never leak answer key');

          const answers = {};
          for (const q of qGet.body.data.questions) {
            const truth = allCorrectQuestions.find((row) => row.id === q.id);
            answers[q.id] = truth.correct_option;
          }
          const qPost = await requestJson(
            baseUrl,
            'POST',
            `/api/lms/courses/${courseId}/modules/${mod.id}/assessment`,
            { answers },
            null,
            authA
          );
          assert.equal(qPost.status, 200);
          assert.equal(qPost.body.data.attempt.passed, true);
        }

        // Enforce assignment gate: Week W+1 MUST stay locked before Week W assignment is submitted
        if (nextWeek && nextWeek.modules?.length > 0) {
          const blockedNextMod = await requestJson(
            baseUrl,
            'GET',
            `/api/lms/courses/${courseId}/modules/${nextWeek.modules[0].id}`,
            null,
            null,
            authA
          );
          assert.equal(blockedNextMod.status, 403);
          assert.equal(blockedNextMod.body.error.code, 'MODULE_LOCKED');

          const blockedContinue = await requestJson(
            baseUrl,
            'POST',
            `/api/lms/courses/${courseId}/weeks/${week.week_number}/continue`,
            {},
            null,
            authA
          );
          assert.equal(blockedContinue.status, 403);
          assert.equal(blockedContinue.body.error.code, 'ASSIGNMENT_REQUIRED');
        }

        // Complete Weekly Assessment for this week
        const wGet = await requestJson(
          baseUrl,
          'GET',
          `/api/lms/courses/${courseId}/weeks/${week.week_number}/assessment`,
          null,
          null,
          authA
        );
        assert.equal(wGet.status, 200);
        const wAnswers = {};
        for (const q of wGet.body.data.questions) {
          const truth = allCorrectQuestions.find((row) => row.id === q.id);
          wAnswers[q.id] = truth.correct_option;
        }
        const wPost = await requestJson(
          baseUrl,
          'POST',
          `/api/lms/courses/${courseId}/weeks/${week.week_number}/assessment`,
          { answers: wAnswers },
          null,
          authA
        );
        assert.equal(wPost.status, 200);
        assert.equal(wPost.body.data.attempt.passed, true);

        // Submit Weekly Assignment
        if (week.assignment) {
          if (week.week_number === 1) {
            const mp = buildMultipartForm(
              'answer_text',
              'Submitted practical assignment notes and source snippet for Week 1.',
              'file',
              'week1_solution.txt',
              'text/plain',
              Buffer.from('print("FreeCourseHub Week 1 Assignment Solution")\n', 'utf8')
            );
            const subRes = await requestRaw(
              baseUrl,
              'POST',
              `/api/lms/courses/${courseId}/assignments/${week.assignment.id}/submit`,
              mp.buffer,
              {
                ...authA,
                'Content-Type': `multipart/form-data; boundary=${mp.boundary}`,
              }
            );
            assert.equal(subRes.status, 201, JSON.stringify(subRes.body));
            assert.equal(subRes.body.data.submission.status, 'evaluated');
            assert.ok(subRes.body.message.includes("Great work! You have completed this week's learning."));

            const fileDl = await requestRaw(
              baseUrl,
              'GET',
              `/api/lms/courses/${courseId}/assignments/${week.assignment.id}/file`,
              null,
              authA
            );
            assert.equal(fileDl.status, 200);
            assert.ok(fileDl.buffer.toString('utf8').includes('FreeCourseHub'));
          } else {
            const subRes = await requestJson(
              baseUrl,
              'POST',
              `/api/lms/courses/${courseId}/assignments/${week.assignment.id}/submit`,
              { answer_text: `Completed assignment response for Week ${week.week_number} with verified output.` },
              null,
              authA
            );
            assert.equal(subRes.status, 201);
            assert.ok(subRes.body.message.includes("Great work! You have completed this week's learning."));
          }
        }

        // Click "Continue to Next Week" to unlock next week's first module
        if (nextWeek) {
          const contRes = await requestJson(
            baseUrl,
            'POST',
            `/api/lms/courses/${courseId}/weeks/${week.week_number}/continue`,
            {},
            null,
            authA
          );
          assert.equal(contRes.status, 200, JSON.stringify(contRes.body));
          assert.equal(contRes.body.data.unlocked_week, nextWeek.week_number);
          assert.equal(contRes.body.data.unlocked_module.status, 'unlocked');
        }
      }

      // Take Final 15-Question Assessment
      const finalGet = await requestJson(
        baseUrl,
        'GET',
        `/api/lms/courses/${courseId}/final-assessment`,
        null,
        null,
        authA
      );
      assert.equal(finalGet.status, 200);
      assert.equal(finalGet.body.data.questions.length, 15, 'Final assessment must have 15 questions');

      const finalAnswers = {};
      for (const q of finalGet.body.data.questions) {
        const truth = allCorrectQuestions.find((row) => row.id === q.id);
        finalAnswers[q.id] = truth.correct_option;
      }

      const finalPost = await requestJson(
        baseUrl,
        'POST',
        `/api/lms/courses/${courseId}/final-assessment`,
        { answers: finalAnswers },
        null,
        authA
      );
      assert.equal(finalPost.status, 200);
      assert.equal(finalPost.body.data.attempt.passed, true);
      assert.equal(finalPost.body.data.attempt.total_marks, 15);
      assert.ok(finalPost.body.data.certificate?.id, 'Certificate should be auto-generated upon passing');

      const certId = finalPost.body.data.certificate.id;

      // Certificate download & cross-student protection
      const certList = await requestJson(baseUrl, 'GET', '/api/lms/certificates', null, null, authA);
      assert.equal(certList.status, 200);
      assert.equal(certList.body.data.length, 1);

      const certPdf = await requestRaw(baseUrl, 'GET', `/api/lms/certificates/${certId}/download`, null, authA);
      assert.equal(certPdf.status, 200);
      assert.ok(String(certPdf.headers['content-type']).includes('application/pdf'));
      assert.equal(certPdf.buffer.slice(0, 5).toString('utf8'), '%PDF-');

      // Student B (not owner / not enrolled) must get 403
      const forbiddenCert = await requestRaw(baseUrl, 'GET', `/api/lms/certificates/${certId}/download`, null, authB);
      assert.equal(forbiddenCert.status, 403);

      // Logout + Login persistence check
      await requestJson(baseUrl, 'POST', '/api/auth/logout', null, null, authA);
      const relogin = await requestJson(baseUrl, 'POST', '/api/auth/login', { email: emailA, password });
      assert.equal(relogin.status, 200);
      const authA2 = { Authorization: `Bearer ${relogin.body.data.session.access_token}` };
      const dash2 = await requestJson(baseUrl, 'GET', '/api/progress/dashboard', null, null, authA2);
      assert.equal(dash2.status, 200);
      assert.equal(dash2.body.data.overview.completed_courses, 1);
      assert.equal(dash2.body.data.overview.earned_certificates, 1);
    } finally {
      if (userAId) {
        await supabase.auth.admin.deleteUser(userAId).catch(() => {});
      }
      if (userBId) {
        await supabase.auth.admin.deleteUser(userBId).catch(() => {});
      }
    }
  });
});
