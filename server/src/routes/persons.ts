import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/errorHandler.js';
import { uploadPersonPhoto } from '../middleware/upload.js';
import { parseId } from '../middleware/validate.js';
import {
  createPerson,
  deletePerson,
  getPersonDetail,
  listPersons,
  updatePerson,
} from '../services/personService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();
router.use(requireAuth);

const personSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  phone: z.string().trim().min(6, 'Valid phone number is required').max(30),
  email: z.string().trim().email('Invalid email address').or(z.literal('')).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    res.json({ persons: listPersons({ search, status }) });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'person ID');
    res.json(getPersonDetail(id));
  })
);

router.post(
  '/',
  uploadPersonPhoto.single('photo'),
  asyncHandler(async (req, res) => {
    const parsed = personSchema.parse({
      fullName: req.body.fullName,
      phone: req.body.phone,
      email: req.body.email,
      address: req.body.address,
      notes: req.body.notes,
    });
    const photoPath = req.file ? `/uploads/${req.file.filename}` : null;
    const person = createPerson({ ...parsed, photoPath });
    logAudit(req.admin?.id, 'CREATE_PERSON', 'person', person.id, person.full_name);
    res.status(201).json({ person });
  })
);

router.put(
  '/:id',
  uploadPersonPhoto.single('photo'),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'person ID');
    const parsed = personSchema.parse({
      fullName: req.body.fullName,
      phone: req.body.phone,
      email: req.body.email,
      address: req.body.address,
      notes: req.body.notes,
    });
    const removePhoto = req.body.removePhoto === 'true' || req.body.removePhoto === '1';
    const photoPath = req.file
      ? `/uploads/${req.file.filename}`
      : removePhoto
        ? null
        : undefined;

    const person = updatePerson(id, { ...parsed, photoPath });
    logAudit(req.admin?.id, 'UPDATE_PERSON', 'person', person.id, person.full_name);
    res.json({ person });
  })
);

router.post(
  '/:id/photo',
  uploadPersonPhoto.single('photo'),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'person ID');
    if (!req.file) {
      throw new AppError('Please attach an image file.', 400);
    }
    const person = updatePerson(id, { photoPath: `/uploads/${req.file.filename}` });
    logAudit(req.admin?.id, 'UPDATE_PHOTO', 'person', person.id, person.full_name);
    res.json({ person });
  })
);

router.delete(
  '/:id',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id, 'person ID');
    deletePerson(id);
    logAudit(req.admin?.id, 'DELETE_PERSON', 'person', id);
    res.json({ ok: true });
  })
);

export default router;
