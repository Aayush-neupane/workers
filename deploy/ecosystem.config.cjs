// PM2 process for Sajilo DMK on the shared DMK VPS.
// One fork instance on port 3003; launch deliberately does not scale out.
// Log files under /var/log/sajilo-dmk are NOT rotated by PM2 itself:
// install pm2-logrotate (or a logrotate rule for that directory) before
// relying on these paths in production.
module.exports = {
  apps: [
    {
      name: "sajilo-dmk",
      cwd: "/var/www/sajilo-dmk",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3003 -H 127.0.0.1",
      instances: 1,
      exec_mode: "fork",
      max_memory_restart: "700M",
      max_restarts: 10,
      exp_backoff_restart_delay: 1000,
      env: {
        NODE_ENV: "production",
      },
      out_file: "/var/log/sajilo-dmk/out.log",
      error_file: "/var/log/sajilo-dmk/error.log",
      time: true,
    },
  ],
};
