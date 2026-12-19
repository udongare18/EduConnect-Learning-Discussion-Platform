import 'dotenv/config';
import { afterAll, beforeAll } from 'vitest';
import pg from 'pg';

const database = process.env.TEST_DATABASE_URL;
if (!database) {
  throw new Error('TEST_DATABASE_URL is required for PostgreSQL integration tests.');
}

const databaseName = decodeURIComponent(new URL(database).pathname.replace(/^\//, ''));
if (databaseName !== 'educonnect_test_db') {
  throw new Error(
    `Database tests are restricted to educonnect_test_db; refusing to connect to ${databaseName || '(empty)'}.`,
  );
}

export const testPool = new pg.Pool({
  connectionString: database,
  max: 4,
  connectionTimeoutMillis: 5000,
});

beforeAll(async () => {
  const result = await testPool.query(
    `SELECT name
     FROM public.schema_migrations
     ORDER BY name`,
  );
  const expected = [
    '001_core_schema.sql',
    '002_database_rules.sql',
    '003_reporting.sql',
    '004_progress_status_trigger.sql',
    '005_learning_assessments.sql',
  ];
  const applied = new Set(result.rows.map((row) => row.name));
  const missing = expected.filter((name) => !applied.has(name));
  if (missing.length) {
    throw new Error(
      `Apply test database migrations first: npm run db:test:migrate (${missing.join(', ')} missing).`,
    );
  }
});

afterAll(async () => {
  await testPool.end();
});
