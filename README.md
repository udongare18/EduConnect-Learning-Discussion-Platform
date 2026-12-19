# EduConnect – Learning & Discussion Platform

EduConnect is a higher-education learning and discussion application built with React, GraphQL, Node.js, and PostgreSQL. It combines course discovery, enrollment and lesson progress with course discussions and learner connections.

> **Implementation status:** the LMS workflows include admin-managed course categories, instructor lesson and quiz management, and an enrolled-student learning workspace with server-scored quiz attempts. Frontend/backend lint, unit, API tests, and the production frontend build pass. PostgreSQL migration/integration checks remain blocked because the dedicated `educonnect_test_db` is not provisioned; no database was created or modified.

## Features implemented

- Student, instructor, and administrator roles with backend authorization.
- Registration/login using bcrypt and JWT; instructor registration requires the configured invitation code.
- Course browsing, search, ID-backed dynamic category filters, enrollment, instructor course/lesson management, and saved lesson progress.
- Admin-managed active/inactive course categories, with associated categories retained and unavailable for new selections when inactive.
- Protected learning workspace with written lessons, optional YouTube/direct video, resume support, and progress indicators.
- Instructor-configurable multiple-choice quizzes, answer-key-protected student queries, timed attempts, backend scoring, history, retries, and required-quiz course completion.
- Course discussions, comments/replies, likes, moderation, follows, and a personalized feed.
- Student, instructor, and administrator dashboard queries backed by PostgreSQL reporting objects.
- Admin user management and moderation controls.
- Responsive React UI with Apollo Client, protected routes, in-memory auth tokens, and optimistic social interactions.
- Parameterized SQL through repository modules, versioned migrations, database functions/triggers/views, and a separate test-database migration guard.

See [docs/implementation-checklist.md](./docs/implementation-checklist.md) for what is implemented, what remains incomplete, and validation status. The approved entity design and deletion rules are in [docs/database-design.md](./docs/database-design.md).

## Architecture

```mermaid
flowchart LR
    Browser[React + React Router] --> Apollo[Apollo Client]
    Apollo -->|GraphQL| Express[Express + Apollo Server]
    Express --> Context[Context: verified JWT identity]
    Context --> Resolver[Schema-first resolvers]
    Resolver --> Service[Services: validation and authorization]
    Service --> Repository[Repositories: parameterized SQL]
    Repository --> Pool[node-postgres pool]
    Pool --> PostgreSQL[(PostgreSQL)]
    PostgreSQL --> SQLAssets[Migrations, views, functions, procedures, triggers]
    Oracle[oracle-plsql-practice] -. separate training material .-> OracleDB[(Oracle)]
```

GraphQL resolvers call services; services enforce business and authorization rules; repositories own SQL. Database constraints provide an additional integrity layer. Multi-statement repository operations use one checked-out PostgreSQL client for their transaction.

## Technology

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 7, JavaScript ES modules, React Router |
| GraphQL client | Apollo Client 4 |
| Backend | Node.js, Express 5, Apollo Server 5 |
| Database | PostgreSQL, `pg`, parameterized SQL and PL/pgSQL |
| Authentication | bcrypt password hashing, signed JWTs |
| Automated testing | Vitest, Testing Library, GraphQL tests, PostgreSQL integration tests |
| Oracle practice | Separate standalone Oracle PL/SQL examples (not executed) |

Pinned package versions are in the root and workspace package manifests. Node.js `v24.11.0` and npm `11.6.1` were available during implementation.

## Project layout

```text
backend/                 Express/Apollo server, services, repositories, tests and scripts
frontend/                React/Vite application, Apollo operations and styles
database/migrations/     Ordered PostgreSQL schema, business rules and reporting migrations
docs/                    Database design and implementation checklist
oracle-plsql-practice/   Standalone Oracle PL/SQL examples, separate from PostgreSQL
```

## Windows setup

### Prerequisites

- Node.js and npm.
- PostgreSQL 16 (or a compatible PostgreSQL release) and credentials with permission to create the two dedicated EduConnect databases.
- VS Code or another JavaScript editor.

### Install and configure

From the workspace root in PowerShell:

```powershell
npm install
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Set local values in `backend\.env`. Do not commit the file:

```dotenv
PORT=4000
DATABASE_URL=postgresql://postgres:your-local-password@localhost:5432/educonnect_db
TEST_DATABASE_URL=postgresql://postgres:your-local-password@localhost:5432/educonnect_test_db
JWT_SECRET=replace-with-a-random-secret-of-at-least-32-characters
JWT_EXPIRES_IN=15m
INSTRUCTOR_INVITE_CODE=replace-with-a-private-development-code
DEMO_PASSWORD=SetADevelopmentOnlyPassword1!
ADMIN_EMAIL=admin@educonnect.local
ADMIN_PASSWORD=SetADevelopmentOnlyPassword1!
FRONTEND_URL=http://localhost:5173
NODE_ENV=development
```

`frontend\.env` contains `VITE_GRAPHQL_URL=http://localhost:4000/graphql`.

