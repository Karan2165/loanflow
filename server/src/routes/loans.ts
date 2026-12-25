import { Router } from 'express';
import { z } from 'zod';
import { calculateLoanSchedule } from '../domain/calculator.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { parseId, validateBody } from '../middleware/validate.js';
import {
  createLoan,
  deleteLoan,
  getLoanById,
  listLoans,
  updateLoanNotes,
} from '../services/loanService.js';
import { syncReminders } from '../services/reminderService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();
router.use(requireAuth);

const calcPreviewSchema = z.object({
  principalAmount: z.coerce.number().positive(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  interestRate: z.coerce.number().min(0).max(500),
  interestMethod: z.enum(['flat', 'reducing']),
  rateBasis: z
    .enum(['per_cycle', 'per_week', 'per_month', 'per_period', 'annual'])
    .optional()
    .default('per_cycle'),
  cycleUnit: z.enum(['week', 'month', 'day']).optional().default('week'),
  cycleInterval: z.coerce.number().int().min(1).max(365).optional().default(1),
  installmentCount: z.coerce.number().int().min(1).max(120).optional().default(10),
  customWeeklyInstallment: z.coerce.number().positive().nullable().optional(),
});

const createLoanSchema = calcPreviewSchema.extend({
  personId: z.coerce.number().int().positive(),
  title: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const updateLoanSchema = z.object({
  title: z.string().trim().min(2).max(120),
  notes: z.string().trim().max(1000).optional().nullable(),
});

router.post(
  '/preview',
  validateBody(calcPreviewSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof calcPreviewSchema>;
    const preview = calculateLoanSchedule(body);
    res.json({ preview });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const personId = req.query.personId ? Number(req.query.personId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.json({ loans: listLoans({ personId, status, search }) });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'loan ID');
    res.json({ loan: getLoanById(id) });
  })
);

router.post(
  '/',
  validateBody(createLoanSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createLoanSchema>;
    const loan = createLoan(body);
    syncReminders();
    logAudit(
      req.admin?.id,
      'CREATE_LOAN',
      'loan',
      loan.id,
      `${loan.title} (${loan.principal_amount}, ${loan.cycle_label}, ${loan.interest_method} ${loan.interest_rate}%)`
    );
    res.status(201).json({ loan });
  })
);

router.put(
  '/:id',
  validateBody(updateLoanSchema),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'loan ID');
    const body = req.body as z.infer<typeof updateLoanSchema>;
    const loan = updateLoanNotes(id, body.title, body.notes ?? null);
    logAudit(req.admin?.id, 'UPDATE_LOAN', 'loan', id, body.title);
    res.json({ loan });
  })
);

router.delete(
  '/:id',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'loan ID');
    deleteLoan(id);
    syncReminders();
    logAudit(req.admin?.id, 'DELETE_LOAN', 'loan', id);
    res.json({ ok: true });
  })
);

export default router;
