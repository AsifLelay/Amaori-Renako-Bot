// PM2 ecosystem untuk Amaori Renako Bot.
// Dipakai oleh deploy/setup-vps.sh. Bisa juga dijalankan manual:
//   APP_DIR=/opt/rara-bot PAIRING_NUMBER=628xxx pm2 startOrRestart deploy/ecosystem.config.cjs --update-env
const path = require("path");

const appDir = process.env.APP_DIR || "/opt/rara-bot";
const appName = process.env.APP_NAME || "rara-bot";
const pairing = String(process.env.PAIRING_NUMBER || "").replace(/\D/g, "");
const args = pairing ? ["--pairing", pairing] : [];

module.exports = {
  apps: [
    {
      name: appName,
      script: "index.js",
      cwd: appDir,
      args,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: process.env.MAX_MEMORY || "3G",
      restart_delay: 5000,
      kill_timeout: 20000,
      time: true,
      merge_logs: true,
      out_file: path.join(appDir, "logs", "pm2-out.log"),
      error_file: path.join(appDir, "logs", "pm2-error.log"),
      env: {
        NODE_ENV: "production",
        TZ: "Asia/Jakarta",
        NODE_OPTIONS: "--max-old-space-size=4096",
        PUPPETEER_SKIP_DOWNLOAD: "true",
      },
    },
  ],
};