The database scripts refuse to target databases other than `educonnect_db` and `educonnect_test_db` respectively. The scripts do not create or alter any other database. Create the dedicated databases only after confirming the PostgreSQL connection and credentials:

```powershell
npm run db:create
npm run db:migrate
npm run db:seed
```

`db:create` creates `educonnect_db` only if it does not already exist. For PostgreSQL integration tests, create the separate `educonnect_test_db` in pgAdmin or with an authorized PostgreSQL account, then run:

```powershell
npm run db:test:migrate
```

No database has been created or modified as part of this implementation. The local PostgreSQL service was available, but usable credentials were not available, so database commands and seed setup remain unverified.

### Run the applications

```powershell
npm run dev
```

Or start either workspace separately:

```powershell
npm run dev:backend
npm run dev:frontend
```

The GraphQL endpoint is `http://localhost:4000/graphql`; Vite serves the frontend on `http://localhost:5173`.

If Apollo Sandbox cannot download its external CDN resources, use the local PowerShell examples in [docs/graphql-testing.md](./docs/graphql-testing.md) to issue GraphQL requests directly.

## Development account

The seed script requires development-only settings and a strong `DEMO_PASSWORD`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. It is restricted to development mode and the dedicated `educonnect_db` target. Admin credentials are supplied through environment variables; never expose or commit them. Configure a separate invitation code for instructor registration.

## GraphQL examples

Send operations to `/graphql`. Registration and course browsing are available as follows:

```graphql
mutation RegisterStudent($input: RegisterInput!) {
  register(input: $input) {
    token
    user { id fullName role }
  }
}
```

```json
{
  "input": {
    "fullName": "Taylor Student",
    "email": "taylor@example.edu",
    "password": "StrongPass1!",
    "confirmPassword": "StrongPass1!",
    "role": "STUDENT"
  }
}
```

```graphql
query BrowseCourses($filter: CourseFilterInput) {
  courses(filter: $filter) {
    nodes { id title difficulty enrollmentCount lessonCount }
    totalCount
    page
    pageSize
  }
}
```

Authenticated examples include `myEnrollments`, `studentDashboard`, `personalizedFeed`, `enrollCourse`, `completeLesson`, `likePost`, and `followUser`. Authorization and ownership are enforced in backend services; the frontend must not be treated as the security boundary.

## Database and SQL work

Migrations are applied in numeric order. The schema includes normalized roles, users and profiles, courses/categories/lessons, enrollments/progress, quizzes and attempts, discussions/comments, likes/follows, and audit records. Database progress is derived from lesson completion and required quiz results, including triggers that recalculate enrollment status after relevant changes. Reporting views and functions support learner, instructor, and platform dashboards; the enrollment reporting procedure validates its sort input before constructing dynamic SQL.

Detailed database design and the ER diagram are in [docs/database-design.md](./docs/database-design.md). The progress-status trigger is in `database/migrations/004_progress_status_trigger.sql`; the incremental quiz and completion migration is `database/migrations/005_learning_assessments.sql`. Previously applied migrations are unchanged.

The current registration, enrollment, completion, discussion, like, follow, feed, Apollo cache, repository, and database-object execution flows are documented in [docs/execution-flows.md](./docs/execution-flows.md).

## Testing and build commands

```powershell
npm run test:frontend
npm run test:api
npm run test
npm run test:db
npm run build
npm run lint
```

The database suite is guarded to connect only to `educonnect_test_db` and wraps its fixtures in rollback-isolated transactions. Run `npm run db:test:migrate` first. The current frontend, backend unit, and GraphQL API suites pass; `npm run build` and `npm run lint` pass. Database migration/integration tests could not run because `educonnect_test_db` does not exist. The production build reports a chunk-size advisory (>500 kB); it does not fail the build.

## Oracle PL/SQL practice

Oracle uses PL/SQL, which is not compatible with PostgreSQL PL/pgSQL. Standalone examples and execution instructions are in [oracle-plsql-practice/README.md](./oracle-plsql-practice/README.md). No Oracle environment was available, so the script has not been executed or verified.

## Screenshots

Screenshots will be added after the UI has been validated in a running application.

## Current limitations and next work

- Provision the dedicated `educonnect_db` and `educonnect_test_db` with an authorized PostgreSQL account, then apply migrations and execute database integration tests.
- Validate the database migration and trigger functions against PostgreSQL; DB runtime verification remains outstanding.
- Add browser-level end-to-end coverage when a provisioned test database and running application are available.
- Refresh validation/security review and resolve any remaining dependency audit findings before describing the application as production-ready.
