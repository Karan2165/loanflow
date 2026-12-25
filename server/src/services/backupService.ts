import fs from 'node:fs';
import path from 'node:path';
import { checkpointDb, getDb } from '../db/connection.js';
import { config } from '../config.js';
import { AppError } from '../middleware/errorHandler.js';

export interface BackupFileInfo {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export function createSqliteBackup(): BackupFileInfo {
  if (!fs.existsSync(config.backupsDir)) {
    fs.mkdirSync(config.backupsDir, { recursive: true });
  }
  checkpointDb();
  const stamp = new Date().toISOString().replaceAll(':', '-').replace(/\..+/, '');
  const filename = `loanflow_backup_${stamp}.sqlite`;
  const dest = path.join(config.backupsDir, filename);
  fs.copyFileSync(config.dbPath, dest);
  const stat = fs.statSync(dest);
  return {
    filename,
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString(),
  };
}

export function listBackups(): BackupFileInfo[] {
  if (!fs.existsSync(config.backupsDir)) return [];
  return fs
    .readdirSync(config.backupsDir)
    .filter((f) => f.endsWith('.sqlite'))
    .map((filename) => {
      const full = path.join(config.backupsDir, filename);
      const stat = fs.statSync(full);
      return {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getBackupFilePath(filename: string): string {
  const safe = path.basename(filename);
  if (!safe.endsWith('.sqlite') || safe !== filename) {
    throw new AppError('Invalid backup filename.', 400);
  }
  const full = path.join(config.backupsDir, safe);
  if (!full.startsWith(config.backupsDir) || !fs.existsSync(full)) {
    throw new AppError('Backup file not found.', 404);
  }
  return full;
}

export function buildJsonExport() {
  const db = getDb();
  return {
    exportedAt: new Date().toISOString(),
    app: 'LoanFlow Loan Management System',
    settings: db.prepare('SELECT key, value, updated_at FROM settings').all(),
    persons: db.prepare('SELECT * FROM persons ORDER BY id').all(),
    loans: db.prepare('SELECT * FROM loans ORDER BY id').all(),
    loanInstallments: db
      .prepare('SELECT * FROM loan_installments ORDER BY loan_id, week_number')
      .all(),
    payments: db.prepare('SELECT * FROM payments ORDER BY id').all(),
    reminders: db.prepare('SELECT * FROM reminders ORDER BY id').all(),
    auditLogs: db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200').all(),
  };
}
