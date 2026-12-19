import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const TARGET_DATABASE = 'educonnect_db';
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL must be configured before running migrations.');
}

const database = decodeURIComponent(
  new URL(connectionString).pathname.replace(/^\//, ''),
);

if (database !== TARGET_DATABASE) {
  throw new Error(
    `Migrations are restricted to ${TARGET_DATABASE}; refusing to modify ${database || '(empty)'}.`,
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
const advisoryLockId = 74120315;
let connected = false;

try {
  await client.connect();
  connected = true;
  await client.query('SELECT pg_advisory_lock($1)', [advisoryLockId]);
  await client.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  for (const name of migrations) {
    const alreadyApplied = await client.query(
      'SELECT 1 FROM public.schema_migrations WHERE name = $1',
      [name],
    );

    if (alreadyApplied.rowCount > 0) {
      console.log(`Skipped already-applied migration ${name}.`);
      continue;
    }

    const sql = await readFile(path.join(directory, name), 'utf8');
    await client.query('BEGIN');

    try {
      await client.query(sql);
      await client.query('INSERT INTO public.schema_migrations (name) VALUES ($1)', [
        name,
      ]);
      await client.query('COMMIT');
      console.log(`Applied migration ${name}.`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw new Error(`Migration ${name} failed: ${error.message}`, {
        cause: error,
      });
    }
  }
} finally {
  if (connected) {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [advisoryLockId]);
    } finally {
      await client.end();
    }
  }
}
