# 🎓 FreeCourseHub

### Learn New Skills. Explore Free Courses. Build Your Future.

FreeCourseHub is a web-based learning platform that helps learners discover free courses, enroll in their preferred courses, and explore structured weekly syllabuses.

The platform provides a simple and user-friendly learning experience with course search, domain filtering, course details, and enrollment management.

## ✨ Features

- **Course Catalog** – Browse available free courses.
- **Course Search** – Find courses using keywords.
- **Domain Filtering** – Explore courses by learning domain.
- **Course Details** – View course descriptions, providers, and duration.
- **Course Enrollment** – Enroll in preferred courses.
- **Enrolled Courses** – View enrolled courses.
- **Weekly Syllabus** – Explore weekly course topics.
- **RESTful API** – Backend APIs for course operations.
- **Database Integration** – Store course and syllabus information using Supabase PostgreSQL.
- **Responsive Design** – User-friendly interface for different screen sizes.

## 🛠️ Technologies Used

| Category | Technologies |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Node.js, Express.js |
| Database | Supabase, PostgreSQL |
| API Testing | Postman |
| Version Control | Git, GitHub |
| Code Editor | Visual Studio Code |

## 📁 Project Structure

```text
FreeCourseHub/
│
├── backend/
│   ├── sql/
│   │   ├── migration_owned_courses_and_enrollments.sql
│   │   ├── supabase_setup.sql
│   │   └── syllabus_schema_and_seed.sql
│   │
│   ├── src/
│   ├── tests/
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
│
├── docs/
│   └── FreeCourse_Hub.postman_collection.json
│
├── frontend/
│   ├── css/
│   ├── js/
│   ├── about.html
│   ├── contact.html
│   ├── courses.html
│   ├── index.html
│   ├── syllabus.html
│   ├── package.json
│   └── server.js
│
├── API_DOCUMENTATION.md
├── README.md
└── .gitignore
```

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/LakshithaLaks/FreeCourseHub.git
cd FreeCourseHub
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file inside the backend folder using `.env.example` as a reference.

Configure your Supabase credentials:

```env
PORT=5000
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_secret_key
```

Start the backend:

```bash
npm start
```

### 3. Frontend Setup

Open a new terminal:

```bash
cd frontend
npm install
```

Run the frontend using the development command configured in `frontend/package.json`.

## 🗄️ Database

FreeCourseHub uses Supabase PostgreSQL.

Main database tables:

- `courses` – Stores course information.
- `course_weeks` – Stores weekly syllabus headings.
- `course_topics` – Stores weekly learning topics.
- `enrollments` – Stores enrollment records when database-backed enrollment is enabled.

Database SQL scripts are available in `backend/sql/`.

## 📡 API Documentation

API documentation is available in:

`API_DOCUMENTATION.md`

A Postman collection is available in:

`docs/FreeCourse_Hub.postman_collection.json`

## 🚀 Deployment

The project deployment architecture:

- **Frontend:** Vercel
- **Backend:** Render
- **Database:** Supabase

## 🎯 Project Objective

The objective of FreeCourseHub is to make free learning opportunities easier to discover and access through a simple and organized online learning platform.

## 👩‍💻 Developer

**Lakshitha S**

Computer Science and Engineering Student

## 📄 License

This project is developed for educational and learning purposes.

---

**FreeCourseHub – Learn Today, Grow Tomorrow.**
