# FreeCourse Hub — REST API Documentation (Tasks 3, 4 & 5)

## Base URL

```text
Local:      http://localhost:5000/api
Production: https://freecoursehub.onrender.com/api
```

All protected endpoints require a valid Supabase Auth JWT in the `Authorization` header:

```http
Authorization: Bearer <access_token>
```

---

## Content Protection & Access Control Rules

1. **Public Syllabus Only (`GET /api/courses/:id/syllabus`)**: Visitors can view only course metadata, weekly titles, module titles/numbers, and topic headings. Study notes, PDF links, assignment prompts, and assessment questions are **never** exposed before enrollment.
2. **Enrollment Protection (`/api/lms/*`)**: Every LMS learning route requires both `requireAuth` (valid Supabase JWT) and active enrollment in `public.enrollments` for `user_id = req.user.id`. Unauthenticated requests return `401 AUTH_REQUIRED`; non-enrolled students return `403 NOT_ENROLLED`.
3. **Sequential Module Unlocking**: Module 1 starts unlocked. Subsequent modules remain locked (`403 MODULE_LOCKED`) until the previous module's assessment has been passed.
4. **Private Storage Buckets**: PDFs (`study-materials`), uploaded assignment files (`assignment-submissions`), and generated PDF certificates (`certificates`) live in private Supabase Storage buckets and are streamed only through verified Express endpoints.

---

## 1. Health & Public Course Endpoints (Task 3)

| Method | Endpoint | Auth Required | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | API health and Supabase readiness check (`200 OK`) |
| `GET` | `/api/courses` | No | List courses (`?search=`, `?domain=`, `?page=`, `?limit=`) |
| `GET` | `/api/courses/:id` | No | Retrieve single course by UUID |
| `POST` | `/api/courses` | No | Create a course (`201 Created`) |
| `PUT` | `/api/courses/:id` | No | Update a course (`200 OK`) |
| `DELETE` | `/api/courses/:id` | No | Delete a course (`200 OK`) |
| `GET` | `/api/courses/:id/weeks` | No | Retrieve weekly sections for a course |
| `GET` | `/api/courses/:id/syllabus` | No | Public syllabus only: course info + weeks + module titles + topic headings |

---

## 2. Authentication & Student Profile Endpoints (Task 4)

| Method | Endpoint | Auth Required | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | No | Register student (`full_name`, `email`, `password`) (`201 Created`) |
| `POST` | `/api/auth/login` | No | Log in with `email`, `password` and receive JWT session (`200 OK`) |
| `POST` | `/api/auth/logout` | Bearer JWT | Revoke current Supabase session (`200 OK`) |
| `POST` | `/api/auth/forgot-password` | No | Trigger Supabase password recovery email (`200 OK`) |
| `POST` | `/api/auth/reset-password` | Recovery Token | Update password using Supabase recovery token (`200 OK`) |
| `POST` | `/api/auth/refresh` | No | Refresh expired access token using `refresh_token` (`200 OK`) |
| `GET` | `/api/auth/me` | Bearer JWT | Return authenticated user and student profile (`200 OK`) |
| `GET` | `/api/profile` | Bearer JWT | Get student profile, registration date, learning status, and enrolled courses |
| `PUT` | `/api/profile` | Bearer JWT | Update permitted fields (`full_name`, `learning_status`) |

---

## 3. Enrollments & Dashboard Progress Endpoints (Tasks 4 & 5)

| Method | Endpoint | Auth Required | Description |
| --- | --- | --- | --- |
| `GET` | `/api/enrollments` | Bearer JWT | List courses the authenticated student is enrolled in |
| `POST` | `/api/enrollments` | Bearer JWT | Enroll authenticated student (`{ "course_id": "<uuid>" }`); prevents duplicates (`409`) |
| `GET` | `/api/progress/dashboard` | Bearer JWT | Student dashboard overview stats, Currently Learning, and Completed Courses |
| `GET` | `/api/progress/:courseId` | Bearer JWT + Enrolled | Course progress metrics and weekly summary |

---

## 4. Protected LMS, Assessments, Assignments & Certificates (Task 5)

