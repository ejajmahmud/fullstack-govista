module.exports = {
  apps: [
    {
      name: "govista-web",
      cwd: "/home/tanur/govista",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3020",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        PORT: "3020",
      },
      error_file: "/home/tanur/govista/logs/pm2-error.log",
      out_file: "/home/tanur/govista/logs/pm2-out.log",
      time: true,
    },
  ],
};
