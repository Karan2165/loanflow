import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Works from both server/src/config.ts and server/dist/config.js regardless of process.cwd()
const projectRoot = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(projectRoot, '.env') });
dotenv.config();

function resolveFromRoot(p: string, fallback: string): string {
  const target = p?.trim() || fallback;
  return path.isAbsolute(target) ? target : path.resolve(projectRoot, target);
}

const resolvedDbPath = resolveFromRoot(process.env.DB_PATH || '', './data/loan_manager.sqlite');
const resolvedDataDir = path.dirname(resolvedDbPath);

if (!fs.existsSync(resolvedDataDir)) {
  fs.mkdirSync(resolvedDataDir, { recursive: true });
}

function loadOrCreateSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 32) {
    return process.env.SESSION_SECRET.trim();
  }
  const secretFile = path.join(resolvedDataDir, '.secret');
  if (fs.existsSync(secretFile)) {
    const existing = fs.readFileSync(secretFile, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  appOrigin: process.env.APP_ORIGIN || 'http://localhost:5173',
  sessionSecret: loadOrCreateSecret(),
  sessionCookieName: 'loanflow_session',
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 168),
  adminName: process.env.ADMIN_NAME || 'Admin Manager',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@loanflow.local').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@12345',
  dbPath: resolvedDbPath,
  uploadsDir: resolveFromRoot(process.env.UPLOADS_DIR || '', './uploads'),
  backupsDir: resolveFromRoot(process.env.BACKUPS_DIR || '', './data/backups'),
  clientDistDir: path.resolve(projectRoot, 'client', 'dist'),
  reminderCron: process.env.REMINDER_CRON || '0 * * * *',
  defaultReminderDaysBefore: Number(process.env.DEFAULT_REMINDER_DAYS_BEFORE || 2),
};

for (const dir of [path.dirname(config.dbPath), config.uploadsDir, config.backupsDir]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
