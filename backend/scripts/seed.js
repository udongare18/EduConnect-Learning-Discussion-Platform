import 'dotenv/config';
import bcrypt from 'bcrypt';
import pg from 'pg';

const TARGET_DATABASE = 'educonnect_db';
const connectionString = process.env.DATABASE_URL;
const demoPassword = process.env.DEMO_PASSWORD;
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD;

if (process.env.NODE_ENV !== 'development') {
  throw new Error(
    'Development seed data may only be loaded with NODE_ENV=development.',
  );
}

if (!connectionString) {
  throw new Error('DATABASE_URL must be configured before seeding.');
}

const database = decodeURIComponent(
  new URL(connectionString).pathname.replace(/^\//, ''),
);

if (database !== TARGET_DATABASE) {
  throw new Error(
    `Development seeding is restricted to ${TARGET_DATABASE}; refusing to modify ${database || '(empty)'}.`,
  );
}

if (
  !demoPassword ||
  !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(demoPassword)
) {
  throw new Error(
    'Set DEMO_PASSWORD to a development-only password with uppercase, lowercase, number, and special character.',
  );
}

if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
  throw new Error(
    'Set ADMIN_EMAIL to a valid email address for the development administrator.',
  );
}

if (
  !adminPassword ||
  !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(adminPassword)
) {
  throw new Error(
    'Set ADMIN_PASSWORD to a development-only password with uppercase, lowercase, number, and special character.',
  );
}

const client = new pg.Client({ connectionString });
let connected = false;
let transactionOpen = false;
const demoUsers = [
  {
    email: 'student@educonnect.local',
    fullName: 'Jordan Lee',
    role: 'student',
  },
  {
    email: 'instructor@educonnect.local',
    fullName: 'Dr. Morgan Chen',
    role: 'instructor',
  },
];

const categories = [
  { name: 'Computer Science', slug: 'computer-science' },
  { name: 'Data & Analytics', slug: 'data-analytics' },
  { name: 'Academic Skills', slug: 'academic-skills' },
];

const courseSamples = [
  {
    title: 'Foundations of Data Literacy',
    description:
      'Build confidence interpreting datasets, asking sound questions, and communicating evidence.',
    category: 'Data & Analytics',
    difficulty: 'beginner',
    minutes: 180,
    objectives: [
      'Interpret common data summaries and visualizations.',
      'Identify limitations and bias in a dataset.',
      'Communicate a data-supported conclusion.',
    ],
    lessons: [
      {
        title: 'Asking questions with data',
        minutes: 25,
        description:
          'Turn a broad topic into a question that can be answered with evidence.',
        content:
          'Start by naming the decision or claim you want to examine. Make the question specific about the population, outcome, and time period, then identify what data could answer it. Before collecting data, check whether the question is measurable and whether the available data can represent the people or events you care about.',
      },
      {
        title: 'Reading tables and charts',
        minutes: 35,
        description:
          'Interpret common summaries and visualizations without losing their context.',
        content:
          'Read the title, units, labels, and source before comparing values. Averages can hide variation, while a truncated axis can make a small difference look large. Describe the pattern you can see, then distinguish that observation from any explanation you infer.',
      },
      {
        title: 'Evidence, uncertainty, and bias',
        minutes: 40,
        description:
          'Evaluate how uncertainty and data collection choices shape a conclusion.',
        content:
          'Every estimate has uncertainty, and every dataset reflects choices about who or what was measured. Look for missing observations, unbalanced samples, and definitions that could shift the result. State what the evidence supports, what remains uncertain, and what additional information would strengthen the conclusion.',
      },
    ],
  },
  {
    title: 'Programming Concepts with JavaScript',
    description:
      'Explore variables, functions, and problem decomposition through practical examples.',
    category: 'Computer Science',
    difficulty: 'beginner',
    minutes: 240,
    objectives: [
      'Use variables and basic expressions.',
      'Break a problem into reusable functions.',
      'Apply conditionals and loops to small programs.',
    ],
    lessons: [
      {
        title: 'Values and variables',
        minutes: 30,
        description:
          'Work with JavaScript values, variable declarations, and simple expressions.',
        content:
          'JavaScript values include strings, numbers, booleans, and objects. Use `const` when a binding should not be reassigned and `let` when it must change. Combine values with expressions, and check types and boundary cases rather than relying on assumptions about user input.',
      },
      {
        title: 'Functions and decomposition',
        minutes: 45,
        description:
          'Break a larger problem into small functions with clear responsibilities.',
        content:
          'A function packages a focused operation so it can be named, reused, and tested. Define its inputs as parameters and return the result instead of changing unrelated state. When a task feels too large, separate it into steps, give each step a clear contract, and compose the functions to solve the original problem.',
      },
      {
        title: 'Decisions and iteration',
        minutes: 50,
        description: 'Use conditionals and loops to handle choices and repeated work.',
        content:
          'Use `if` and `else` to select a path based on a boolean condition. Use a loop when a step must repeat, and make sure its stopping condition will eventually be reached. Trace a few example inputs by hand to check the branch taken, the values changed, and the final result.',
      },
    ],
  },
];

