import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import {
  clearLoginRateLimit,
  loginRateLimit,
  requireAuth,
  signSessionToken,
} from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import {
  authenticateAdmin,
  changeAdminPassword,
  updateAdminProfile,
} from '../services/authService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

const profileSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
});

router.post(
  '/login',
  loginRateLimit,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const admin = authenticateAdmin(email, password);
    clearLoginRateLimit(req);

    const token = signSessionToken(admin);
    res.cookie(config.sessionCookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProd,
      maxAge: config.sessionTtlHours * 3600 * 1000,
      path: '/',
    });

    logAudit(admin.id, 'LOGIN', 'admin', admin.id, `Logged in from ${req.ip}`);
    res.json({ admin });
  })
);

router.post('/logout', (req, res) => {
  res.clearCookie(config.sessionCookieName, { path: '/' });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ admin: req.admin });
});

router.put(
  '/profile',
  requireAuth,
  validateBody(profileSchema),
  asyncHandler(async (req, res) => {
    const { name, email } = req.body as z.infer<typeof profileSchema>;
    const updated = updateAdminProfile(req.admin!.id, name, email);
    const token = signSessionToken(updated);
    res.cookie(config.sessionCookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProd,
      maxAge: config.sessionTtlHours * 3600 * 1000,
      path: '/',
    });
    logAudit(req.admin!.id, 'UPDATE_PROFILE', 'admin', req.admin!.id, updated.email);
    res.json({ admin: updated });
  })
);

router.post(
  '/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
    changeAdminPassword(req.admin!.id, currentPassword, newPassword);
    logAudit(req.admin!.id, 'CHANGE_PASSWORD', 'admin', req.admin!.id);
    res.json({ ok: true, message: 'Password updated successfully.' });
  })
);

export default router;
