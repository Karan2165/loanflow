import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { parseId, validateBody } from '../middleware/validate.js';
import {
  buildPaymentsCsv,
  deletePayment,
  listPayments,
  recordPayment,
} from '../services/paymentService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();
router.use(requireAuth);

const createPaymentSchema = z.object({
  loanId: z.coerce.number().int().positive(),
  weekNumber: z.coerce.number().int().min(1).max(120).optional(),
  installmentId: z.coerce.number().int().positive().optional(),
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  paymentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
    .optional(),
  paymentMethod: z
    .enum(['Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque', 'Other'])
    .optional()
    .default('Cash'),
  referenceNo: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const payments = listPayments({
      personId: req.query.personId ? Number(req.query.personId) : undefined,
      loanId: req.query.loanId ? Number(req.query.loanId) : undefined,
      method: typeof req.query.method === 'string' ? req.query.method : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json({ payments });
  })
);

router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const payments = listPayments({
      personId: req.query.personId ? Number(req.query.personId) : undefined,
      loanId: req.query.loanId ? Number(req.query.loanId) : undefined,
      method: typeof req.query.method === 'string' ? req.query.method : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    const csv = buildPaymentsCsv(payments);
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="payment_report_${stamp}.csv"`);
    res.send('\uFEFF' + csv);
  })
);

router.post(
  '/',
  validateBody(createPaymentSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createPaymentSchema>;
    const result = recordPayment(body);
    logAudit(
      req.admin?.id,
      'RECORD_PAYMENT',
      'loan',
      body.loanId,
      `Amount ${body.amount} via ${body.paymentMethod} (weeks: ${result.payments.map((p) => p.week_number).join(', ')})`
    );
    res.status(201).json(result);
  })
);

router.delete(
  '/:id',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'payment ID');
    deletePayment(id);
    logAudit(req.admin?.id, 'DELETE_PAYMENT', 'payment', id);
    res.json({ ok: true });
  })
);

export default router;
