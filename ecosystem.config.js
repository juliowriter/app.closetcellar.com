module.exports = {
  apps: [
    {
      name: "closetcellar",
      cwd: "/var/www/app.closetcellar.com",
      script: "node_modules/next/dist/bin/next",
      // Localhost only: all traffic comes through nginx
      args: "start -H 127.0.0.1 -p 3080",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      max_memory_restart: "600M",
      kill_timeout: 5000,
      env: { NODE_ENV: "production", PORT: 3080 },
    },
    {
      name: "closetcellar-worker",
      cwd: "/var/www/app.closetcellar.com",
      script: "node_modules/tsx/dist/cli.mjs",
      args: "--env-file=.env src/worker/index.ts",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      max_memory_restart: "400M",
      kill_timeout: 10000,
      env: { NODE_ENV: "production" },
    },
  ],
};
