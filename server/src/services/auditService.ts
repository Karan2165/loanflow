import { getDb } from '../db/connection.js';

export function logAudit(
  adminId: number | undefined,
  action: string,
  entityType?: string,
  entityId?: number,
  details?: string
): void {
  try {
    const db = getDb();
    db.prepare(
      'INSERT INTO audit_logs (admin_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)'
    ).run(adminId ?? null, action, entityType ?? null, entityId ?? null, details ?? null);
  } catch {
    // Non-fatal
  }
}

export function getRecentAuditLogs(limit = 50) {
  const db = getDb();
  return db
    .prepare(
      `SELECT a.id, a.action, a.entity_type, a.entity_id, a.details, a.created_at,
              ad.name as admin_name, ad.email as admin_email
       FROM audit_logs a
       LEFT JOIN admins ad ON ad.id = a.admin_id
       ORDER BY a.id DESC
       LIMIT ?`
    )
    .all(limit);
}
