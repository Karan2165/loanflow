import crypto from 'node:crypto';
import { getDb } from '../db/connection.js';
import { config } from '../config.js';
import { AppError } from '../middleware/errorHandler.js';
import type { AdminRole, AuthAdmin } from '../middleware/auth.js';

export interface AdminUserRow {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  is_active: number;
  created_at: string;
  last_login_at: string | null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function ensureDefaultAdmin(): void {
  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) as count FROM admins').get() as { count: number };
  if (countRow.count === 0) {
    const hash = hashPassword(config.adminPassword);
    db.prepare(
      "INSERT INTO admins (email, name, password_hash, role, is_active) VALUES (?, ?, ?, 'owner', 1)"
    ).run(config.adminEmail, config.adminName, hash);
    console.log(`[Auth] Initialized default owner account: ${config.adminEmail}`);
  }
}

export function authenticateAdmin(email: string, password: string): AuthAdmin {
  const db = getDb();
  const row = db
    .prepare(
      'SELECT id, email, name, role, is_active, password_hash FROM admins WHERE lower(email) = lower(?)'
    )
    .get(email.trim()) as (AuthAdmin & { is_active: number; password_hash: string }) | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new AppError('Invalid email or password.', 401);
  }
  if (!row.is_active) {
    throw new AppError('This account has been disabled by the owner.', 403);
  }

  db.prepare("UPDATE admins SET last_login_at = datetime('now') WHERE id = ?").run(row.id);

  return { id: row.id, email: row.email, name: row.name, role: row.role || 'owner' };
}

export function changeAdminPassword(
  adminId: number,
  currentPassword: string,
  newPassword: string
): void {
  const db = getDb();
  const row = db
    .prepare('SELECT id, password_hash FROM admins WHERE id = ?')
    .get(adminId) as { id: number; password_hash: string } | undefined;

  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    throw new AppError('Current password is incorrect.', 400);
  }

  const newHash = hashPassword(newPassword);
  db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(newHash, adminId);
}

export function updateAdminProfile(adminId: number, name: string, email: string): AuthAdmin {
  const db = getDb();
  const normalized = email.trim().toLowerCase();
  const existing = db
    .prepare('SELECT id FROM admins WHERE lower(email) = lower(?) AND id != ?')
    .get(normalized, adminId) as { id: number } | undefined;
  if (existing) {
    throw new AppError('That email is already in use.', 409);
  }
  db.prepare('UPDATE admins SET name = ?, email = ? WHERE id = ?').run(
    name.trim(),
    normalized,
    adminId
  );
  const row = db
    .prepare('SELECT id, name, email, role FROM admins WHERE id = ?')
    .get(adminId) as unknown as AuthAdmin;
  return row;
}

export function listUsers(): AdminUserRow[] {
  const db = getDb();
  return db
    .prepare(
      'SELECT id, email, name, role, is_active, created_at, last_login_at FROM admins ORDER BY role DESC, id ASC'
    )
    .all() as unknown as AdminUserRow[];
}

export function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: AdminRole;
  createdBy: number;
}): AdminUserRow {
  const db = getDb();
  const normalized = input.email.trim().toLowerCase();
  const existing = db
    .prepare('SELECT id FROM admins WHERE lower(email) = lower(?)')
    .get(normalized);
  if (existing) {
    throw new AppError('A user with that email already exists.', 409);
  }
  const hash = hashPassword(input.password);
  const res = db
    .prepare(
      'INSERT INTO admins (email, name, password_hash, role, is_active, created_by) VALUES (?, ?, ?, ?, 1, ?)'
    )
    .run(normalized, input.name.trim(), hash, input.role, input.createdBy);

  return db
    .prepare(
      'SELECT id, email, name, role, is_active, created_at, last_login_at FROM admins WHERE id = ?'
    )
    .get(Number(res.lastInsertRowid)) as unknown as AdminUserRow;
}

export function updateUserStatusOrRole(
  targetId: number,
  actorId: number,
  patch: { role?: AdminRole; isActive?: boolean; name?: string }
): AdminUserRow {
  const db = getDb();
  const target = db
    .prepare('SELECT id, role, is_active, name FROM admins WHERE id = ?')
    .get(targetId) as { id: number; role: AdminRole; is_active: number; name: string } | undefined;
  if (!target) throw new AppError('User not found.', 404);

  if (targetId === actorId && patch.isActive === false) {
    throw new AppError('You cannot disable your own account.', 400);
  }
  if (targetId === actorId && patch.role === 'staff') {
    throw new AppError('You cannot demote yourself from owner.', 400);
  }

  const nextRole = patch.role ?? target.role;
  const nextActive = patch.isActive !== undefined ? (patch.isActive ? 1 : 0) : target.is_active;
  const nextName = patch.name?.trim() || target.name;

  // Ensure at least one active owner always exists
  if (target.role === 'owner' && (nextRole !== 'owner' || nextActive === 0)) {
    const ownerCount = db
      .prepare("SELECT COUNT(*) as c FROM admins WHERE role = 'owner' AND is_active = 1 AND id != ?")
      .get(targetId) as { c: number };
    if (ownerCount.c === 0) {
      throw new AppError('At least one active owner account is required.', 400);
    }
  }

  db.prepare('UPDATE admins SET name = ?, role = ?, is_active = ? WHERE id = ?').run(
    nextName,
    nextRole,
    nextActive,
    targetId
  );

  return db
    .prepare(
      'SELECT id, email, name, role, is_active, created_at, last_login_at FROM admins WHERE id = ?'
    )
    .get(targetId) as unknown as AdminUserRow;
}

export function resetUserPassword(targetId: number, newPassword: string): void {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM admins WHERE id = ?').get(targetId);
  if (!existing) throw new AppError('User not found.', 404);
  db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(
    hashPassword(newPassword),
    targetId
  );
}

export function deleteUser(targetId: number, actorId: number): void {
  const db = getDb();
  if (targetId === actorId) {
    throw new AppError('You cannot delete your own account.', 400);
  }
  const target = db
    .prepare('SELECT id, role FROM admins WHERE id = ?')
    .get(targetId) as { id: number; role: AdminRole } | undefined;
  if (!target) throw new AppError('User not found.', 404);

  if (target.role === 'owner') {
    const ownerCount = db
      .prepare("SELECT COUNT(*) as c FROM admins WHERE role = 'owner' AND is_active = 1 AND id != ?")
      .get(targetId) as { c: number };
    if (ownerCount.c === 0) {
      throw new AppError('At least one active owner account is required.', 400);
    }
  }

  db.prepare('DELETE FROM admins WHERE id = ?').run(targetId);
}
