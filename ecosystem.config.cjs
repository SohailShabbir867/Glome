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
        NODE_ENV: 'production',
        PORT: process.env.PORT || 5007,
        MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27019/glome',
        CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5717,http://127.0.0.1:5717,http://localhost:5173',
        CRON_ENABLED: 'true',
      },
      error_file: 'logs/pm2-error.log',
      out_file: 'logs/pm2-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
    },
  ],
};
