import cron from 'node-cron';
import { JOBS, runJob } from './automations.js';
import { logger } from '../utils/logger.js';

const tasks = [];

// Starts every automation on its schedule. Called once when the server boots.
export const startScheduler = () => {
  for (const [name, job] of Object.entries(JOBS)) {
    // `noOverlap` stops a slow run from stacking up behind itself.
    const task = cron.schedule(job.cron, () => runJob(name), {
      name,
      noOverlap: true,
      timezone: 'Asia/Karachi',
    });
    tasks.push(task);
  }
  logger.info(`Scheduler started with ${tasks.length} automations`);
};

export const stopScheduler = async () => {
  await Promise.all(tasks.map((t) => t.stop()));
  tasks.length = 0;
};