try {
  await client.connect();
  connected = true;
  await client.query('BEGIN');
  transactionOpen = true;

  for (const role of ['student', 'instructor', 'admin']) {
    await client.query(
      'INSERT INTO roles (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
      [role],
    );
  }

  const adminPasswordHash = await bcrypt.hash(adminPassword, 12);
  const admin = await client.query(
    `INSERT INTO users (role_id, email, password_hash, full_name)
     SELECT roles.id, $1, $2, 'EduConnect Administrator'
     FROM roles
     WHERE roles.name = 'admin'
     ON CONFLICT (lower(email)) DO NOTHING
     RETURNING id`,
    [adminEmail, adminPasswordHash],
  );
  let adminUserId = admin.rows[0]?.id;
  if (admin.rowCount === 0) {
    const existingAdmin = await client.query(
      `SELECT users.id, roles.name AS role
       FROM users
       JOIN roles ON roles.id = users.role_id
       WHERE users.email = $1`,
      [adminEmail],
    );
    if (existingAdmin.rows[0]?.role !== 'admin') {
      throw new Error(
        'ADMIN_EMAIL is already used by a non-administrator account; choose a different address.',
      );
    }
    adminUserId = existingAdmin.rows[0].id;
  }
  await client.query(
    'INSERT INTO user_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
    [adminUserId],
  );

  for (const category of categories) {
    await client.query(
      `INSERT INTO categories (name, slug)
       VALUES ($1, $2)
       ON CONFLICT (slug) DO NOTHING`,
      [category.name, category.slug],
    );
  }

  const passwordHash = await bcrypt.hash(demoPassword, 12);
  const users = {};

  for (const user of demoUsers) {
    const result = await client.query(
      `INSERT INTO users (role_id, email, password_hash, full_name)
       SELECT roles.id, $1, $2, $3
       FROM roles
       WHERE roles.name = $4
       ON CONFLICT (lower(email)) DO UPDATE
       SET full_name = EXCLUDED.full_name
       RETURNING id`,
      [user.email, passwordHash, user.fullName, user.role],
    );
    users[user.role] = result.rows[0].id;

    await client.query(
      'INSERT INTO user_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
      [users[user.role]],
    );
  }

  for (const sample of courseSamples) {
    const existing = await client.query(
      'SELECT id FROM courses WHERE instructor_id = $1 AND title = $2',
      [users.instructor, sample.title],
    );

    let courseId = existing.rows[0]?.id;

    if (!courseId) {
      const created = await client.query(
        `INSERT INTO courses (
           instructor_id, category_id, title, description, difficulty,
           estimated_minutes, is_published
         )
         SELECT $1, categories.id, $3, $4, $5, $6, true
         FROM categories
         WHERE categories.name = $2
         RETURNING id`,
        [
          users.instructor,
          sample.category,
          sample.title,
          sample.description,
          sample.difficulty,
          sample.minutes,
        ],
      );
      courseId = created.rows[0].id;

      for (const [position, objective] of sample.objectives.entries()) {
        await client.query(
          `INSERT INTO course_objectives (course_id, position, objective)
           VALUES ($1, $2, $3)`,
          [courseId, position + 1, objective],
        );
      }

      for (const [position, lesson] of sample.lessons.entries()) {
        await client.query(
          `INSERT INTO lessons (
             course_id, title, description, content, estimated_minutes, sequence_number
           )
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            courseId,
            lesson.title,
            lesson.description,
            lesson.content,
            lesson.minutes,
            position + 1,
          ],
        );
      }
    }

    for (const [position, lesson] of sample.lessons.entries()) {
      await client.query(
        `UPDATE lessons
         SET description = CASE
               WHEN length(btrim(description)) = 0 THEN $4
               ELSE description
             END,
             content = CASE
               WHEN length(btrim(content)) = 0 THEN $5
               ELSE content
             END
         WHERE course_id = $1
           AND title = $2
           AND sequence_number = $3
           AND (length(btrim(description)) = 0 OR length(btrim(content)) = 0)`,
        [courseId, lesson.title, position + 1, lesson.description, lesson.content],
      );
    }

    await client.query(
      `INSERT INTO enrollments (student_id, course_id)
       VALUES ($1, $2)
       ON CONFLICT (student_id, course_id) DO NOTHING`,
      [users.student, courseId],
    );
  }

  await client.query('COMMIT');
  transactionOpen = false;
  console.log(
    'Development roles, demo learners, course catalog, lessons, and student enrollments are ready.',
  );
  console.log(
    'Demo accounts: student@educonnect.local and instructor@educonnect.local. Password is the configured DEMO_PASSWORD.',
  );
} catch (error) {
  if (transactionOpen) {
    await client.query('ROLLBACK');
  }
  throw error;
} finally {
  if (connected) {
    await client.end();
  }
}
