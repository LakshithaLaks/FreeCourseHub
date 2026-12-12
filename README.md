# FreeCourse Hub — Complete Learning Management System (Tasks 3, 4 & 5)

FreeCourse Hub is an independent free online course enrollment and full Learning Management System built with **HTML5, CSS3, Vanilla JavaScript**, **Node.js + Express.js**, and **Supabase (Authentication, PostgreSQL with Row Level Security, and Private Storage)**.

---

## Key Features

### Task 3 & Task 4 Foundations (Preserved)
- **Public Course Catalog & CRUD API:** Courses owned and served from Supabase PostgreSQL (`courses`, `course_weeks`, `course_topics`) with search, domain filtering, and full `/api/courses` CRUD endpoints for API testing.
- **Supabase Authentication:** Sign Up, Login, Logout, Forgot Password / Reset Password, token refresh, and persistent sessions.
- **Student Dashboard & Profile:** Overview metrics, Currently Learning vs Completed Courses, persistent Light/Dark mode, and editable student profile.

### Task 5 Complete LMS, Assessments, Certification & Premium UI/UX
- **Strict Two-Button Course Cards (`View Course` vs `Enroll`):**
  - **View Course** opens `syllabus.html?id=...` showing **only** course overview, duration, weekly schedule, module titles, and topic headings (no study notes, PDFs, or questions).
  - **Enroll** requires a signed-in student (redirecting guests via `login.html?enroll=<courseId>`), saves enrollment to Supabase, and unlocks the course inside the Student Dashboard.
- **Backend + RLS Content Protection:** All `/api/lms/*` learning materials, module PDFs, assessments, assignments, and certificates verify authentication and enrollment on the server and are locked down via Supabase RLS and private storage buckets.
- **Structured Weekly Curriculum & Original Content:** Courses are organized into Weeks → Modules → Topics → detailed 11-section learning content (including Python basics, variables, operators, conditionals, loops, functions, collections, OOP, file handling, and exception handling).
- **Downloadable Module PDFs:** Formatted multi-section PDF study guides generated with PDFKit and stored in the private `study-materials` Supabase Storage bucket.
- **Sequential Unlocking & Assessments:**
  - Viewing module study materials/PDF unlocks the Module MCQ Assessment (retakes allowed).
  - Passing a module assessment unlocks the next module.
  - Completing all modules in a week unlocks the Weekly Assessment.
  - Assignments support instructions, deadlines, text answers, and validated file uploads (`.pdf`, `.txt`, `.md`, `.js`, `.py`, `.html`, `.css`, `.zip`, max 5 MB) stored in the private `assignment-submissions` bucket.
  - Completing all modules, weekly assessments, and assignments unlocks the **15-question Final Assessment**.
- **Automatic PDF Certificates:** Passing the Final Assessment records course completion and generates an official landscape PDF certificate stored in the private `certificates` bucket and downloadable from both the course workspace and Student Dashboard.

---

## Project Folder Structure

```text
courses/
├── API_DOCUMENTATION.md
├── README.md
├── render.yaml
├── vercel.json
├── docs/
│   └── FreeCourse_Hub.postman_collection.json
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── sql/
│   │   ├── migration_owned_courses_and_enrollments.sql
│   │   ├── task4_auth_and_progress.sql
│   │   └── task5_lms_complete.sql
│   ├── tests/
│   │   └── api.test.js
│   └── src/
│       ├── app.js
│       ├── server.js
│       ├── config/
│       │   ├── env.js
│       │   └── supabase.js
│       ├── controllers/
│       │   ├── authController.js
│       │   ├── courseController.js
│       │   ├── enrollmentController.js
│       │   ├── lmsController.js
│       │   ├── profileController.js
│       │   └── progressController.js
│       ├── data/
│       │   └── domainKnowledge.js
│       ├── middleware/
│       │   ├── authMiddleware.js
│       │   ├── errorHandler.js
│       │   ├── validateAuth.js
│       │   └── validateCourse.js
│       ├── routes/
│       │   ├── authRoutes.js
│       │   ├── courseRoutes.js
│       │   ├── enrollmentRoutes.js
│       │   ├── lmsRoutes.js
│       │   ├── profileRoutes.js
│       │   └── progressRoutes.js
│       ├── scripts/
│       │   └── seedLms.js
│       └── services/
│           ├── lmsProgressService.js
│           ├── pdfService.js
│           └── storageService.js
└── frontend/
    ├── package.json
    ├── server.js
    ├── index.html
    ├── courses.html
    ├── syllabus.html
    ├── login.html
    ├── signup.html
    ├── forgot-password.html
    ├── dashboard.html
    ├── course-dashboard.html
    ├── profile.html
    ├── about.html
    ├── contact.html
    ├── css/
    │   └── styles.css
    └── js/
        ├── api.js
        ├── auth.js
        ├── common.js
        ├── contact.js
        ├── course-dashboard.js
        ├── courses.js
        ├── dashboard.js
        ├── home.js
        ├── profile.js
        └── syllabus.js
```

