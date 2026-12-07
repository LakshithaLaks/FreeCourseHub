# FreeCourse Hub — REST API Documentation

## Base URL

```text
https://freecoursehub.onrender.com
```

> **Course Ownership & Scope:**  
> FreeCourse Hub owns and provides all courses directly. There is no `providers` table and no external course URLs or redirects. Course CRUD endpoints remain active for Postman/API testing while the public UI only exposes browsing, search, domain filtering, Supabase-backed enrollment, and weekly syllabus viewing.

---

## Database Models & Relationships

### 1. `courses`
- `id` (`UUID`, primary key)
- `course_name` (`TEXT`, required)
- `domain` (`TEXT`, required)
- `description` (`TEXT`, optional)
- `duration_weeks` (`INTEGER`, `3`–`8` inclusive)
- `certificate_available` (`BOOLEAN`, required)
- `course_image` (`TEXT`, optional URL)
- `created_at` (`TIMESTAMPTZ`)

### 2. `course_weeks`
- `id` (`UUID`, primary key)
- `course_id` (`UUID`, FK → `courses.id ON DELETE CASCADE`)
- `week_number` (`INTEGER`, `>= 1`)
- `week_title` (`TEXT`, required)

### 3. `course_topics`
- `id` (`UUID`, primary key)
- `week_id` (`UUID`, FK → `course_weeks.id ON DELETE CASCADE`)
- `topic_title` (`TEXT`, required)
- `topic_order` (`INTEGER`, `>= 1`)

### 4. `enrollments`
- `id` (`UUID`, primary key)
- `visitor_id` (`TEXT`, required)
- `course_id` (`UUID`, FK → `courses.id ON DELETE CASCADE`)
- `enrolled_at` (`TIMESTAMPTZ`, default `NOW()`)
- `status` (`TEXT`, default `'enrolled'`)
- Unique constraint on `(visitor_id, course_id)` to prevent duplicate enrollments.

---

## Endpoints

### Health Check
- `GET /api/health` → `200 OK`

### Course CRUD Endpoints
- `GET /api/courses` — List courses (optional `?search=`, `?domain=`, `?page=`, `?limit=`) → `200 OK`
- `GET /api/courses/:id` — Retrieve single course by UUID → `200 OK`, `400 INVALID_ID`, `404 COURSE_NOT_FOUND`
- `POST /api/courses` — Create a course → `201 Created`, `400 VALIDATION_ERROR`
- `PUT /api/courses/:id` — Update a course → `200 OK`, `400`, `404`
- `DELETE /api/courses/:id` — Delete a course (`course_weeks`, `course_topics`, and `enrollments` cascade) → `200 OK`, `400`, `404`

#### Example `POST /api/courses` Body

```json
{
  "course_name": "SQL & Relational Databases",
  "domain": "Data Science",
  "description": "Learn PostgreSQL tables, primary keys, foreign keys, and SQL queries.",
  "duration_weeks": 4,
  "certificate_available": true,
  "course_image": "https://placehold.co/600x360/1d4ed8/ffffff.png?text=SQL+Databases"
}
```

### Weekly Syllabus Read Endpoints
- `GET /api/courses/:id/weeks` — Retrieve ordered weekly sections (`200 OK`, `400`, `404`)
- `GET /api/courses/:id/syllabus` — Retrieve course details + week-by-week topics (`200 OK`, `400`, `404`)

### Enrollment Endpoints
- `GET /api/enrollments?visitor_id=<visitorId>` — Retrieve enrolled courses for a visitor (`200 OK`, `400 VALIDATION_ERROR`)
- `POST /api/enrollments` — Enroll a visitor in a course (`201 Created`, `400`, `404 COURSE_NOT_FOUND`, `409 ALREADY_ENROLLED`)

#### Example `POST /api/enrollments` Body

```json
{
  "visitor_id": "visitor-b3c1d2e4-5678-4abc-9def-0123456789ab",
  "course_id": "2be7e30e-7d26-4efe-840b-681c201cd6f0"
}
```
