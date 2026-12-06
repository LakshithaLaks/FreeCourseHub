# FreeCourse Hub 🎓

**Learn New Skills. Explore Free Courses. Build Your Future.**

FreeCourse Hub is a web-based learning platform that allows learners to explore free courses, enroll in their preferred courses, and access structured weekly syllabuses in one place.

The platform provides a simple and user-friendly learning experience with course discovery, domain-based filtering, and enrollment management.

## ✨ Features

- **Course Catalog:** Explore a collection of free online courses.
- **Course Search:** Find courses using keywords.
- **Domain Filtering:** Browse courses based on learning domains.
- **Course Details:** View course descriptions, duration, provider, and other information.
- **Course Enrollment:** Enroll in available courses.
- **Enrolled Courses:** View your enrolled courses.
- **Weekly Syllabus:** Access course topics organized week by week.
- **RESTful API:** Backend APIs for course management.
- **Database Integration:** Store course and syllabus information using Supabase PostgreSQL.
- **Responsive Design:** Access the platform on desktop and mobile devices.

## 🛠️ Technologies Used

### Frontend
- HTML5
- CSS3
- JavaScript

### Backend
- Node.js
- Express.js
- RESTful APIs

### Database
- Supabase
- PostgreSQL

### Development Tools
- Visual Studio Code
- Git and GitHub
- Postman

## 📁 Project Structure

```text
FreeCourse-Hub/
│
├── backend/
│   ├── sql/
│   ├── src/
│   ├── tests/
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
│
├── docs/
│
├── frontend/
│   ├── css/
│   ├── js/
│   ├── about.html
│   ├── contact.html
│   ├── courses.html
│   ├── index.html
│   ├── syllabus.html
│   └── package.json
│
├── API_DOCUMENTATION.md
├── README.md
└── .gitignore
```

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd courses
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file inside the backend folder and configure your environment variables using `.env.example`.

Add your Supabase project URL and required secret key securely.

Start the backend:

```bash
npm start
```

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
```

Start the frontend using the development command configured in `frontend/package.json`.

Open the local frontend URL shown in your terminal.

## 🔐 Environment Variables

Configure the required variables in `backend/.env`.

Example:

```env
PORT=5000
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_secret_key
```

**Security:** Never upload `.env` files or secret keys to GitHub. Use environment variables in your deployment platform.

## 🗄️ Database

FreeCourse Hub uses Supabase PostgreSQL to manage course-related information.

Main database tables:

- `courses` – Stores course details.
- `course_weeks` – Stores weekly syllabus headings.
- `course_topics` – Stores topics under each week.
- `enrollments` – Stores enrollment records when enrollment is connected to the database.

SQL setup files are available in `backend/sql/`.

## 📡 API Documentation

API endpoint details, request formats, and response examples are documented in:

`API_DOCUMENTATION.md`

## 🚀 Deployment

The project is intended to be deployed using:

- **Frontend:** Vercel
- **Backend:** Render
- **Database:** Supabase

## 🎯 Project Objective

The main objective of FreeCourse Hub is to make free learning opportunities easier to discover and access through a simple online platform.

## 👩‍💻 Developer

**Lakshitha S**

Computer Science and Engineering Student

---

*FreeCourse Hub – Learn Today, Grow Tomorrow.*
