import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { loadLocalEnv } from '../server/env.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
loadLocalEnv();

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('Set DIRECT_URL or DATABASE_URL in .env.local or .env for local Hyperdrive development.');
}

process.env.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE = connectionString;

const wranglerCli = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
if (!existsSync(wranglerCli)) {
  throw new Error('Wrangler is not installed. Run npm install before starting Cloudflare development.');
}

const child = spawn(
  process.execPath,
  [wranglerCli, 'dev', '--config', join(root, 'wrangler.jsonc'), '--ip', '127.0.0.1'],
  { cwd: root, env: process.env, stdio: 'inherit' }
);

child.on('error', (error) => {
  console.error('Could not start Wrangler:', error.message);
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});
