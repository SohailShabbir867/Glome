// pm2 settings for the GLOME API. deploy.sh starts and reloads it with: pm2 startOrReload deploy/ecosystem.config.cjs
const path = require('node:path');

module.exports = {
  apps: [
    {
      name: process.env.PM2_NAME || 'glome-server',
      cwd: path.resolve(__dirname, '..'),
      script: 'server/src/server.js',
      // Exactly one copy: the background jobs & cron run once, and live socket/chat connections stay in memory.
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '800M',
      kill_timeout: 8000,
      time: true,
      error_file: 'logs/pm2-error.log',
      out_file: 'logs/pm2-out.log',
      merge_logs: true,
      env: {
        NODE_ENV: 'production',
        PORT: process.env.API_PORT || 5007,
      },
    },
  ],
};