---

## Supabase Database & Storage Setup

1. Ensure Task 3 and Task 4 SQL scripts have already been run in your Supabase SQL Editor:
   - [`backend/sql/migration_owned_courses_and_enrollments.sql`](./backend/sql/migration_owned_courses_and_enrollments.sql)
   - [`backend/sql/task4_auth_and_progress.sql`](./backend/sql/task4_auth_and_progress.sql)
2. Execute [`backend/sql/task5_lms_complete.sql`](./backend/sql/task5_lms_complete.sql) in the **Supabase SQL Editor**:
   - Creates the 15 LMS tables (`course_modules`, `module_topics`, `weekly_learning_schedules`, `learning_materials`, `module_progress`, `weekly_progress`, `weekly_assessments`, `final_assessments`, `assessment_questions`, `assessment_attempts`, `assessment_answers`, `assignments`, `assignment_submissions`, `course_completions`, `certificates`) with foreign keys, indexes, `updated_at` triggers, and strict RLS policies.
3. Seed modules, detailed 11-section content, weekly/final assessments (including 15-question finals), assignments, and generate + upload all module PDFs into private Supabase Storage (`study-materials`):

```bash
cd backend
node src/scripts/seedLms.js
```

---

## Running Locally

### 1. Environment Variables
Copy `backend/.env.example` to `backend/.env` and fill in your Supabase URL and service role key (never commit `backend/.env` or expose service keys to the frontend):

```env
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
FRONTEND_URL=http://localhost:5173
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

### 2. Start Backend (`http://localhost:5000`)

```bash
cd backend
npm install
npm start
```

### 3. Start Frontend (`http://localhost:5173`)

```bash
cd frontend
npm start
```

Open `http://localhost:5173` in your browser.

### 4. Run Automated Tests

```bash
cd backend
npm test
```

---

## Deployment (Render Backend + Vercel Frontend)

### Backend on Render (`render.yaml`)
1. Connect this GitHub repository to Render (or import via `render.yaml`).
2. Configure the Web Service:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Set Render environment variables:
   - `NODE_ENV=production`
   - `PORT=5000`
   - `SUPABASE_URL=<your Supabase project URL>`
   - `SUPABASE_SERVICE_ROLE_KEY=<your Supabase service role key>`
   - `FRONTEND_URL=https://<your-vercel-domain>.vercel.app`
   - `CORS_ORIGIN=https://<your-vercel-domain>.vercel.app,http://localhost:5173`

### Frontend on Vercel (`vercel.json`)
1. Import this repository into Vercel (`vercel.json` is pre-configured with `outputDirectory: "frontend"`).
2. `frontend/js/api.js` automatically targets `http://localhost:5000/api` locally and `https://freecoursehub.onrender.com/api` in production (or override via `window.FREECOURSE_API_URL` if deploying the Render backend under a different hostname).
3. Update Render's `CORS_ORIGIN` and `FRONTEND_URL` once your Vercel URL is assigned.
