# FreeCourse Hub — REST API Documentation (Tasks 3 & 4)

## Base URL

```text
Local:      http://localhost:5000/api
Production: https://freecoursehub.onrender.com/api
```

---

## Authentication Endpoints (Supabase Auth)

| Method | Endpoint | Auth Required | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | No | Register a student with `full_name`, `email`, `password` (`201 Created`) |
| `POST` | `/api/auth/login` | No | Log in with `email`, `password` and receive JWT session (`200 OK`) |
| `POST` | `/api/auth/logout` | Bearer JWT | Revoke current Supabase session (`200 OK`) |
| `POST` | `/api/auth/forgot-password` | No | Send Supabase password recovery email (`200 OK`) |
| `POST` | `/api/auth/reset-password` | Recovery Token | Update password using Supabase recovery token (`200 OK`) |
| `POST` | `/api/auth/refresh` | No | Refresh expired access token using `refresh_token` (`200 OK`) |
| `GET` | `/api/auth/me` | Bearer JWT | Return current authenticated user and profile (`200 OK`) |

---

## Protected Student Profile Endpoints

| Method | Endpoint | Auth Required | Description |
| --- | --- | --- | --- |
| `GET` | `/api/profile` | Bearer JWT | Get student profile, registration date, learning status, and enrolled courses |
| `PUT` | `/api/profile` | Bearer JWT | Update permitted fields (`full_name`, `learning_status`) |

---

## Protected Student Progress & Dashboard Endpoints

| Method | Endpoint | Auth Required | Description |
| --- | --- | --- | --- |
| `GET` | `/api/progress/dashboard` | Bearer JWT | Get dashboard overview stats, Currently Learning, and Completed Courses |
| `GET` | `/api/progress/:courseId` | Bearer JWT | Get 9 course progress metrics and weekly module/assignment/assessment state |
| `PUT` | `/api/progress/:courseId/modules/:topicId` | Bearer JWT | Mark a module topic `completed: true \| false` |
| `POST` | `/api/progress/:courseId/assignments` | Bearer JWT | Submit a weekly assignment (`{ "week_number": 1 }`) |
| `POST` | `/api/progress/:courseId/assessments` | Bearer JWT | Record a weekly assessment score (`{ "week_number": 1, "score": 90 }`) |

---

## Task 3 Courses, Syllabus & Enrollments Endpoints

| Method | Endpoint | Auth Required | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | API health and Supabase readiness check |
| `GET` | `/api/courses` | No | List courses (`?search=`, `?domain=`, `?page=`, `?limit=`) |
| `GET` | `/api/courses/:id` | No | Retrieve single course by UUID |
| `POST` | `/api/courses` | No | Create a course (`201 Created`) |
| `PUT` | `/api/courses/:id` | No | Update a course (`200 OK`) |
| `DELETE` | `/api/courses/:id` | No | Delete a course (`200 OK`) |
| `GET` | `/api/courses/:id/weeks` | No | Retrieve weekly sections for a course |
| `GET` | `/api/courses/:id/syllabus` | No | Retrieve course details + week-by-week topic headings |
| `GET` | `/api/enrollments` | Optional JWT | Uses `user_id` when authenticated, or `?visitor_id=` when logged out |
| `POST` | `/api/enrollments` | Optional JWT | Enrolls student (`user_id`) or visitor (`visitor_id`); prevents duplicates (`409`) |

---

## Example Requests & Responses

### `POST /api/auth/signup`

```json
{
  "full_name": "Ananya Verma",
  "email": "ananya@example.com",
  "password": "password123"
}
```

### `GET /api/progress/dashboard` (`Authorization: Bearer <access_token>`)

```json
{
  "success": true,
  "data": {
    "overview": {
      "total_enrolled_courses": 2,
      "completed_courses": 1,
      "currently_learning_courses": 1,
      "overall_learning_progress": 64,
      "completed_assessments": 5,
      "pending_assessments": 4
    },
    "currently_learning": [],
    "completed_courses": []
  }
}
```

### Error Responses

- `401 AUTH_REQUIRED` / `401 INVALID_TOKEN` — Missing or invalid Bearer token on protected routes
- `403 NOT_ENROLLED` — Attempting to access course progress for a course the student is not enrolled in
- `409 ALREADY_ENROLLED` / `409 EMAIL_EXISTS` — Duplicate enrollment or existing account email
- `400 VALIDATION_ERROR` — Invalid request fields or UUID format
