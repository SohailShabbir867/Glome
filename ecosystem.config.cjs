const path = require('path');
const fs = require('fs');

// Load environment from root and/or server directory
const envFiles = [path.join(__dirname, '.env'), path.join(__dirname, 'server', '.env')];
for (const file of envFiles) {
  if (fs.existsSync(file)) {
    require('dotenv').config({ path: file });
  }
}

module.exports = {
  apps: [
    {
      name: 'glome-server',
      script: 'server/src/server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '600M',
      env: {
        ...process.env,
        NODE_ENV: process.env.NODE_ENV || 'production',
        PORT: process.env.PORT || 5007,
        MONGO_URI: process.env.MONGO_URI,
        CLIENT_URL: process.env.CLIENT_URL,
        APP_URL: process.env.APP_URL,
        JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
        JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
        CRON_ENABLED: process.env.CRON_ENABLED || 'true',
      },
      error_file: 'logs/pm2-error.log',
      out_file: 'logs/pm2-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
    },
  ],
};
