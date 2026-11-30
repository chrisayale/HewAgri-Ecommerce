module.exports = {
  apps: [
    {
      name: 'kivugreen-admin',
      script: 'node_modules/.bin/next',
      args: 'start -p 4003',
      cwd: '/var/www/kivugreen/admin',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        PORT: 4003,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 4003,
      },
      error_file: '/var/log/pm2/kivugreen-admin-error.log',
      out_file: '/var/log/pm2/kivugreen-admin-out.log',
      log_file: '/var/log/pm2/kivugreen-admin-combined.log',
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
  ]
};