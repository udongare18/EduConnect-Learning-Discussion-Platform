import 'dotenv/config';
import pg from 'pg';

const TARGET_DATABASE = 'educonnect_db';
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('Set DATABASE_URL to a connection for educonnect_db first.');
}

const target = new URL(connectionString);
const configuredDatabase = decodeURIComponent(target.pathname.replace(/^\//, ''));

if (configuredDatabase !== TARGET_DATABASE) {
  throw new Error(
    `Database setup is restricted to ${TARGET_DATABASE}; DATABASE_URL targets ${configuredDatabase || '(empty)'}.`,
  );
}

target.pathname = '/postgres';
const client = new pg.Client({ connectionString: target.toString() });

try {
  await client.connect();
  const result = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
    TARGET_DATABASE,
  ]);

  if (result.rowCount > 0) {
    console.log(`${TARGET_DATABASE} already exists; it was left unchanged.`);
  } else {
    await client.query(`CREATE DATABASE ${TARGET_DATABASE}`);
    console.log(`Created dedicated database ${TARGET_DATABASE}.`);
  }
} finally {
  await client.end();
}
