import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { getSettings, updateSettings } from '../services/settingsService.js';
import { syncReminders } from '../services/reminderService.js';
import { getRecentAuditLogs } from '../services/auditService.js';

const router = Router();
router.use(requireAuth);

const settingsSchema = z.object({
  organizationName: z.string().trim().min(2).max(100).optional(),
  currencySymbol: z.string().trim().min(1).max(6).optional(),
  currencyCode: z.string().trim().min(2).max(8).optional(),
  reminderDaysBefore: z.coerce.number().int().min(0).max(14).optional(),
  defaultInterestRate: z.coerce.number().min(0).max(500).optional(),
  defaultInterestMethod: z.enum(['flat', 'reducing']).optional(),
  defaultRateBasis: z
    .enum(['per_cycle', 'per_week', 'per_month', 'per_period', 'annual'])
    .optional(),
  defaultCycleUnit: z.enum(['week', 'month', 'day']).optional(),
  defaultCycleInterval: z.coerce.number().int().min(1).max(365).optional(),
  defaultInstallmentCount: z.coerce.number().int().min(1).max(120).optional(),
});

router.get('/', (_req, res) => {
  res.json({ settings: getSettings() });
});

router.put(
  '/',
  requireOwner,
  validateBody(settingsSchema),
  asyncHandler(async (req, res) => {
    const updated = updateSettings(req.body as z.infer<typeof settingsSchema>);
    syncReminders();
    res.json({ settings: updated });
  })
);

router.get('/audit-logs', requireOwner, (_req, res) => {
  res.json({ logs: getRecentAuditLogs(50) });
});

export default router;
