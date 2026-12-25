import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { parseId } from '../middleware/validate.js';
import { getDb } from '../db/connection.js';
import {
  acknowledgeReminder,
  getActiveReminderCounts,
  listReminders,
  syncReminders,
} from '../services/reminderService.js';
import { recordPayment } from '../services/paymentService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();
router.use(requireAuth);

const markPaidSchema = z.object({
  paymentMethod: z
    .enum(['Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque', 'Other'])
    .optional()
    .default('Cash'),
  referenceNo: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  amount: z.coerce.number().positive().optional(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const type = typeof req.query.type === 'string' ? req.query.type : undefined;
    res.json({
      reminders: listReminders({ status, type }),
      counts: getActiveReminderCounts(),
    });
  })
);

router.post(
  '/sync',
  asyncHandler(async (_req, res) => {
    const result = syncReminders();
    res.json({
      ...result,
      reminders: listReminders(),
      counts: getActiveReminderCounts(),
    });
  })
);

router.post(
  '/:id/acknowledge',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'reminder ID');
    const reminder = acknowledgeReminder(id);
    res.json({ reminder, counts: getActiveReminderCounts() });
  })
);

router.post(
  '/:id/mark-paid',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'reminder ID');
    const body = markPaidSchema.parse(req.body || {});
    const db = getDb();
    const reminder = db
      .prepare('SELECT id, loan_id, installment_id, week_number, amount_due FROM reminders WHERE id = ?')
      .get(id) as
      | { id: number; loan_id: number; installment_id: number; week_number: number; amount_due: number }
      | undefined;

    if (!reminder) {
      throw new AppError('Reminder not found.', 404);
    }

    const inst = db
      .prepare('SELECT remaining_amount FROM loan_installments WHERE id = ?')
      .get(reminder.installment_id) as { remaining_amount: number } | undefined;

    const amount = body.amount ?? inst?.remaining_amount ?? reminder.amount_due;
    const paymentResult = recordPayment({
      loanId: reminder.loan_id,
      installmentId: reminder.installment_id,
      amount,
      paymentDate: body.paymentDate,
      paymentMethod: body.paymentMethod,
      referenceNo: body.referenceNo,
      notes: body.notes || `Marked paid from reminder (Week ${reminder.week_number})`,
    });

    logAudit(
      req.admin?.id,
      'REMINDER_MARK_PAID',
      'reminder',
      id,
      `Paid ${amount} via ${body.paymentMethod}`
    );

    res.json({
      ...paymentResult,
      counts: getActiveReminderCounts(),
    });
  })
);

export default router;
