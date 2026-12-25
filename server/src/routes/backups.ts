import { Router } from 'express';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  buildJsonExport,
  createSqliteBackup,
  getBackupFilePath,
  listBackups,
} from '../services/backupService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();
router.use(requireAuth, requireOwner);

router.get('/', (_req, res) => {
  res.json({ backups: listBackups() });
});

router.post(
  '/sqlite',
  asyncHandler(async (req, res) => {
    const backup = createSqliteBackup();
    logAudit(req.admin?.id, 'CREATE_BACKUP', 'backup', undefined, backup.filename);
    res.status(201).json({ backup, backups: listBackups() });
  })
);

router.get('/download/:filename', (req, res, next) => {
  try {
    const filename = String(req.params.filename);
    const fullPath = getBackupFilePath(filename);
    res.download(fullPath, filename);
  } catch (err) {
    next(err);
  }
});

router.get('/export-json', (req, res) => {
  const payload = buildJsonExport();
  const stamp = new Date().toISOString().slice(0, 10);
  logAudit(req.admin?.id, 'EXPORT_JSON', 'backup');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="loanflow_export_${stamp}.json"`);
  res.send(JSON.stringify(payload, null, 2));
});

export default router;
