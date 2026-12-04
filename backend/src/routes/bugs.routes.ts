import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { Router } from 'express';
import {
  AppError,
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  type AuthenticatedRequest,
} from '../middleware/auth';
import { createBugReportSchema, updateBugReportStatusSchema } from '../utils/validation';
import * as bugReportService from '../services/bugReport.service';

const param = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

const uploadDir = path.resolve(process.cwd(), 'uploads', 'bugs');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext) ? ext : '.png';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per image
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new AppError('Можно загружать только изображения (PNG, JPG, WebP, GIF)', 400));
    }
    cb(null, true);
  },
});

const router = Router();

// POST /api/teams/:teamId/bugs/upload - Upload up to 5 bug screenshots
router.post(
  '/teams/:teamId/bugs/upload',
  authenticate,
  enforceTeamParam,
  upload.array('images', 5),
  (req: AuthenticatedRequest, res, next) => {
    try {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length === 0) {
        throw new AppError('Файлы не переданы', 400);
      }
      const urls = files.map((f) => `/uploads/bugs/${f.filename}`);
      res.status(201).json({ urls });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/teams/:teamId/bugs
router.get(
  '/teams/:teamId/bugs',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const bugs = await bugReportService.listBugReports(param(req.params.teamId));
      res.json({ bugs });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/teams/:teamId/bugs
router.post(
  '/teams/:teamId/bugs',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = createBugReportSchema.parse(req.body);
      const bug = await bugReportService.createBugReport(param(req.params.teamId), req.user!, data);
      res.status(201).json({ bug });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/bugs/:bugId/status
router.patch(
  '/bugs/:bugId/status',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = updateBugReportStatusSchema.parse(req.body);
      const bug = await bugReportService.updateBugReportStatus(
        param(req.params.bugId),
        req.user!,
        data.status
      );
      res.json({ bug });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/bugs/:bugId (Team Lead only)
router.delete(
  '/bugs/:bugId',
  authenticate,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await bugReportService.deleteBugReport(param(req.params.bugId), req.user!);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
