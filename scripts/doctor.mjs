import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const source = existsSync('.env') ? await readFile('.env', 'utf8') : '';
const variables = Object.fromEntries(source.split(/\r?\n/).filter(line => line.includes('=') && !line.startsWith('#')).map(line => { const [key, ...rest] = line.split('='); return [key, rest.join('=').replace(/^"|"$/g, '')]; }));
let failures = 0;
function command(bin, args = []) { try { return execFileSync(process.platform === 'win32' && bin === 'npm' ? 'npm.cmd' : bin, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }).trim(); } catch { return null; } }
function check(name, ok, detail, required = true) { console.log(`${ok ? 'PASS' : required ? 'FAIL' : 'WARN'}  ${name} — ${detail}`); if (!ok && required) failures++; }
const node = process.version; const npm = command('npm', ['--version']) ?? (existsSync('node_modules') ? 'available via installed workspace' : null); const docker = command('docker', ['--version']); const compose = command('docker', ['compose', 'version']); const ollama = command('ollama', ['--version']); const models = command('ollama', ['list']);
check('Node.js', Boolean(node), node ?? 'Install Node.js 20+');
check('npm', Boolean(npm), npm ?? 'Installed with Node.js');
check('Docker Desktop', Boolean(docker), docker ?? 'Install/start Docker Desktop for PostgreSQL and n8n');
check('Docker Compose', Boolean(compose), compose ?? 'Docker Desktop includes docker compose');
check('.env', existsSync('.env'), existsSync('.env') ? 'found' : 'Copy .env.example to .env');
check('DATABASE_URL', Boolean(variables.DATABASE_URL), variables.DATABASE_URL ? 'configured' : 'Set DATABASE_URL in .env');
check('Prisma client', existsSync('node_modules/.prisma/client'), existsSync('node_modules/.prisma/client') ? 'generated' : 'Run npm run db:generate');
check('Google OAuth', Boolean(variables.GOOGLE_CLIENT_ID && variables.GOOGLE_CLIENT_SECRET), variables.GOOGLE_CLIENT_ID ? 'configured' : 'Optional until Google login is enabled', false);
check('Ollama', Boolean(ollama), ollama ?? 'Optional: install Ollama for AI analysis', false);
check('Gemma 3 4B', Boolean(models?.includes('gemma3:4b')), 'Run: ollama pull gemma3:4b', false);
check('Extension source', existsSync('apps/extension/manifest.json'), 'Run npm run extension:build');
if (failures) process.exitCode = 1;
