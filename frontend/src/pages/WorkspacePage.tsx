import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Inbox,
  CheckCircle2,
  RefreshCw,
  ListTodo,
  Bug,
  GitPullRequest,
  Eye,
  EyeOff,
  MessageSquareWarning,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { syncWebPushSubscription } from '../utils/push';
import { getGroupComputedStatus } from '../utils/groupStatus';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../context/LanguageContext';
import { useTeamSocket } from '../hooks/useTeamSocket';
import type {
  AppNotification,
  BugReport,
  BugReportStatus,
  PresenceUpdatePayload,
  ReviewContainerItem,
  Task,
  WorkspaceData,
} from '../types';
import { WorkspaceHeader } from '../components/workspace/WorkspaceHeader';
import { TaskCard } from '../components/workspace/TaskCard';
import { TaskDetailModal } from '../components/workspace/TaskDetailModal';
import { TaskFormModal } from '../components/workspace/TaskFormModal';
import { UnlockTaskModal } from '../components/workspace/UnlockTaskModal';
import { PrConfirmModal, type ContainerPrTarget } from '../components/workspace/PrConfirmModal';
import { ManageMembersModal } from '../components/workspace/ManageMembersModal';
import { ManageTagsModal } from '../components/workspace/ManageTagsModal';
import { ManageGroupsModal } from '../components/workspace/ManageGroupsModal';
import { BulkImportModal } from '../components/workspace/BulkImportModal';
import { ContainerCard } from '../components/workspace/ContainerCard';
import { ContainerView } from '../components/workspace/ContainerView';
import { HelpRequestModal } from '../components/workspace/HelpRequestModal';
import { NotificationPromptModal } from '../components/workspace/NotificationPromptModal';
import { BugReportsSection } from '../components/workspace/BugReportsSection';
import { BugReportFormModal } from '../components/workspace/BugReportFormModal';
import { ReviewSection } from '../components/workspace/ReviewSection';
import { TeamAnnouncementBanner } from '../components/workspace/TeamAnnouncementBanner';
import { McpConnectModal } from '../components/workspace/McpConnectModal';
import { Button } from '../components/ui/Button';

