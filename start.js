const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const root = __dirname;
const frontendDistIndex = path.join(root, 'frontend', 'dist', 'index.html');
const forceBuild = process.argv.includes('--build');

// Build frontend automatically if dist/ doesn't exist or --build flag is passed
if (forceBuild || !fs.existsSync(frontendDistIndex)) {
  console.log('[EdvoNest] Building React frontend bundle...');
  const build = spawnSync('npm', ['run', 'build', '--prefix', 'frontend'], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  });
  if (build.status !== 0) {
    process.exit(build.status || 1);
  }
}

console.log('[EdvoNest] Starting unified server (Frontend + Backend API + XAMPP MySQL schoolerp) on one port...');
require('./backend/server.js');