| Method | Endpoint | Auth Required | Description |
| --- | --- | --- | --- |
| `GET` | `/api/lms/courses/:courseId` | Bearer JWT + Enrolled | Full LMS workspace: weeks, module lock states, weekly assessments, assignments, final assessment status, and earned certificate |
| `GET` | `/api/lms/courses/:courseId/modules/:moduleId` | Bearer JWT + Enrolled | Load detailed 11-section module learning material & mark `material_viewed` |
| `GET` | `/api/lms/courses/:courseId/modules/:moduleId/pdf-url` | Bearer JWT + Enrolled | Issue short-lived (120s) signed Supabase Storage URL for in-app PDF.js viewing |
| `GET` | `/api/lms/courses/:courseId/modules/:moduleId/pdf` | Bearer JWT + Enrolled | Stream formatted module study PDF (`application/pdf`, `?inline=1` for inline preview) from private Supabase Storage |
| `GET` | `/api/lms/courses/:courseId/modules/:moduleId/assessment` | Bearer JWT + Enrolled | Fetch module MCQ questions (requires viewing material/PDF first) & attempt history |
| `POST` | `/api/lms/courses/:courseId/modules/:moduleId/assessment` | Bearer JWT + Enrolled | Submit module answers (`{ "answers": { "<questionId>": "A" } }`); unlocks next module on pass |
| `GET` | `/api/lms/courses/:courseId/weeks/:weekNumber/assessment` | Bearer JWT + Enrolled | Fetch weekly assessment questions (unlocks when all modules in that week are completed) |
| `POST` | `/api/lms/courses/:courseId/weeks/:weekNumber/assessment` | Bearer JWT + Enrolled | Submit weekly assessment answers and compute marks/percentage/pass status |
| `POST` | `/api/lms/courses/:courseId/weeks/:weekNumber/continue` | Bearer JWT + Enrolled | Unlock next week's first module after completing all modules and assignment for `weekNumber` |
| `POST` | `/api/lms/courses/:courseId/assignments/:assignmentId/submit` | Bearer JWT + Enrolled | Submit assignment via `multipart/form-data` (`answer_text` and/or `file`: `.pdf`, `.txt`, `.md`, `.js`, `.py`, `.html`, `.css`, `.zip`, max 5 MB) or JSON |
| `GET` | `/api/lms/courses/:courseId/assignments/:assignmentId/file` | Bearer JWT + Enrolled | Download student's own submitted assignment file from `assignment-submissions` bucket |
| `GET` | `/api/lms/courses/:courseId/final-assessment` | Bearer JWT + Enrolled | Fetch 15-question final assessment (unlocks after modules, weekly assessments & assignments complete) |
| `POST` | `/api/lms/courses/:courseId/final-assessment` | Bearer JWT + Enrolled | Submit final assessment; passing automatically generates & stores the PDF certificate |
| `GET` | `/api/lms/certificates` | Bearer JWT | List all certificates earned by the authenticated student |
| `GET` | `/api/lms/certificates/:certificateId/download` | Bearer JWT | Download earned official PDF certificate (`application/pdf`) |

---

## 5. Example Payloads

### Enroll Student (`POST /api/enrollments`)

```json
{
  "course_id": "2c8b0f21-6c4e-4d5e-9f2a-1234567890ab"
}
```

### Submit Module / Weekly / Final Assessment (`POST /api/lms/.../assessment`)

```json
{
  "answers": {
    "8a4b2c10-0001-4000-8000-000000000001": "B",
    "8a4b2c10-0002-4000-8000-000000000002": "A"
  }
}
```

**Success Response (`200 OK`)**

```json
{
  "success": true,
  "message": "Congratulations! You passed with 100%.",
  "data": {
    "attempt_id": "uuid",
    "attempt_number": 1,
    "marks_obtained": 5,
    "total_marks": 5,
    "percentage": 100,
    "passed": true,
    "pass_percentage": 60
  }
}
```

---

## 6. Standard Error Responses

| HTTP Status | Error Code | Meaning |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` / `INVALID_ID` / `INVALID_FILE_TYPE` | Invalid UUID, missing required fields, malformed answers map, or disallowed upload extension |
| `401` | `AUTH_REQUIRED` / `INVALID_TOKEN` | Missing, expired, or invalid Supabase Bearer JWT |
| `403` | `NOT_ENROLLED` / `MODULE_LOCKED` / `ASSESSMENT_LOCKED` | Student not enrolled or sequential prerequisite not yet satisfied |
| `404` | `NOT_FOUND` | Course, module, assignment, assessment, or certificate record not found |
| `409` | `ALREADY_ENROLLED` / `EMAIL_EXISTS` | Duplicate course enrollment or duplicate account email |
| `413` | `FILE_TOO_LARGE` | Uploaded assignment file exceeds the 5 MB limit |
| `500` | `INTERNAL_ERROR` | Unexpected server or Supabase configuration error |
