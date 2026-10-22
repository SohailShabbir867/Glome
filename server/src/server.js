import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { ensureDefaults } from './bootstrap.js';
import { startScheduler, stopScheduler } from './jobs/scheduler.js';
import { logger } from './utils/logger.js';

// We use a plain http server (not app.listen) so Socket.IO can attach to it later.
const server = http.createServer(app);

const start = async () => {
  await connectDB();
  await ensureDefaults();
  if (env.CRON_ENABLED) startScheduler();
  server.listen(env.PORT, () => {
    logger.info(`Glome API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
};

let shuttingDown = false;
const shutdown = (signal, exitCode = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received, shutting down...`);

  // If connections hang around, do not wait forever.
  setTimeout(() => process.exit(exitCode || 1), 10000).unref();

  server.close(async () => {
    await stopScheduler();
    await disconnectDB();
    process.exit(exitCode);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection:', reason);
  shutdown('unhandledRejection', 1);
});

start().catch((err) => {
  logger.error('Failed to start server:', err);
  process.exit(1);
});
