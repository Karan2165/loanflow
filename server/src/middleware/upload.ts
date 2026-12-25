import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { AppError } from './errorHandler.js';

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(config.uploadsDir)) {
      fs.mkdirSync(config.uploadsDir, { recursive: true });
    }
    cb(null, config.uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_EXT[file.mimetype] || '.jpg';
    const name = `person_${Date.now()}_${crypto.randomUUID().slice(0, 8)}${ext}`;
    cb(null, name);
  },
});

export const uploadPersonPhoto = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_EXT[file.mimetype]) {
      cb(new AppError('Only JPG, PNG, WebP, or GIF image files are allowed.', 400));
      return;
    }
    cb(null, true);
  },
});

export function deleteUploadedFile(photoPath: string | null | undefined): void {
  if (!photoPath) return;
  const filename = path.basename(photoPath);
  const fullPath = path.join(config.uploadsDir, filename);
  if (fullPath.startsWith(config.uploadsDir) && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}
