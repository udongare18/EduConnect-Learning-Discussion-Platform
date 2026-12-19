# EduConnect – Learning & Discussion Platform (EdTech)

## 1. Project Overview

EduConnect is a full-stack educational learning and discussion platform developed using React.js, Node.js, Express.js, GraphQL, Apollo Client, PostgreSQL, SQL, and PL/pgSQL.

The main objective of this application is to provide a centralized platform where administrators manage educational resources, instructors create and manage courses, and students enroll in courses, access learning materials, attempt quizzes, and track their learning progress.

Unlike a traditional Learning Management System, EduConnect also focuses on collaborative learning through community discussions, comments, likes, follow-unfollow functionality, and personalized feeds.

## 2. Technology Stack

| Technology | Purpose |
|---|---|
| React.js | Component-based frontend development |
| JavaScript | Application logic |
| React Router | Navigation and protected routes |
| Apollo Client | GraphQL integration and caching |
| Node.js | Backend runtime environment |
| Express.js | Backend application framework |
| Apollo Server | GraphQL API implementation |
| GraphQL | Queries, mutations and data fetching |
| PostgreSQL | Relational database management |
| SQL | Database operations and reporting |
| PL/pgSQL | Database functions, procedures and triggers |
| JWT | Secure user authentication |
| bcrypt | Password hashing |
| DataLoader | GraphQL data-loading optimization |
| Vitest | Automated testing |
| ESLint and Prettier | Code quality and formatting |
| Git and GitHub | Version control |

## 3. Authentication and Authorization

- User registration and login.
- Email and password validation.
- Duplicate email prevention.
- Strong password validation.
- Invitation code verification for instructor registration.
- Secure password hashing using bcrypt.
- JWT-based authentication.
- Role-based authorization.
- Protected frontend routes.
- Authentication state management using React Context API.
- Logout and session management.

The application supports three roles: **Administrator, Instructor, and Student**.

## 4. Administrator Module

The administrator is responsible for managing and monitoring the overall platform.

### Functionalities

- Administrator dashboard.
- User management.
- Dynamic course category management.
- Course and enrollment monitoring.
- Platform reporting.
- Community content moderation.

Course categories are stored in PostgreSQL and dynamically displayed in course creation forms and course catalog filters instead of being hardcoded.

## 5. Instructor Module

The instructor is responsible for creating educational content and managing student learning activities.

### Course Management

- Create and manage courses.
- Add course titles, descriptions, categories, and difficulty levels.
- Define learning objectives.
- Manage course publication status.

### Lesson Management

- Create and manage course lessons.
- Add lesson titles and descriptions.
- Provide written learning content.
- Add optional video resources.
- Configure lesson duration and sequence.

### Quiz Management

- Create multiple-choice quizzes.
- Configure questions and answer options.
- Define correct answers and passing criteria.
- Configure timed assessments.
- Manage course assessment requirements.

The backend handles quiz evaluation and protects correct answers from unauthorized student access.

## 6. Student Module

The student module provides a complete learning experience, from course discovery to course completion.

### Course Discovery and Enrollment

- Browse published courses.
- Search courses using keywords.
- Filter courses by category and difficulty.
- View course details and learning objectives.
- Enroll in available courses.
- Prevent duplicate enrollments.

### Learning Workspace

- Access enrolled courses.
- Start or continue learning.
- View written lesson content.
- Access video learning resources.
- Navigate between lessons.
- Mark lessons as completed.
- Track learning progress.

### Quiz and Course Completion

- Attempt course quizzes.
- Submit assessment answers.
- View quiz scores and passing status.
- Track completed and pending lessons.
- Monitor overall course completion.

Course completion considers lesson progress and required assessment results.

## 7. Community and Discussion Module

EduConnect provides social learning features that allow students to interact and collaborate with other learners.

- Create and view discussion posts.
- Participate in course-related discussions.
- Add comments and replies.
- Like and unlike discussion posts.
- Follow and unfollow other learners.
- Access personalized community feeds.

Social relationships and discussion activities are maintained in PostgreSQL.

## 8. GraphQL Implementation

Unlike Assignment 1, which used REST APIs, this application uses GraphQL for frontend and backend communication.

### GraphQL Concepts Implemented

- GraphQL schemas and type definitions.
- Queries for retrieving application data.
- Mutations for creating and updating data.
- Resolvers for processing client requests.
- GraphQL context for authentication.
- Custom scalar types.
- Centralized GraphQL error handling.
- DataLoader for batching and caching related data requests.

### Apollo Client

Apollo Client is used on the frontend to communicate with the GraphQL server.

It handles:

- GraphQL queries and mutations.
- Client-side data caching.
- Authentication headers.
- Loading and error states.
- Updating application data after mutations.

GraphQL allows the frontend to request only the required fields instead of receiving unnecessary response data.

## 9. PostgreSQL Database Implementation

PostgreSQL is used to maintain structured and relational application data.

### Major Database Entities

| Entity | Purpose |
|---|---|
| Roles and Users | Authentication and authorization |
| User Profiles | Learner information |
| Categories | Course classification |
| Courses | Educational course information |
| Lessons | Course learning materials |
| Enrollments | Student-course relationships |
| Progress | Lesson completion tracking |
| Quizzes and Questions | Course assessments |
| Quiz Attempts | Assessment results |
| Discussions and Comments | Community conversations |
| Likes and Follows | Social interactions |

### SQL Concepts Implemented

