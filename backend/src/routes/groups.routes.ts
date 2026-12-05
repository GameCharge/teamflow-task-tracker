import { Router } from 'express';
import {
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  type AuthenticatedRequest,
} from '../middleware/auth';
import {
  assignContainerReviewerSchema,
  bulkImportSchema,
  createGroupSchema,
  createSubgroupSchema,
  requestContainerChangesSchema,
  submitContainerPrSchema,
  updateGroupSchema,
  updateSubgroupSchema,
} from '../utils/validation';
import * as groupService from '../services/group.service';

const param = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

const router = Router();

// GET /api/teams/:teamId/groups
router.get(
  '/teams/:teamId/groups',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const groups = await groupService.listTeamGroups(param(req.params.teamId));
      res.json({ groups });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/teams/:teamId/groups (Team Lead only)
router.post(
  '/teams/:teamId/groups',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = createGroupSchema.parse(req.body);
      const group = await groupService.createGroup(param(req.params.teamId), data);
      res.status(201).json({ group });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/teams/:teamId/groups/:groupId (Team Lead only)
router.patch(
  '/teams/:teamId/groups/:groupId',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = updateGroupSchema.parse(req.body);
      const group = await groupService.updateGroup(
        param(req.params.teamId),
        param(req.params.groupId),
        data
      );
      res.json({ group });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/teams/:teamId/groups/:groupId (Team Lead only)
router.delete(
  '/teams/:teamId/groups/:groupId',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await groupService.deleteGroup(
        param(req.params.teamId),
        param(req.params.groupId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/teams/:teamId/groups/:groupId/subgroups (Team Lead only)
router.post(
  '/teams/:teamId/groups/:groupId/subgroups',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = createSubgroupSchema.parse(req.body);
      const subgroup = await groupService.createSubgroup(
        param(req.params.teamId),
        param(req.params.groupId),
        data
      );
      res.status(201).json({ subgroup });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/teams/:teamId/subgroups/:subgroupId (Team Lead only)
router.patch(
  '/teams/:teamId/subgroups/:subgroupId',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = updateSubgroupSchema.parse(req.body);
      const subgroup = await groupService.updateSubgroup(
        param(req.params.teamId),
        param(req.params.subgroupId),
        data
      );
      res.json({ subgroup });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/teams/:teamId/subgroups/:subgroupId (Team Lead only)
router.delete(
  '/teams/:teamId/subgroups/:subgroupId',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await groupService.deleteSubgroup(
        param(req.params.teamId),
        param(req.params.subgroupId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/teams/:teamId/import - Bulk import groups, subgroups, and tasks (Team Lead only)
router.post(
  '/teams/:teamId/import',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = bulkImportSchema.parse(req.body);
      const result = await groupService.bulkImport(param(req.params.teamId), data);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

// === Group PR Review workflow ===

router.post(
  '/teams/:teamId/groups/:groupId/submit-pr',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = submitContainerPrSchema.parse(req.body);
      const result = await groupService.submitContainerPr(
        'group',
        param(req.params.teamId),
        param(req.params.groupId),
        req.user!,
        data.prUrl
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/teams/:teamId/groups/:groupId/reviewer',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = assignContainerReviewerSchema.parse(req.body);
      const result = await groupService.assignContainerReviewer(
        'group',
        param(req.params.teamId),
        param(req.params.groupId),
        data.reviewerId
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/teams/:teamId/groups/:groupId/approve-review',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await groupService.approveContainerReview(
        'group',
        param(req.params.teamId),
        param(req.params.groupId),
        req.user!
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/teams/:teamId/groups/:groupId/request-changes',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = requestContainerChangesSchema.parse(req.body);
      const result = await groupService.requestContainerChanges(
        'group',
        param(req.params.teamId),
        param(req.params.groupId),
        req.user!,
        data.comment
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// === Subgroup PR Review workflow ===

router.post(
  '/teams/:teamId/subgroups/:subgroupId/submit-pr',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = submitContainerPrSchema.parse(req.body);
      const result = await groupService.submitContainerPr(
        'subgroup',
        param(req.params.teamId),
        param(req.params.subgroupId),
        req.user!,
        data.prUrl
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/teams/:teamId/subgroups/:subgroupId/reviewer',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = assignContainerReviewerSchema.parse(req.body);
      const result = await groupService.assignContainerReviewer(
        'subgroup',
        param(req.params.teamId),
        param(req.params.subgroupId),
        data.reviewerId
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/teams/:teamId/subgroups/:subgroupId/approve-review',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await groupService.approveContainerReview(
        'subgroup',
        param(req.params.teamId),
        param(req.params.subgroupId),
        req.user!
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/teams/:teamId/subgroups/:subgroupId/request-changes',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = requestContainerChangesSchema.parse(req.body);
      const result = await groupService.requestContainerChanges(
        'subgroup',
        param(req.params.teamId),
        param(req.params.subgroupId),
        req.user!,
        data.comment
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
