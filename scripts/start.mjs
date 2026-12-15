// Production launcher: makes sure a session secret exists, then starts `next start`.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

if (!process.env.MONGODB_URI && !process.env.BUILDPRO_MEMORY_DB) {
  console.error('[buildpro] MONGODB_URI is not set. Put it in .env (see .env.example).');
  process.exit(1);
}
if (!process.env.AUTH_SECRET) {
  const file = path.join(process.cwd(), '.auth_secret');
  let secret = '';
  try { secret = fs.readFileSync(file, 'utf8').trim(); } catch {}
  if (!secret) {
    secret = randomBytes(48).toString('hex');
    fs.writeFileSync(file, secret, { mode: 0o600 });
    console.log('[buildpro] generated a new AUTH_SECRET at', file);
  }
  process.env.AUTH_SECRET = secret;
}

const port = process.env.PORT || '3000';
const bin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
const child = spawn(process.execPath, [bin, 'start', '-p', port, '-H', process.env.HOST || '0.0.0.0'], {
  stdio: 'inherit',
  env: process.env,
});
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
