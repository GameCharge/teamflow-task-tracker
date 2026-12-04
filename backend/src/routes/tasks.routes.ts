import { Router } from 'express';
import {
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  type AuthenticatedRequest,
} from '../middleware/auth';
import {
  assignReviewerSchema,
  createTaskSchema,
  helpRequestSchema,
  requestChangesSchema,
  unlockTaskSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from '../utils/validation';
import * as taskService from '../services/task.service';
import * as notificationService from '../services/notification.service';

const param = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

const router = Router();

// GET /api/teams/:teamId/tasks
router.get(
  '/teams/:teamId/tasks',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const memberIdFilter =
        req.user?.role === 'LEAD' && typeof req.query.memberId === 'string' && req.query.memberId
          ? req.query.memberId
          : undefined;
      const tasks = await taskService.listTeamTasks(param(req.params.teamId), memberIdFilter);
      res.json({ tasks });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/teams/:teamId/tasks (Team Lead creates any task; Member creates task only for self)
router.post(
  '/teams/:teamId/tasks',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = createTaskSchema.parse(req.body);
      const task = await taskService.createTask(param(req.params.teamId), req.user!, data);
      res.status(201).json({ task });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/tasks/:taskId
router.get('/tasks/:taskId', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const unlockToken =
      typeof req.headers['x-task-unlock-token'] === 'string'
        ? req.headers['x-task-unlock-token']
        : undefined;
    const task = await taskService.getTaskById(param(req.params.taskId), req.user!, unlockToken);
    res.json({ task });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/tasks/:taskId (Team Lead only)
router.patch(
  '/tasks/:taskId',
  authenticate,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = updateTaskSchema.parse(req.body);
      const task = await taskService.updateTask(param(req.params.taskId), req.user!, data);
      res.json({ task });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/tasks/:taskId (Team Lead only)
router.delete(
  '/tasks/:taskId',
  authenticate,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await taskService.deleteTask(param(req.params.taskId), req.user!);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/tasks/:taskId/unlock
router.post(
  '/tasks/:taskId/unlock',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = unlockTaskSchema.parse(req.body);
      const result = await taskService.unlockTask(
        param(req.params.taskId),
        req.user!,
        data.password
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/tasks/:taskId/take
router.post(
  '/tasks/:taskId/take',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const task = await taskService.takeTask(param(req.params.taskId), req.user!);
      res.json({ task });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/tasks/:taskId/status
router.patch(
  '/tasks/:taskId/status',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = updateTaskStatusSchema.parse(req.body);
      const task = await taskService.updateTaskStatus(param(req.params.taskId), req.user!, data);
      res.json({ task });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/tasks/:taskId/help - Member notifies Team Lead about a blocker/difficulty
router.post(
  '/tasks/:taskId/help',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = helpRequestSchema.parse(req.body);
      const notification = await notificationService.sendHelpRequest(
        param(req.params.taskId),
        req.user!,
        data.message
      );
      res.status(201).json({ notification });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/tasks/:taskId/reviewer - Team Lead assigns a reviewer for a PR in IN_REVIEW
router.patch(
  '/tasks/:taskId/reviewer',
  authenticate,
  requireTeamLead,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = assignReviewerSchema.parse(req.body);
      const task = await taskService.assignReviewer(
        param(req.params.taskId),
        req.user!,
        data.reviewerId
      );
      res.json({ task });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/tasks/:taskId/approve-review - Reviewer or Team Lead approves PR -> status DONE
router.post(
  '/tasks/:taskId/approve-review',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const task = await taskService.approveReview(param(req.params.taskId), req.user!);
      res.json({ task });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/tasks/:taskId/request-changes - Reviewer or Team Lead returns PR to IN_PROGRESS
router.post(
  '/tasks/:taskId/request-changes',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = requestChangesSchema.parse(req.body ?? {});
      const task = await taskService.requestReviewChanges(
        param(req.params.taskId),
        req.user!,
        data.comment
      );
      res.json({ task });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
