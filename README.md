# FreeCourse Hub — Free Online Course Enrollment Platform

FreeCourse Hub owns and provides all free online courses directly on the platform. Visitors can browse courses, search by course name, filter by domain, enroll in courses (persisted in Supabase `enrollments`), view their **Enrolled Courses** list, and explore week-by-week expandable course syllabi.

---

## Database Setup (Supabase SQL Editor)

1. Review [`backend/sql/migration_owned_courses_and_enrollments.sql`](./backend/sql/migration_owned_courses_and_enrollments.sql).
2. Copy and run it in your existing Supabase project's **SQL Editor**:
   - Adds `course_name` to `public.courses` and backfills it from existing course records without deleting any data.
   - Creates `public.enrollments` (`id`, `visitor_id`, `course_id`, `enrolled_at`, `status`) with a foreign key to `courses(id)` and unique `(visitor_id, course_id)` constraint.
   - Keeps `course_weeks` and `course_topics` for weekly syllabus display.

*(For brand-new databases, see [`backend/sql/syllabus_schema_and_seed.sql`](./backend/sql/syllabus_schema_and_seed.sql).)*

---

## Running the Project

### 1. Backend (`http://localhost:5000`)

```bash
cd backend
npm install
npm start
```

### 2. Frontend (`http://localhost:5173`)

```bash
cd frontend
npm start
```

Open `http://localhost:5173` in your browser.

---

## REST API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health and Supabase configuration check |
| `GET` | `/api/courses` | List courses (`?search=`, `?domain=`, `?page=`, `?limit=`) |
| `GET` | `/api/courses/:id` | Get a single course by UUID |
| `POST` | `/api/courses` | Create a course (Postman / API) |
| `PUT` | `/api/courses/:id` | Update a course (Postman / API) |
| `DELETE` | `/api/courses/:id` | Delete a course (Postman / API) |
| `GET` | `/api/courses/:id/weeks` | Get weekly sections for a course |
| `GET` | `/api/courses/:id/syllabus` | Get course details + week-by-week topics |
| `GET` | `/api/enrollments?visitor_id=` | Get enrolled courses for a visitor |
| `POST` | `/api/enrollments` | Enroll a visitor in a course (prevents duplicates) |

See [`API_DOCUMENTATION.md`](./API_DOCUMENTATION.md) for detailed schemas and payloads.
