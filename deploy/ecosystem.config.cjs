const path = require('node:path');

const repoRoot = path.join(__dirname, '..');

/**
 * PM2 process definition for the Express API.
 *
 * Usage (from the repository root):
 *   npm run build
 *   pm2 start deploy/ecosystem.config.cjs
 *   pm2 save
 *
 * To scale across CPU cores, set `instances: 'max'` and `exec_mode: 'cluster'`.
 * The API is stateless, so it is safe to run multiple workers behind Caddy.
 */
module.exports = {
  apps: [
    {
      name: 'pump-api',
      cwd: path.join(repoRoot, 'backend'),
      script: 'dist/index.js',
      node_args: '--enable-source-maps',
      instances: 1,
      exec_mode: 'fork',
      env_file: path.join(repoRoot, 'backend', '.env'),
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
      },
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 2_000,
      exp_backoff_restart_delay: 100,
      kill_timeout: 15_000,
      listen_timeout: 10_000,
      time: true,
      merge_logs: true,
      out_file: path.join(repoRoot, 'logs', 'api.out.log'),
      error_file: path.join(repoRoot, 'logs', 'api.err.log'),
    },
  ],
};