- CRUD operations.
- INNER JOIN and LEFT JOIN.
- Filtering and sorting.
- Aggregate functions and GROUP BY.
- Subqueries.
- Pagination using LIMIT and OFFSET.
- Primary and foreign keys.
- Unique and check constraints.
- Parameterized SQL queries.
- Database transactions.
- Reporting views.

## 10. PL/pgSQL Implementation

PL/pgSQL is PostgreSQL's procedural programming language, used to implement database-level business logic.

### Database Functions

Used to encapsulate reusable database calculations and business logic.

### Stored Procedures

Used to organize database operations and reporting logic.

### Database Triggers

Used to automatically execute database logic when relevant records are inserted or updated.

For example, progress-related trigger logic helps maintain enrollment completion status when learning records change.

### Database Views

Used to provide structured reporting information for student, instructor, and administrator dashboards.

## 11. Database Migration Management

The application maintains database schema changes through version-controlled SQL migration files.

| Migration File | Purpose |
|---|---|
| 001_core_schema.sql | Creates the initial relational database schema |
| 002_database_rules.sql | Implements database-level business rules |
| 003_reporting.sql | Creates reporting-related database objects |
| 004_progress_status_trigger.sql | Implements progress-status trigger logic |
| 005_learning_assessments.sql | Adds learning assessment enhancements |

Database migrations ensure consistent database setup without manually creating tables through pgAdmin.

## 12. Application Architecture

The application follows a layered architecture to maintain separation of concerns.

    React Frontend
          ↓
    Apollo Client
          ↓
    GraphQL Query / Mutation
          ↓
    Express + Apollo Server
          ↓
    GraphQL Context
          ↓
    Resolver Layer
          ↓
    Service Layer
          ↓
    Repository Layer
          ↓
    PostgreSQL Database

### Layer Responsibilities

| Layer | Responsibility |
|---|---|
| Frontend | User interface and user interactions |
| Apollo Client | GraphQL communication and caching |
| GraphQL Schema | Defines the API contract |
| Resolver | Receives requests and calls services |
| Service | Business logic and validation |
| Repository | SQL queries and database operations |
| Database | Data storage, constraints and database logic |

### Repository Pattern

The repository pattern separates database access logic from business logic, improving code maintainability, reusability, and testability.

## 13. Security Implementation

- JWT-based authentication.
- bcrypt password hashing.
- Role-based access control.
- Backend input validation.
- Protected GraphQL operations.
- Parameterized SQL queries to prevent SQL injection.
- Resource ownership validation.
- Secure quiz evaluation.
- Database constraints and transactions.
- Environment-based configuration.
- Sensitive credentials excluded from GitHub.

## 14. User Interface

The application provides a modern educational user interface with:

- Responsive landing page.
- Role-specific dashboards.
- Interactive course cards.
- Course search and filtering.
- Organized learning workspace.
- Quiz interface.
- Community discussion interface.
- Light and dark mode.
- Loading states and user-friendly error messages.

## 15. Project Structure

    EduConnect/
    ├── backend/
    │   ├── scripts/
    │   ├── src/
    │   │   ├── config/
    │   │   ├── graphql/
    │   │   │   ├── schemas/
    │   │   │   ├── resolvers/
    │   │   │   ├── dataloaders/
    │   │   │   └── scalars/
    │   │   ├── services/
    │   │   ├── repositories/
    │   │   └── utils/
    │   └── tests/
    │
    ├── database/
    │   └── migrations/
    │
    ├── frontend/
    │   └── src/
    │       ├── apollo/
    │       ├── context/
    │       ├── graphql/
    │       ├── utils/
    │       ├── App.jsx
    │       └── styles.css
    │
    ├── package.json
    ├── .gitignore
    └── README.md

## 16. Testing and Code Quality

The project includes:

- Frontend component testing.
- Backend service-layer unit testing.
- GraphQL API testing.
- PostgreSQL database integration test cases.
- Authentication and authorization testing.
- Input validation testing.
- ESLint and Prettier configuration.
- Production build validation.

Complete end-to-end and database integration validation should be confirmed against the latest application version.

## 17. Application Setup

### Install Dependencies

    npm install

### Environment Configuration

Create the backend and frontend environment files using the provided `.env.example` files and configure the required database connection and authentication values.

### Database Setup

    npm run db:migrate
    npm run db:seed

### Start Application

    npm run dev

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| GraphQL API | http://localhost:4000/graphql |

## 18. Assignment 1 vs Assignment 2

| Assignment 1 – LearnWell LMS | Assignment 2 – EduConnect |
|---|---|
| React.js | React.js |
| Node.js and Express.js | Node.js, Express.js and Apollo Server |
| REST API | GraphQL API |
| MongoDB | PostgreSQL |
| Document-based database | Relational database |
| Mongoose | SQL and Repository Pattern |
| Application-level business logic | Application and database-level logic |
| Course and quiz management | Course, quiz and community management |
| MongoDB schemas | Version-controlled SQL migrations |
| Learning Management System | Learning and Discussion Platform |

## 19. Learning Outcomes

Through this assignment, I gained practical experience in:

- Full-stack application development using React and GraphQL.
- Apollo Client and Apollo Server integration.
- Relational database design using PostgreSQL.
- SQL queries, joins, aggregations, and reporting.
- PL/pgSQL functions, procedures, and triggers.
- Database migration management.
- Repository pattern and layered architecture.
- Authentication, authorization, and database security.
- Automated testing and code quality.
- Git and GitHub version control.

