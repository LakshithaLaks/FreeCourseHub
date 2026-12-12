# FreeCourse Hub — Tasks 3 & 4: REST API, Authentication & Student Dashboard

FreeCourse Hub is an independent free online course enrollment and learning platform built with **HTML5, CSS3, Vanilla JavaScript**, **Node.js + Express.js**, and **Supabase (Auth + PostgreSQL + Row Level Security)**.

---

## Features

### Task 3 (Preserved)
- Platform-owned free course catalog stored in Supabase PostgreSQL (`courses`, `course_weeks`, `course_topics`).
- Course search by name, domain filtering, and expandable week-by-week course syllabus view.
- Full `/api/courses` CRUD REST API for testing (`GET`, `POST`, `PUT`, `DELETE`).

### Task 4 (New)
- **Supabase Authentication:** Sign Up, Login, Logout, Forgot Password / Recovery Reset, and session persistence across page refreshes.
- **Protected Student Pages & APIs:** `dashboard.html`, `course-dashboard.html`, `profile.html`, `/api/profile`, and `/api/progress/*` require verified Supabase JWT tokens and enforce user ownership.
- **Student Dashboard (`dashboard.html`):** Responsive sidebar navigation, Overview stats (total enrolled, completed, currently learning, overall progress %, completed/pending assessments), and My Courses split into **Currently Learning** and **Completed Courses**.
- **Course Progress Tracking (`course-dashboard.html`):** Tracks total/completed/pending modules, completed/remaining weeks, submitted/pending assignments, assessment scores, and overall completion percentage with automatic Supabase updates.
- **Student Profile (`profile.html`):** View full name, email, registration date, enrolled courses, and learning status; update permitted profile details.
- **Persistent Light/Dark Theme:** Stored in `localStorage` across all pages.

---

## Database Setup (Supabase SQL Editor)

1. Ensure Task 3 tables exist ([`backend/sql/migration_owned_courses_and_enrollments.sql`](./backend/sql/migration_owned_courses_and_enrollments.sql)).
2. Review and execute [`backend/sql/task4_auth_and_progress.sql`](./backend/sql/task4_auth_and_progress.sql) in your Supabase **SQL Editor**:
   - Creates `public.profiles` + auto-create trigger on `auth.users`.
   - Updates `public.enrollments` with `user_id` and unique `(user_id, course_id)` index.
   - Creates `public.student_course_progress` with foreign keys, constraints, and indexes.
   - Enables Row Level Security (RLS) so students access only their own personal records.

---

## Running Locally

### 1. Backend (`http://localhost:5000`)

```bash
cd backend
npm install
# Configure backend/.env from backend/.env.example
npm start
```

### 2. Frontend (`http://localhost:5173`)

```bash
cd frontend
npm start
```

Open `http://localhost:5173` in your browser.

### 3. Run Automated Tests

```bash
cd backend
npm test
```
