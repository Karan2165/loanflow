import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { parseId, validateBody } from '../middleware/validate.js';
import {
  createUser,
  deleteUser,
  listUsers,
  resetUserPassword,
  updateUserStatusOrRole,
} from '../services/authService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();
router.use(requireAuth, requireOwner);

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['owner', 'staff']).default('staff'),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(['owner', 'staff']).optional(),
  isActive: z.boolean().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
});

router.get('/', (_req, res) => {
  res.json({ users: listUsers() });
});

router.post(
  '/',
  validateBody(createUserSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createUserSchema>;
    const user = createUser({ ...body, createdBy: req.admin!.id });
    logAudit(req.admin?.id, 'CREATE_USER', 'admin', user.id, `${user.email} (${user.role})`);
    res.status(201).json({ user });
  })
);

router.put(
  '/:id',
  validateBody(updateUserSchema),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'user ID');
    const body = req.body as z.infer<typeof updateUserSchema>;
    const user = updateUserStatusOrRole(id, req.admin!.id, body);
    logAudit(
      req.admin?.id,
      'UPDATE_USER',
      'admin',
      id,
      `${user.email} role=${user.role} active=${user.is_active}`
    );
    res.json({ user });
  })
);

router.post(
  '/:id/reset-password',
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'user ID');
    const { newPassword } = req.body as z.infer<typeof resetPasswordSchema>;
    resetUserPassword(id, newPassword);
    logAudit(req.admin?.id, 'RESET_USER_PASSWORD', 'admin', id);
    res.json({ ok: true, message: 'Password reset successfully.' });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'user ID');
    deleteUser(id, req.admin!.id);
    logAudit(req.admin?.id, 'DELETE_USER', 'admin', id);
    res.json({ ok: true });
  })
);

export default router;
