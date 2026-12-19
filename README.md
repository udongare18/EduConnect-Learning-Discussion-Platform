# EduConnect – Learning & Discussion Platform

## Project Overview

EduConnect is a full-stack EdTech application designed to provide an interactive learning and collaborative discussion platform.

The application supports three user roles: **Administrator, Instructor, and Student**. It allows users to manage courses, access learning materials, attempt quizzes, track learning progress, and interact with other learners through community discussions.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, JavaScript, React Router, CSS |
| Backend | Node.js, Express.js, Apollo Server |
| API | GraphQL, Apollo Client |
| Database | PostgreSQL, SQL, PL/pgSQL |
| Security | JWT, bcrypt, Role-Based Authorization |
| Testing | Vitest, React Testing Library |
| Version Control | Git, GitHub |

## Key Functionalities

### Administrator
- Dashboard and platform management.
- User and category management.
- Reporting and content moderation.

### Instructor
- Create, manage, and publish courses.
- Add lessons with written content and video resources.
- Create quizzes and configure passing criteria.
- Monitor student enrollments and progress.

### Student
- Registration and secure login.
- Browse, search, and filter courses.
- Enroll in courses and access learning materials.
- Attempt quizzes and track course completion.

### Community
- Create discussion posts and comments.
- Like and unlike posts.
- Follow and unfollow learners.
- Access personalized feeds.

## Technical Implementation

- **GraphQL:** Queries, mutations, schemas, resolvers, and error handling.
- **Apollo Client:** API communication, caching, and authentication integration.
- **PostgreSQL:** Relational database design, constraints, and transactions.
- **SQL:** Joins, aggregations, filtering, sorting, pagination, and reporting.
- **PL/pgSQL:** Database functions, procedures, and triggers.
- **Database Migrations:** Version-controlled database schema management.
- **Security:** JWT authentication, password hashing, input validation, and role-based authorization.
- **Testing:** Frontend, backend, GraphQL API, and database test cases.

## Application Architecture

    React Frontend
          ↓
    Apollo Client
          ↓
    GraphQL API
          ↓
    Resolver Layer
          ↓
    Service Layer
          ↓
    Repository Layer
          ↓
    PostgreSQL Database

## Project Structure

    Assignment-2/
    ├── frontend/     React UI and Apollo Client
    ├── backend/      GraphQL, services and repositories
    ├── database/     SQL and PL/pgSQL migrations
    └── README.md     Project documentation

## Assignment 1 vs Assignment 2

| Assignment 1 – LearnWell | Assignment 2 – EduConnect |
|---|---|
| REST API | GraphQL |
| MongoDB | PostgreSQL |
| Document-based database | Relational database |
| Mongoose | SQL and Repository Pattern |
| Learning Management System | Learning and Discussion Platform |

## Developer

**Unnati Dongare**  
Junior Software Engineer  
Assignment 2 – Ellucian Training
