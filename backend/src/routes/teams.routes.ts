import { Router } from 'express';
import {
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  type AuthenticatedRequest,
} from '../middleware/auth';
import {
  authTeamSchema,
  createMemberSchema,
  createTagSchema,
  createTeamSchema,
  updateAnnouncementSchema,
  updateMemberPasswordSchema,
} from '../utils/validation';
import * as teamService from '../services/team.service';
import * as notificationService from '../services/notification.service';
import { getVapidPublicKey, savePushSubscription } from '../lib/push';

const param = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

const router = Router();

// GET /api/teams - Public list of teams (no passwords exposed)
router.get('/', async (_req, res, next) => {
  try {
    const teams = await teamService.listTeams();
    res.json({ teams });
  } catch (err) {
    next(err);
  }
});

// POST /api/teams - Create team (SuperAdmin master password required)
router.post('/', async (req, res, next) => {
  try {
    const data = createTeamSchema.parse(req.body);
    const team = await teamService.createTeam(data);
    res.status(201).json({ team });
  } catch (err) {
    next(err);
  }
});

// POST /api/teams/:teamId/auth - Authenticate as Member or Team Lead
router.post('/:teamId/auth', async (req, res, next) => {
  try {
    const data = authTeamSchema.parse(req.body);
    const result = await teamService.authenticateTeam(param(req.params.teamId), data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/teams/:teamId/workspace - Authenticated workspace metadata (members + counts + tags)
router.get(
  '/:teamId/workspace',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const workspace = await teamService.getTeamWorkspace(param(req.params.teamId));
      res.json({ workspace, user: req.user });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/teams/:teamId/announcement - Set or clear silent team banner (Team Lead only)
router.patch(
  '/:teamId/announcement',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req, res, next) => {
    try {
      const data = updateAnnouncementSchema.parse(req.body);
      const result = await teamService.updateAnnouncement(
        param(req.params.teamId),
        data.announcement
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/teams/:teamId/members - Add member with personal password (Team Lead only, max 5)
router.post(
  '/:teamId/members',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req, res, next) => {
    try {
      const data = createMemberSchema.parse(req.body);
      const member = await teamService.addMember(
        param(req.params.teamId),
        data.name,
        data.password
      );
      res.status(201).json({ member });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/teams/:teamId/members/:memberId/password - Update member personal password (Team Lead only)
router.patch(
  '/:teamId/members/:memberId/password',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req, res, next) => {
    try {
      const data = updateMemberPasswordSchema.parse(req.body);
      const result = await teamService.updateMemberPassword(
        param(req.params.teamId),
        param(req.params.memberId),
        data.password
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/teams/:teamId/members/:memberId - Remove member (Team Lead only)
router.delete(
  '/:teamId/members/:memberId',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req, res, next) => {
    try {
      const result = await teamService.removeMember(
        param(req.params.teamId),
        param(req.params.memberId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/teams/:teamId/tags - Create custom tag (Team Lead only)
router.post(
  '/:teamId/tags',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req, res, next) => {
    try {
      const data = createTagSchema.parse(req.body);
      const tag = await teamService.createTag(param(req.params.teamId), data);
      res.status(201).json({ tag });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/teams/:teamId/tags/:tagId - Update tag name and color (Team Lead only)
router.patch(
  '/:teamId/tags/:tagId',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req, res, next) => {
    try {
      const data = createTagSchema.parse(req.body);
      const tag = await teamService.updateTag(
        param(req.params.teamId),
        param(req.params.tagId),
        data
      );
      res.json({ tag });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/teams/:teamId/tags/:tagId - Delete tag (Team Lead only)
router.delete(
  '/:teamId/tags/:tagId',
  authenticate,
  enforceTeamParam,
  requireTeamLead,
  async (req, res, next) => {
    try {
      const result = await teamService.deleteTag(
        param(req.params.teamId),
        param(req.params.tagId)
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/teams/:teamId/notifications - List notifications for current user
router.get(
  '/:teamId/notifications',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const notifications = await notificationService.listNotifications(
        param(req.params.teamId),
        req.user!
      );
      res.json({ notifications });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/teams/:teamId/notifications/read - Mark notifications as read
router.patch(
  '/:teamId/notifications/read',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const notificationId =
        typeof req.body?.notificationId === 'string' ? req.body.notificationId : undefined;
      const result = await notificationService.markNotificationsRead(
        param(req.params.teamId),
        req.user!,
        notificationId
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/teams/:teamId/push/vapid-key - Get Web Push VAPID public key
router.get(
  '/:teamId/push/vapid-key',
  authenticate,
  enforceTeamParam,
  (_req, res) => {
    res.json({ publicKey: getVapidPublicKey() });
  }
);

// POST /api/teams/:teamId/push/subscribe - Save device Web Push subscription (iOS/Android/Desktop PWA)
router.post(
  '/:teamId/push/subscribe',
  authenticate,
  enforceTeamParam,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
      const p256dh = typeof req.body?.keys?.p256dh === 'string' ? req.body.keys.p256dh : '';
      const auth = typeof req.body?.keys?.auth === 'string' ? req.body.keys.auth : '';
      if (!endpoint || !p256dh || !auth) {
        res.status(400).json({ error: 'Некорректные данные подписки Web Push' });
        return;
      }
      const result = await savePushSubscription(param(req.params.teamId), req.user!, {
        endpoint,
        keys: { p256dh, auth },
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/teams/:teamId - Delete team (SuperAdmin master password required)
router.delete('/:teamId', async (req, res, next) => {
  try {
    const masterPassword = typeof req.body?.masterPassword === 'string' ? req.body.masterPassword : '';
    const result = await teamService.deleteTeam(param(req.params.teamId), masterPassword);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
