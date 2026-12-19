import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const TEST_DATABASE = 'educonnect_test_db';
const connectionString = process.env.TEST_DATABASE_URL;

if (!connectionString) {
  throw new Error('TEST_DATABASE_URL must be configured before migrating the test database.');
}

const database = decodeURIComponent(
  new URL(connectionString).pathname.replace(/^\//, ''),
);
if (database !== TEST_DATABASE) {
  throw new Error(
    `Test migrations are restricted to ${TEST_DATABASE}; refusing to modify ${database || '(empty)'}.`,
  );
}

const directory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../database/migrations',
);
const migrations = (await readdir(directory))
  .filter((name) => /^\d+_[a-z0-9_]+\.sql$/.test(name))
  .sort();
const client = new pg.Client({ connectionString });
let connected = false;

try {
  await client.connect();
  connected = true;
  await client.query('SELECT pg_advisory_lock($1)', [74120316]);
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  for (const name of migrations) {
    const applied = await client.query(
      'SELECT 1 FROM public.schema_migrations WHERE name = $1',
      [name],
    );
    if (applied.rowCount) continue;

    await client.query('BEGIN');
    try {
      await client.query(await readFile(path.join(directory, name), 'utf8'));
      await client.query('INSERT INTO public.schema_migrations (name) VALUES ($1)', [
        name,
      ]);
      await client.query('COMMIT');
      console.log(`Applied ${name} to ${TEST_DATABASE}.`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw new Error(`Test migration ${name} failed: ${error.message}`, {
        cause: error,
      });
    }
  }
} finally {
  if (connected) {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [74120316]);
    } finally {
      await client.end();
    }
  }
}
