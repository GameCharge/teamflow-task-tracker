import { Router } from 'express';
import {
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  type AuthenticatedRequest,
} from '../middleware/auth';
import { createBugReportSchema, updateBugReportStatusSchema } from '../utils/validation';
import * as bugReportService from '../services/bugReport.service';

const param = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

const router = Router();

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
