// PM2 process for Sajilo DMK on the shared DMK VPS.
// One fork instance on port 3001; launch deliberately does not scale out.
module.exports = {
  apps: [
    {
      name: "sajilo-dmk",
      cwd: "/var/www/sajilo-dmk",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3001",
      instances: 1,
      exec_mode: "fork",
      max_memory_restart: "700M",
      env: {
        NODE_ENV: "production",
      },
      out_file: "/var/log/sajilo-dmk/out.log",
      error_file: "/var/log/sajilo-dmk/error.log",
      time: true,
    },
  ],
};