export function WorkspacePage() {
  const { token, user, sessions, switchTeam, startAddTeam, logout } = useAuth();
  const { showToast } = useToast();
  const { t } = useI18n();

  const [activeTab, setActiveTab] = useState<'tasks' | 'review' | 'bugs'>('tasks');
  const [hideCompletedTasks, setHideCompletedTasks] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [bugs, setBugs] = useState<BugReport[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [browserPermission, setBrowserPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission));
  const [notifPromptOpen, setNotifPromptOpen] = useState(false);

  // Team Lead filter
  const [selectedMemberId, setSelectedMemberId] = useState('');

  // Active modals & action state
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [busyContainerId, setBusyContainerId] = useState<string | null>(null);
  const [busyBugId, setBusyBugId] = useState<string | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<Task | null>(null);
  const [prTarget, setPrTarget] = useState<Task | null>(null);
  const [containerPrTarget, setContainerPrTarget] = useState<ContainerPrTarget | null>(null);
  const [helpTarget, setHelpTarget] = useState<Task | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [bugFormOpen, setBugFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [quickGroupId, setQuickGroupId] = useState<string | null>(null);
  const [quickSubgroupId, setQuickSubgroupId] = useState<string | null>(null);
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [tagsModalOpen, setTagsModalOpen] = useState(false);
  const [groupsModalOpen, setGroupsModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [mcpModalOpen, setMcpModalOpen] = useState(false);

  // Drill-down navigation: All tasks -> Group -> Subgroup
  const [openedGroupId, setOpenedGroupId] = useState<string | null>(null);
  const [openedSubgroupId, setOpenedSubgroupId] = useState<string | null>(null);

  const teamId = user?.teamId ?? '';
  const isLead = user?.role === 'LEAD';

  // Automatically sync Web Push subscription if permission is already granted (e.g. iOS PWA)
  useEffect(() => {
    if (!teamId) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      void syncWebPushSubscription(teamId);
    }
  }, [teamId, user?.memberId, user?.role]);

  // Show notification opt-in modal upon entering a team if permission is still default
  useEffect(() => {
    if (!teamId) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
    const promptKey = `onewaytasks_notif_prompted_${teamId}`;
    if (!sessionStorage.getItem(promptKey)) {
      const timer = window.setTimeout(() => {
        setNotifPromptOpen(true);
      }, 450);
      return () => window.clearTimeout(timer);
    }
  }, [teamId]);

  const handleEnableBrowserNotifications = useCallback(async () => {
    if (teamId) {
      sessionStorage.setItem(`onewaytasks_notif_prompted_${teamId}`, '1');
    }
    setNotifPromptOpen(false);
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setBrowserPermission(result);
      if (result === 'granted') {
        if (teamId) {
          await syncWebPushSubscription(teamId);
        }
        showToast(t('notifEnabledToast'), 'success');
      }
    } catch {
      // ignore
    }
  }, [teamId, showToast, t]);

  const handleDismissNotifPrompt = useCallback(() => {
    if (teamId) {
      sessionStorage.setItem(`onewaytasks_notif_prompted_${teamId}`, '1');
    }
    setNotifPromptOpen(false);
  }, [teamId]);

  const loadWorkspaceData = useCallback(async () => {
    if (!teamId) return;
    setLoading(true);
    setSelectedMemberId('');
    setDetailTask(null);
    setUnlockTarget(null);
    setPrTarget(null);
    setHelpTarget(null);
    try {
      const [wsRes, tasksRes, notifRes, bugsRes] = await Promise.all([
        api.getWorkspace(teamId),
        api.listTasks(teamId),
        api.listNotifications(teamId),
        api.listBugReports(teamId),
      ]);
      setWorkspace(wsRes.workspace);
      setTasks(tasksRes.tasks);
      setNotifications(notifRes.notifications);
      setBugs(bugsRes.bugs);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        showToast('Session expired', 'error');
        logout(teamId);
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Failed to load workspace');
    } finally {
      setLoading(false);
    }
  }, [teamId, logout, showToast]);

  const refreshWorkspaceMeta = useCallback(async () => {
    if (!teamId) return;
    try {
      const { workspace: ws } = await api.getWorkspace(teamId);
      setWorkspace(ws);
    } catch {
      // silent refresh failure
    }
  }, [teamId]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Real-time Socket.io handlers
  const handleSocketTaskCreated = useCallback((task: Task) => {
    setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev : [task, ...prev]));
  }, []);

  const handleSocketTaskUpdated = useCallback((updated: Task) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === updated.id
          ? {
              ...updated,
              fullDescription: t.fullDescription ?? updated.fullDescription,
              isLocked: t.fullDescription ? false : updated.isLocked,
            }
          : t
      )
    );
    setDetailTask((curr) =>
      curr && curr.id === updated.id
        ? {
            ...updated,
            fullDescription: curr.fullDescription ?? updated.fullDescription,
            isLocked: curr.fullDescription ? false : updated.isLocked,
          }
        : curr
    );
  }, []);

  const handleSocketTaskDeleted = useCallback(({ id }: { id: string }) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setDetailTask((curr) => (curr && curr.id === id ? null : curr));
  }, []);

  const handleSocketBugCreated = useCallback((bug: BugReport) => {
    setBugs((prev) => (prev.some((b) => b.id === bug.id) ? prev : [bug, ...prev]));
  }, []);

  const handleSocketBugUpdated = useCallback((updated: BugReport) => {
    setBugs((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  }, []);

  const handleSocketBugDeleted = useCallback(({ id }: { id: string }) => {
    setBugs((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const handleSocketNotification = useCallback(
    (notification: AppNotification) => {
      if (!user || notification.teamId !== user.teamId) return;

      const isForMe =
        (user.role === 'LEAD' && notification.targetRole === 'LEAD') ||
        (user.role === 'MEMBER' &&
          notification.targetRole === 'MEMBER' &&
          notification.targetMemberId === user.memberId);

      if (!isForMe) return;

      setNotifications((prev) =>
        prev.some((n) => n.id === notification.id) ? prev : [notification, ...prev]
      );

      showToast(notification.message, 'info');
    },
    [user, showToast]
  );

  const handleSocketPresenceUpdated = useCallback((payload: PresenceUpdatePayload) => {
    const onlineSet = new Set(payload.onlineKeys);
    setWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        leadOnline: onlineSet.has('__LEAD__'),
        leadLastSeenAt:
          payload.updatedKey === '__LEAD__' ? payload.lastSeenAt : prev.leadLastSeenAt,
        members: prev.members.map((m) => ({
          ...m,
          isOnline: onlineSet.has(m.id),
          lastSeenAt: payload.updatedKey === m.id ? payload.lastSeenAt : m.lastSeenAt,
        })),
      };
    });
  }, []);

  const { connected } = useTeamSocket({
    token,
    teamId: teamId || null,
    onTaskCreated: handleSocketTaskCreated,
    onTaskUpdated: handleSocketTaskUpdated,
    onTaskDeleted: handleSocketTaskDeleted,
    onTeamUpdated: refreshWorkspaceMeta,
    onPresenceUpdated: handleSocketPresenceUpdated,
    onNotification: handleSocketNotification,
    onBugCreated: handleSocketBugCreated,
    onBugUpdated: handleSocketBugUpdated,
    onBugDeleted: handleSocketBugDeleted,
  });

  // Partition top-level items (ungrouped tasks + groups as clickable containers)
  const commonTasks = useMemo(
    () => tasks.filter((t) => !t.groupId && t.assigneeId === null && t.status !== 'DONE'),
    [tasks]
  );

  const commonGroups = useMemo(
    () => (workspace?.groups ?? []).filter((g) => !g.assigneeId && !g.assignedToLead),
    [workspace?.groups]
  );

  const assignedGroups = useMemo(() => {
    const withOwner = (workspace?.groups ?? []).filter(
      (g) => Boolean(g.assigneeId) || g.assignedToLead
    );
    if (isLead) {
      if (selectedMemberId) {
        return withOwner.filter((g) => g.assigneeId === selectedMemberId);
      }
      return withOwner;
    }
    return withOwner.filter((g) => g.assigneeId === user?.memberId);
  }, [workspace?.groups, isLead, selectedMemberId, user?.memberId]);

  const groupTaskStats = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    for (const task of tasks) {
      if (!task.groupId) continue;
      const st = map.get(task.groupId) ?? { total: 0, done: 0 };
      st.total++;
      if (task.status === 'DONE') st.done++;
      map.set(task.groupId, st);
    }
    return map;
  }, [tasks]);

  const openedGroup = useMemo(
    () => (openedGroupId ? (workspace?.groups ?? []).find((g) => g.id === openedGroupId) ?? null : null),
    [openedGroupId, workspace?.groups]
  );

  const openedSubgroup = useMemo(
    () =>
      openedGroup && openedSubgroupId
        ? openedGroup.subgroups.find((sg) => sg.id === openedSubgroupId) ?? null
        : null,
    [openedGroup, openedSubgroupId]
  );

  // Tasks awaiting review
  const reviewTasks = useMemo(() => {
    const inReview = tasks.filter((t) => t.status === 'IN_REVIEW');
    if (isLead) return inReview;
    return inReview.filter((t) => t.reviewerId === user?.memberId);
  }, [tasks, isLead, user?.memberId]);

  // Groups & Subgroups awaiting review
  const reviewContainers = useMemo<ReviewContainerItem[]>(() => {
    const items: ReviewContainerItem[] = [];
    for (const g of workspace?.groups ?? []) {
      if (g.status === 'IN_REVIEW') {
        const st = groupTaskStats.get(g.id) ?? { total: 0, done: 0 };
        items.push({
          kind: 'group',
          id: g.id,
          groupId: g.id,
          groupName: g.name,
          groupColor: g.color,
          name: g.name,
          shortDescription: g.shortDescription,
          status: g.status,
          prUrl: g.prUrl,
          assigneeId: g.assigneeId,
          assignee: g.assignee,
          reviewerId: g.reviewerId,
          reviewer: g.reviewer,
          totalTasks: st.total,
          doneTasks: st.done,
        });
      }
      for (const sg of g.subgroups) {
        if (sg.status === 'IN_REVIEW') {
          const sgTasks = tasks.filter((t) => t.subgroupId === sg.id);
          const doneCount = sgTasks.filter((t) => t.status === 'DONE').length;
          items.push({
            kind: 'subgroup',
            id: sg.id,
            groupId: g.id,
            groupName: g.name,
            groupColor: g.color,
            name: sg.name,
            shortDescription: sg.shortDescription,
            status: sg.status,
            prUrl: sg.prUrl,
            assigneeId: sg.assigneeId ?? g.assigneeId,
            assignee: sg.assignee ?? g.assignee,
            reviewerId: sg.reviewerId,
            reviewer: sg.reviewer,
            totalTasks: sgTasks.length,
            doneTasks: doneCount,
          });
        }
      }
    }
    if (isLead) return items;
    return items.filter((item) => item.reviewerId === user?.memberId);
  }, [workspace?.groups, groupTaskStats, tasks, isLead, user?.memberId]);

  const totalReviewCount = reviewTasks.length + reviewContainers.length;

  // Returned for changes (tasks, groups, subgroups) — visible at top of workspace & in Review tab
  const returnedTasks = useMemo(() => {
    const list = tasks.filter(
      (t) => Boolean(t.reviewComment) && t.status !== 'DONE' && t.status !== 'IN_REVIEW'
    );
    if (isLead) return list;
    return list.filter(
      (t) =>
        t.assigneeId === user?.memberId ||
        t.prSubmittedByMemberId === user?.memberId ||
        (!t.assigneeId && !t.assignedToLead)
    );
  }, [tasks, isLead, user?.memberId]);

  const returnedContainers = useMemo<ReviewContainerItem[]>(() => {
    const items: ReviewContainerItem[] = [];
    for (const g of workspace?.groups ?? []) {
      if (g.reviewComment && g.status !== 'DONE' && g.status !== 'IN_REVIEW') {
        const isMine =
          isLead ||
          g.assigneeId === user?.memberId ||
          g.prSubmittedByMemberId === user?.memberId ||
          (!g.assigneeId && !g.assignedToLead);
        if (isMine) {
          const st = groupTaskStats.get(g.id) ?? { total: 0, done: 0 };
          items.push({
            kind: 'group',
            id: g.id,
            groupId: g.id,
            groupName: g.name,
            groupColor: g.color,
            name: g.name,
            shortDescription: g.shortDescription,
            status: g.status,
            prUrl: g.prUrl,
            assigneeId: g.assigneeId,
            assignee: g.assignee,
            reviewerId: g.reviewerId,
            reviewer: g.reviewer,
            reviewComment: g.reviewComment,
            totalTasks: st.total,
            doneTasks: st.done,
          });
        }
      }
      for (const sg of g.subgroups) {
        if (sg.reviewComment && sg.status !== 'DONE' && sg.status !== 'IN_REVIEW') {
          const effAssignee = sg.assigneeId ?? g.assigneeId;
          const effLead = sg.assignedToLead || (!sg.assigneeId && g.assignedToLead);
          const isMine =
            isLead ||
            effAssignee === user?.memberId ||
            sg.prSubmittedByMemberId === user?.memberId ||
            (!effAssignee && !effLead);
          if (isMine) {
            const sgTasks = tasks.filter((t) => t.subgroupId === sg.id);
            const doneCount = sgTasks.filter((t) => t.status === 'DONE').length;
            items.push({
              kind: 'subgroup',
              id: sg.id,
              groupId: g.id,
              groupName: g.name,
              groupColor: g.color,
              name: sg.name,
              shortDescription: sg.shortDescription,
              status: sg.status,
              prUrl: sg.prUrl,
              assigneeId: effAssignee,
              assignee: sg.assignee ?? g.assignee,
              reviewerId: sg.reviewerId,
              reviewer: sg.reviewer,
              reviewComment: sg.reviewComment,
              totalTasks: sgTasks.length,
              doneTasks: doneCount,
            });
          }
        }
      }
    }
    return items;
  }, [workspace?.groups, groupTaskStats, tasks, isLead, user?.memberId]);

  const totalReturnedCount = returnedTasks.length + returnedContainers.length;

  const rawAssignedTasks = useMemo(() => {
    const withAssignee = tasks.filter((t) => !t.groupId && t.assigneeId !== null);
    if (isLead) {
      if (selectedMemberId) {
        return withAssignee.filter((t) => t.assigneeId === selectedMemberId);
      }
      return withAssignee;
    }
    return withAssignee.filter((t) => t.assigneeId === user?.memberId);
  }, [tasks, isLead, selectedMemberId, user?.memberId]);

  const completedAssignedCount = useMemo(
    () => rawAssignedTasks.filter((t) => t.status === 'DONE').length,
    [rawAssignedTasks]
  );

  // Always sort DONE tasks at the bottom, and optionally hide them
  const assignedTasks = useMemo(() => {
    const filtered = hideCompletedTasks
      ? rawAssignedTasks.filter((t) => t.status !== 'DONE')
      : rawAssignedTasks;
    return [...filtered].sort((a, b) => {
      const aDone = a.status === 'DONE' ? 1 : 0;
      const bDone = b.status === 'DONE' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [rawAssignedTasks, hideCompletedTasks]);

  const openBugsCount = useMemo(
    () => bugs.filter((b) => b.status !== 'RESOLVED').length,
    [bugs]
  );

  const handleOpenTaskById = async (taskId: string) => {
    try {
      const { task: fullTask } = await api.getTask(taskId);
      if (fullTask.isPasswordProtected && fullTask.isLocked) {
        setUnlockTarget(fullTask);
      } else {
        setDetailTask(fullTask);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    }
  };

  const handleOpenTask = async (task: Task) => {
    await handleOpenTaskById(task.id);
  };

  const handleMarkAllNotificationsRead = async () => {
    if (!teamId) return;
    try {
      await api.markNotificationsRead(teamId);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  };

  const handleSelectNotification = async (notification: AppNotification) => {
    if (!notification.isRead && teamId) {
      api.markNotificationsRead(teamId, notification.id).catch(() => {});
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n))
      );
    }
    if (notification.type === 'BUG_REPORT') {
      setActiveTab('bugs');
      return;
    }
    if (
      notification.type === 'PR_SUBMITTED' ||
      notification.type === 'REVIEW_ASSIGNED' ||
      (notification.type === 'PR_CHANGES_REQUESTED' && !notification.taskId)
    ) {
      setActiveTab('review');
      if (notification.taskId) {
        await handleOpenTaskById(notification.taskId);
      }
      return;
    }
    if (notification.taskId) {
      setActiveTab('tasks');
      await handleOpenTaskById(notification.taskId);
    }
  };

  const handleTakeTask = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      const { task: updated } = await api.takeTask(task.id);
      handleSocketTaskUpdated(updated);
      refreshWorkspaceMeta();
      showToast(t('statusAssigned'), 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleSetInProgress = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      const { task: updated } = await api.updateTaskStatus(task.id, 'IN_PROGRESS');
      handleSocketTaskUpdated(updated);
      refreshWorkspaceMeta();
      showToast(t('statusInProgress'), 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleCompleteRequest = (task: Task) => {
    if (task.requirePr) {
      setPrTarget(task);
      return;
    }
    void executeCompleteTask(task);
  };

  const executeCompleteTask = async (task: Task, prUrl?: string) => {
    setBusyTaskId(task.id);
    try {
      const { task: updated } = await api.updateTaskStatus(task.id, 'DONE', prUrl);
      handleSocketTaskUpdated(updated);
      refreshWorkspaceMeta();
      setPrTarget(null);
      if (updated.status === 'IN_REVIEW') {
        showToast(t('prSentToReviewToast'), 'info');
      } else {
        showToast(t('statusDone'), 'success');
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Error';
      showToast(msg, 'error');
      throw err;
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleAssignReviewer = async (taskId: string, reviewerId: string | null) => {
    setBusyTaskId(taskId);
    try {
      const { task: updated } = await api.assignReviewer(taskId, reviewerId);
      handleSocketTaskUpdated(updated);
      showToast(t('reviewerAssignedToast'), 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleApproveReview = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      const { task: updated } = await api.approveReview(task.id);
      handleSocketTaskUpdated(updated);
      refreshWorkspaceMeta();
      showToast(t('prApprovedToast'), 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleRequestChanges = async (task: Task, comment: string) => {
    setBusyTaskId(task.id);
    try {
      const { task: updated } = await api.requestReviewChanges(task.id, comment);
      handleSocketTaskUpdated(updated);
      refreshWorkspaceMeta();
      showToast(t('prChangesToast'), 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDeleteTask = async (task: Task) => {
    if (!window.confirm(`${t('delete')} «${task.title}»?`)) return;
    setBusyTaskId(task.id);
    try {
      await api.deleteTask(task.id);
      handleSocketTaskDeleted({ id: task.id });
      refreshWorkspaceMeta();
      showToast(t('delete'), 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleUpdateBugStatus = async (bugId: string, status: BugReportStatus) => {
    setBusyBugId(bugId);
    try {
      const { bug } = await api.updateBugReportStatus(bugId, status);
      handleSocketBugUpdated(bug);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyBugId(null);
    }
  };

  const handleDeleteBug = async (bug: BugReport) => {
    if (!window.confirm(`${t('delete')} «${bug.title}»?`)) return;
    setBusyBugId(bug.id);
    try {
      await api.deleteBugReport(bug.id);
      handleSocketBugDeleted({ id: bug.id });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyBugId(null);
    }
  };

  const handleSubmitContainerPr = async (target: ContainerPrTarget, prUrl: string) => {
    if (!teamId) return;
    setBusyContainerId(target.id);
    try {
      await api.submitContainerPr(teamId, target.kind, target.id, prUrl);
      await refreshWorkspaceMeta();
      setContainerPrTarget(null);
      showToast(t('prSubmittedToast'), 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
      throw err;
    } finally {
      setBusyContainerId(null);
    }
  };

  const handleAssignContainerReviewer = async (
    kind: 'group' | 'subgroup',
    id: string,
    reviewerId: string | null
  ) => {
    if (!teamId) return;
    setBusyContainerId(id);
    try {
      await api.assignContainerReviewer(teamId, kind, id, reviewerId);
      await refreshWorkspaceMeta();
      showToast(t('reviewerAssignedToast'), 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyContainerId(null);
    }
  };

  const handleApproveContainerReview = async (kind: 'group' | 'subgroup', id: string) => {
    if (!teamId) return;
    setBusyContainerId(id);
    try {
      await api.approveContainerReview(teamId, kind, id);
      await refreshWorkspaceMeta();
      showToast(t('prApprovedToast'), 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyContainerId(null);
    }
  };

  const handleRequestContainerChanges = async (
    kind: 'group' | 'subgroup',
    id: string,
    comment: string
  ) => {
    if (!teamId) return;
    setBusyContainerId(id);
    try {
      await api.requestContainerChanges(teamId, kind, id, comment);
      await refreshWorkspaceMeta();
      showToast(t('prChangesToast'), 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setBusyContainerId(null);
    }
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col overflow-x-hidden">
      <WorkspaceHeader
        teamName={workspace?.name ?? user.teamName}
        user={user}
        sessions={sessions}
        members={workspace?.members ?? []}
        leadOnline={workspace?.leadOnline ?? false}
        leadLastSeenAt={workspace?.leadLastSeenAt ?? null}
        leadInProgressCount={workspace?.leadInProgressCount ?? 0}
        selectedMemberId={selectedMemberId}
        notifications={notifications}
        browserPermission={browserPermission}
        onSelectMemberFilter={setSelectedMemberId}
        onSwitchTeam={switchTeam}
        onAddTeam={startAddTeam}
        onCreateTask={() => {
          setEditingTask(null);
          setQuickGroupId(null);
          setQuickSubgroupId(null);
          setFormOpen(true);
        }}
        onManageMembers={() => setMembersModalOpen(true)}
        onManageTags={() => setTagsModalOpen(true)}
        onManageGroups={() => setGroupsModalOpen(true)}
        onBulkImport={() => setImportModalOpen(true)}
        onOpenMcp={() => setMcpModalOpen(true)}
        onLogout={() => logout(user.teamId)}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onSelectNotification={handleSelectNotification}
        onEnableBrowserNotifications={handleEnableBrowserNotifications}
        socketConnected={connected}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5">
        {/* Silent team announcement banner between header and tabs */}
        <TeamAnnouncementBanner
          teamId={teamId}
          announcement={workspace?.announcement ?? null}
          isLead={isLead}
          onUpdated={(next) =>
            setWorkspace((prev) => (prev ? { ...prev, announcement: next } : prev))
          }
        />

        {/* Workspace Navigation Tabs: Tasks | Review | Bug Reports */}
        <div className="flex items-center gap-1.5 border-b border-gray-200 overflow-x-auto overflow-y-hidden no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('tasks')}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'tasks'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <ListTodo className="w-4 h-4" />
            <span>{t('tabTasks')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('review')}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'review'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <GitPullRequest className="w-4 h-4" />
            <span>{t('tabReview')}</span>
            {totalReviewCount > 0 && (
              <span className="font-mono text-[11px] px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-700">
                {totalReviewCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('bugs')}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'bugs'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <Bug className="w-4 h-4" />
            <span>{t('tabBugs')}</span>
            {openBugsCount > 0 && (
              <span className="font-mono text-[11px] px-1.5 py-0.2 rounded-full bg-red-100 text-red-700">
                {openBugsCount}
              </span>
            )}
          </button>
        </div>

        {loading ? (
          <div className="space-y-6">
            <div className="h-6 w-40 bg-gray-200 rounded animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-44 rounded-xl bg-white border border-gray-200 animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="bg-white border border-red-200 rounded-xl p-6 text-center">
            <p className="text-sm text-red-700 mb-3">{error}</p>
            <Button variant="secondary" size="sm" onClick={loadWorkspaceData}>
              <RefreshCw className="w-3.5 h-3.5" />
              {t('retry')}
            </Button>
          </div>
        ) : activeTab === 'review' ? (
          <ReviewSection
            tasks={reviewTasks}
            containers={reviewContainers}
            returnedTasks={returnedTasks}
            returnedContainers={returnedContainers}
            userRole={user.role}
            currentMemberId={user.memberId}
            members={workspace?.members ?? []}
            busyTaskId={busyTaskId}
            busyContainerId={busyContainerId}
            onOpenTask={handleOpenTask}
            onOpenContainer={(item) => {
              setActiveTab('tasks');
              setOpenedGroupId(item.groupId);
              setOpenedSubgroupId(item.kind === 'subgroup' ? item.id : null);
            }}
            onAssignReviewer={handleAssignReviewer}
            onApproveReview={handleApproveReview}
            onRequestChanges={handleRequestChanges}
            onAssignContainerReviewer={handleAssignContainerReviewer}
            onApproveContainerReview={handleApproveContainerReview}
            onRequestContainerChanges={handleRequestContainerChanges}
          />
        ) : activeTab === 'bugs' ? (
          <BugReportsSection
            bugs={bugs}
            userRole={user.role}
            busyBugId={busyBugId}
            onCreateBug={() => setBugFormOpen(true)}
            onUpdateStatus={handleUpdateBugStatus}
            onDeleteBug={handleDeleteBug}
          />
        ) : openedGroup ? (
          <ContainerView
            group={openedGroup}
            subgroup={openedSubgroup}
            allTasks={tasks}
            userRole={user.role}
            currentMemberId={user.memberId}
            busyTaskId={busyTaskId}
            busyContainerId={busyContainerId}
            onBackToAll={() => {
              setOpenedGroupId(null);
              setOpenedSubgroupId(null);
            }}
            onBackToGroup={() => setOpenedSubgroupId(null)}
            onOpenSubgroup={(sgId) => setOpenedSubgroupId(sgId)}
            onOpenTask={handleOpenTask}
            onTake={handleTakeTask}
            onSetInProgress={handleSetInProgress}
            onComplete={handleCompleteRequest}
            onAskHelp={setHelpTarget}
            onCreateTaskInContainer={(gid, sgid) => {
              setEditingTask(null);
              setQuickGroupId(gid);
              setQuickSubgroupId(sgid);
              setFormOpen(true);
            }}
            onSubmitContainerPr={setContainerPrTarget}
            onApproveContainerReview={handleApproveContainerReview}
            onRequestContainerChanges={handleRequestContainerChanges}
          />
        ) : (
          <div className="space-y-8">
            {/* Highlighted block: PRs returned for changes (Tasks, Groups, Subgroups) */}
            {totalReturnedCount > 0 && (
              <section
                aria-labelledby="changes-requested-heading"
                className="p-4 rounded-2xl bg-amber-50/70 border border-amber-300/90 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <MessageSquareWarning className="w-4 h-4 text-amber-700" />
                      <h2
                        id="changes-requested-heading"
                        className="text-sm sm:text-base font-semibold text-amber-950"
                      >
                        {t('changesRequestedBlockTitle')}
                      </h2>
                      <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900">
                        {totalReturnedCount}
                      </span>
                    </div>
                    <p className="text-xs text-amber-800/90 mt-0.5">
                      {t('changesRequestedBlockHint')}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {returnedContainers.map((item) => (
                    <ContainerCard
                      key={`top-returned:${item.kind}:${item.id}`}
                      kind={item.kind}
                      name={item.name}
                      color={item.groupColor}
                      shortDescription={item.shortDescription}
                      assigneeName={item.assignee?.name ?? null}
                      requirePr={true}
                      status={item.status}
                      reviewComment={item.reviewComment}
                      totalTasks={item.totalTasks}
                      doneTasks={item.doneTasks}
                      onOpen={() => {
                        setOpenedGroupId(item.groupId);
                        setOpenedSubgroupId(item.kind === 'subgroup' ? item.id : null);
                      }}
                    />
                  ))}
                  {returnedTasks.map((task) => (
                    <TaskCard
                      key={`top-returned:task:${task.id}`}
                      task={task}
                      variant="assigned"
                      userRole={user.role}
                      currentMemberId={user.memberId}
                      busyTaskId={busyTaskId}
                      onOpen={handleOpenTask}
                      onTake={handleTakeTask}
                      onSetInProgress={handleSetInProgress}
                      onComplete={handleCompleteRequest}
                      onAskHelp={setHelpTarget}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Highlighted block for Member: tasks & groups/subgroups assigned to them for PR review */}
            {!isLead && totalReviewCount > 0 && (
              <section
                aria-labelledby="member-review-heading"
                className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200/80 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <GitPullRequest className="w-4 h-4 text-purple-700" />
                      <h2
                        id="member-review-heading"
                        className="text-sm sm:text-base font-semibold text-purple-950"
                      >
                        {t('awaitingYourReview')}
                      </h2>
                      <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-purple-200/70 text-purple-800">
                        {totalReviewCount}
                      </span>
                    </div>
                    <p className="text-xs text-purple-700/80 mt-0.5">
                      {t('awaitingYourReviewHint')}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {reviewContainers.map((item) => (
                    <ContainerCard
                      key={`${item.kind}:${item.id}`}
                      kind={item.kind}
                      name={item.name}
                      color={item.groupColor}
                      shortDescription={item.shortDescription}
                      assigneeName={item.assignee?.name ?? null}
                      requirePr={true}
                      status={item.status}
                      totalTasks={item.totalTasks}
                      doneTasks={item.doneTasks}
                      onOpen={() => {
                        setOpenedGroupId(item.groupId);
                        setOpenedSubgroupId(item.kind === 'subgroup' ? item.id : null);
                      }}
                    />
                  ))}
                  {reviewTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      variant="review"
                      userRole={user.role}
                      currentMemberId={user.memberId}
                      busyTaskId={busyTaskId}
                      onOpen={handleOpenTask}
                      onTake={handleTakeTask}
                      onSetInProgress={handleSetInProgress}
                      onComplete={handleCompleteRequest}
                      onAskHelp={setHelpTarget}
                      onApproveReview={handleApproveReview}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Section 1: Shared Tasks */}
            <section aria-labelledby="common-tasks-heading">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2">
                  <h2
                    id="common-tasks-heading"
                    className="text-sm sm:text-base font-semibold text-gray-900"
                  >
                    {t('commonTasks')}
                  </h2>
                  <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-gray-200/70 text-gray-700">
                    {commonGroups.length + commonTasks.length}
                  </span>
                </div>
                <span className="text-xs text-gray-500 hidden sm:inline">
                  {t('commonTasksHint')}
                </span>
              </div>

              {commonGroups.length === 0 && commonTasks.length === 0 ? (
                <div className="bg-white border border-gray-200 border-dashed rounded-xl p-8 text-center">
                  <Inbox className="w-5 h-5 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-gray-700">{t('noCommonTasks')}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isLead ? t('noCommonTasksLead') : t('noCommonTasksMember')}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {[...commonGroups]
                    .sort((a, b) => {
                      const aDone = getGroupComputedStatus(a, tasks) === 'DONE' ? 1 : 0;
                      const bDone = getGroupComputedStatus(b, tasks) === 'DONE' ? 1 : 0;
                      return aDone - bDone;
                    })
                    .map((group) => {
                    const st = groupTaskStats.get(group.id) ?? { total: 0, done: 0 };
                    const groupStatus = getGroupComputedStatus(group, tasks);
                    return (
                      <ContainerCard
                        key={group.id}
                        kind="group"
                        name={group.name}
                        color={group.color}
                        shortDescription={group.shortDescription}
                        assigneeName={null}
                        requirePr={group.requirePr}
                        status={group.status}
                        groupStatus={groupStatus}
                        reviewComment={group.reviewComment}
                        hasSubgroupChangesRequested={group.subgroups.some(
                          (sg) =>
                            Boolean(sg.reviewComment) &&
                            sg.status !== 'DONE' &&
                            sg.status !== 'IN_REVIEW'
                        )}
                        subgroupsCount={group.subgroups.length}
                        totalTasks={st.total}
                        doneTasks={st.done}
                        onOpen={() => {
                          setOpenedGroupId(group.id);
                          setOpenedSubgroupId(null);
                        }}
                      />
                    );
                  })}
                  {commonTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      variant="common"
                      userRole={user.role}
                      currentMemberId={user.memberId}
                      busyTaskId={busyTaskId}
                      onOpen={handleOpenTask}
                      onTake={handleTakeTask}
                      onSetInProgress={handleSetInProgress}
                      onComplete={handleCompleteRequest}
                      onAskHelp={setHelpTarget}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Section 2: Assigned Tasks */}
            <section
              aria-labelledby="assigned-tasks-heading"
              className="pt-2 border-t border-gray-200/70"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                <div className="flex items-center gap-2">
                  <h2
                    id="assigned-tasks-heading"
                    className="text-sm sm:text-base font-semibold text-gray-900"
                  >
                    {isLead
                      ? selectedMemberId
                        ? `${t('assignedToPrefix')}: ${
                            selectedMemberId === '__LEAD__'
                              ? t('teamLead')
                              : (workspace?.members.find((m) => m.id === selectedMemberId)?.name ??
                                '')
                          }`
                        : t('assignedTeamTasks')
                      : t('assignedToYou')}
                  </h2>
                  <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB]">
                    {assignedGroups.length + assignedTasks.length}
                  </span>
                </div>

                {completedAssignedCount > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setHideCompletedTasks((v) => !v)}
                  >
                    {hideCompletedTasks ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {hideCompletedTasks ? t('showCompleted') : t('hideCompleted')} (
                      {completedAssignedCount})
                    </span>
                  </Button>
                )}
              </div>

              {assignedGroups.length === 0 && assignedTasks.length === 0 ? (
                <div className="bg-white border border-gray-200 border-dashed rounded-xl p-8 text-center">
                  <CheckCircle2 className="w-5 h-5 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-gray-700">
                    {isLead ? t('noAssignedTasksLead') : t('noAssignedTasksMember')}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isLead ? t('noAssignedHintLead') : t('noAssignedHintMember')}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {[...assignedGroups]
                    .sort((a, b) => {
                      const aDone = getGroupComputedStatus(a, tasks) === 'DONE' ? 1 : 0;
                      const bDone = getGroupComputedStatus(b, tasks) === 'DONE' ? 1 : 0;
                      return aDone - bDone;
                    })
                    .map((group) => {
                    const st = groupTaskStats.get(group.id) ?? { total: 0, done: 0 };
                    const groupStatus = getGroupComputedStatus(group, tasks);
                    return (
                      <ContainerCard
                        key={group.id}
                        kind="group"
                        name={group.name}
                        color={group.color}
                        shortDescription={group.shortDescription}
                        assigneeName={group.assignee?.name ?? null}
                        requirePr={group.requirePr}
                        status={group.status}
                        groupStatus={groupStatus}
                        reviewComment={group.reviewComment}
                        hasSubgroupChangesRequested={group.subgroups.some(
                          (sg) =>
                            Boolean(sg.reviewComment) &&
                            sg.status !== 'DONE' &&
                            sg.status !== 'IN_REVIEW'
                        )}
                        subgroupsCount={group.subgroups.length}
                        totalTasks={st.total}
                        doneTasks={st.done}
                        onOpen={() => {
                          setOpenedGroupId(group.id);
                          setOpenedSubgroupId(null);
                        }}
                      />
                    );
                  })}
                  {assignedTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      variant="assigned"
                      userRole={user.role}
                      currentMemberId={user.memberId}
                      busyTaskId={busyTaskId}
                      onOpen={handleOpenTask}
                      onTake={handleTakeTask}
                      onSetInProgress={handleSetInProgress}
                      onComplete={handleCompleteRequest}
                      onAskHelp={setHelpTarget}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Modals */}
      <NotificationPromptModal
        open={notifPromptOpen}
        onEnable={handleEnableBrowserNotifications}
        onLater={handleDismissNotifPrompt}
      />

      <UnlockTaskModal
        task={unlockTarget}
        onClose={() => setUnlockTarget(null)}
        onUnlocked={(unlockedTask) => {
          setUnlockTarget(null);
          setDetailTask(unlockedTask);
        }}
      />

      <TaskDetailModal
        task={detailTask}
        userRole={user.role}
        currentMemberId={user.memberId}
        members={workspace?.members ?? []}
        busy={Boolean(detailTask && busyTaskId === detailTask.id)}
        onClose={() => setDetailTask(null)}
        onEdit={(task) => {
          setDetailTask(null);
          setEditingTask(task);
          setFormOpen(true);
        }}
        onDelete={handleDeleteTask}
        onTake={handleTakeTask}
        onSetInProgress={handleSetInProgress}
        onComplete={handleCompleteRequest}
        onAskHelp={(task) => {
          setDetailTask(null);
          setHelpTarget(task);
        }}
        onAssignReviewer={handleAssignReviewer}
        onApproveReview={handleApproveReview}
        onRequestChanges={handleRequestChanges}
      />

      <TaskFormModal
        open={formOpen}
        teamId={teamId}
        userRole={user.role}
        currentMemberId={user.memberId}
        members={workspace?.members ?? []}
        tags={workspace?.tags ?? []}
        groups={workspace?.groups ?? []}
        initialGroupId={quickGroupId}
        initialSubgroupId={quickSubgroupId}
        editingTask={editingTask}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
          setQuickGroupId(null);
          setQuickSubgroupId(null);
        }}
        onSaved={(savedTask, isEditMode) => {
          if (isEditMode) {
            handleSocketTaskUpdated(savedTask);
          } else {
            handleSocketTaskCreated(savedTask);
          }
          refreshWorkspaceMeta();
        }}
        onTagCreated={(tag) => {
          setWorkspace((prev) =>
            prev ? { ...prev, tags: [...prev.tags, tag] } : prev
          );
        }}
      />

      <BugReportFormModal
        open={bugFormOpen}
        teamId={teamId}
        tags={workspace?.tags ?? []}
        onClose={() => setBugFormOpen(false)}
        onCreated={handleSocketBugCreated}
      />

      <PrConfirmModal
        task={prTarget}
        containerTarget={containerPrTarget}
        loading={Boolean(
          (prTarget && busyTaskId === prTarget.id) ||
            (containerPrTarget && busyContainerId === containerPrTarget.id)
        )}
        onClose={() => {
          setPrTarget(null);
          setContainerPrTarget(null);
        }}
        onConfirmTask={executeCompleteTask}
        onConfirmContainer={handleSubmitContainerPr}
      />

      <HelpRequestModal task={helpTarget} onClose={() => setHelpTarget(null)} />

      <ManageMembersModal
        open={membersModalOpen}
        teamId={teamId}
        isLead={isLead}
        leadOnline={workspace?.leadOnline ?? false}
        leadLastSeenAt={workspace?.leadLastSeenAt ?? null}
        leadInProgressCount={workspace?.leadInProgressCount ?? 0}
        members={workspace?.members ?? []}
        onClose={() => setMembersModalOpen(false)}
        onUpdated={() => {
          refreshWorkspaceMeta();
          loadWorkspaceData();
        }}
      />

      <ManageTagsModal
        open={tagsModalOpen}
        teamId={teamId}
        tags={workspace?.tags ?? []}
        onClose={() => setTagsModalOpen(false)}
        onUpdated={() => {
          refreshWorkspaceMeta();
          loadWorkspaceData();
        }}
      />

      <ManageGroupsModal
        open={groupsModalOpen}
        teamId={teamId}
        groups={workspace?.groups ?? []}
        members={workspace?.members ?? []}
        onClose={() => setGroupsModalOpen(false)}
        onUpdated={() => {
          refreshWorkspaceMeta();
          loadWorkspaceData();
        }}
      />

      <BulkImportModal
        open={importModalOpen}
        teamId={teamId}
        members={workspace?.members ?? []}
        onClose={() => setImportModalOpen(false)}
        onImported={() => {
          refreshWorkspaceMeta();
          loadWorkspaceData();
        }}
      />

      <McpConnectModal
        open={mcpModalOpen}
        user={user}
        onClose={() => setMcpModalOpen(false)}
      />
    </div>
  );
}
