import 'dotenv/config';
import { createApp } from './app.js';
import { pool } from './config/database.js';

const port = Number(process.env.PORT || 4000);
const app = await createApp();
const httpServer = app.listen(port, '127.0.0.1', () => {
  console.log(`EduConnect GraphQL API listening on http://127.0.0.1:${port}/graphql`);
});

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}; shutting down EduConnect.`);
  httpServer.close(async (error) => {
    if (error) {
      console.error('HTTP server shutdown failed:', error.message);
      process.exitCode = 1;
    }
    await app.locals.apollo.stop();
    await pool.end();
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
