module.exports = {
  apps: [
    {
      name: 'kivugreen-api',
      script: 'dist/__server/index.js',
      cwd: '/var/www/kivugreen/backend',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        APP_PORT: 3002,
      },
      env_production: {
        NODE_ENV: 'production',
        APP_PORT: 3002,
      },
      error_file: '/var/log/pm2/kivugreen-api-error.log',
      out_file: '/var/log/pm2/kivugreen-api-out.log',
      log_file: '/var/log/pm2/kivugreen-api-combined.log',
      time: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      max_restarts: 10,
      min_uptime: '10s',
      restart_delay: 4000,
      autorestart: true,
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 10000,
    }
  ],

  deploy: {
    production: {
      user: 'kivugreen',
      host: '95.216.18.142',
      ref: 'origin/main',
      repo: 'git@github.com:your-org/kivugreen-backend.git',
      path: '/var/www/kivugreen/backend',
      'pre-deploy-local': '',
      'post-deploy': 'npm ci --production && npm run build && pm2 reload ecosystem.config.js --env production',
      'pre-setup': '',
    }
  }
};