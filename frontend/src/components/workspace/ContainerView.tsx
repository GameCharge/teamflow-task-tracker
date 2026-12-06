import { useState, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft,
  Folder,
  CornerDownRight,
  FileText,
  Plus,
  GitPullRequest,
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  UserCheck,
  Eye,
  EyeOff,
  Inbox,
  ChevronRight,
  MessageSquareWarning,
} from 'lucide-react';
import type { Task, TaskGroup, TaskSubgroup, UserRole } from '../../types';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ContainerCard } from './ContainerCard';
import { TaskCard } from './TaskCard';
import type { ContainerPrTarget } from './PrConfirmModal';
import { useI18n } from '../../context/LanguageContext';
import { getGroupComputedStatus } from '../../utils/groupStatus';

interface ContainerViewProps {
  group: TaskGroup;
  subgroup: TaskSubgroup | null;
  allTasks: Task[];
  userRole: UserRole;
  currentMemberId: string | null;
  busyTaskId: string | null;
  busyContainerId: string | null;
  onBackToAll: () => void;
  onBackToGroup: () => void;
  onOpenSubgroup: (subgroupId: string) => void;
  onOpenTask: (task: Task) => void;
  onTake: (task: Task) => void;
  onSetInProgress: (task: Task) => void;
  onComplete: (task: Task) => void;
  onAskHelp: (task: Task) => void;
  onCreateTaskInContainer: (groupId: string, subgroupId: string | null) => void;
  onSubmitContainerPr: (target: ContainerPrTarget) => void;
  onApproveContainerReview: (kind: 'group' | 'subgroup', id: string) => void;
  onRequestContainerChanges: (kind: 'group' | 'subgroup', id: string, comment: string) => void;
}

export function ContainerView({
  group,
  subgroup,
  allTasks,
  userRole,
  currentMemberId,
  busyTaskId,
  busyContainerId,
  onBackToAll,
  onBackToGroup,
  onOpenSubgroup,
  onOpenTask,
  onTake,
  onSetInProgress,
  onComplete,
  onAskHelp,
  onCreateTaskInContainer,
  onSubmitContainerPr,
  onApproveContainerReview,
  onRequestContainerChanges,
}: ContainerViewProps) {
  const { t } = useI18n();
  const isLead = userRole === 'LEAD';
  const [specOpen, setSpecOpen] = useState(false);
  const [hideCompleted, setHideCompleted] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [changesComment, setChangesComment] = useState('');

  const activeContainer = subgroup ?? group;
  const isSubgroupLevel = Boolean(subgroup);
  const containerKind: 'group' | 'subgroup' = isSubgroupLevel ? 'subgroup' : 'group';
  const effectiveAssigneeId = subgroup ? (subgroup.assigneeId ?? group.assigneeId) : group.assigneeId;
  const effectiveAssignedToLead = subgroup
    ? subgroup.assignedToLead || (!subgroup.assigneeId && group.assignedToLead)
    : group.assignedToLead;
  const isOwner = Boolean(currentMemberId && effectiveAssigneeId === currentMemberId);
  const isCommon = !effectiveAssigneeId && !effectiveAssignedToLead;
  const canSubmitPr = isLead || isOwner || isCommon;
  const canReviewContainer =
    activeContainer.status === 'IN_REVIEW' &&
    (isLead ||
      (userRole === 'MEMBER' &&
        activeContainer.reviewerId === currentMemberId &&
        effectiveAssigneeId !== currentMemberId));
  const isContainerBusy = busyContainerId === activeContainer.id;

  // Tasks belonging to current view
  const rawTasks = useMemo(() => {
    if (subgroup) {
      return allTasks.filter((t) => t.subgroupId === subgroup.id);
    }
    return allTasks.filter((t) => t.groupId === group.id && !t.subgroupId);
  }, [allTasks, group.id, subgroup]);

  const completedCount = useMemo(
    () => rawTasks.filter((t) => t.status === 'DONE').length,
    [rawTasks]
  );

  const visibleTasks = useMemo(() => {
    const filtered = hideCompleted ? rawTasks.filter((t) => t.status !== 'DONE') : rawTasks;
    return [...filtered].sort((a, b) => {
      const aDone = a.status === 'DONE' ? 1 : 0;
      const bDone = b.status === 'DONE' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [rawTasks, hideCompleted]);

  // Stats for subgroup cards when viewing a group
  const subgroupStats = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    for (const task of allTasks) {
      if (!task.subgroupId) continue;
      const st = map.get(task.subgroupId) ?? { total: 0, done: 0 };
      st.total++;
      if (task.status === 'DONE') st.done++;
      map.set(task.subgroupId, st);
    }
    return map;
  }, [allTasks]);

  const groupTotalTasks = useMemo(
    () => allTasks.filter((t) => t.groupId === group.id).length,
    [allTasks, group.id]
  );
  const groupDoneTasks = useMemo(
    () => allTasks.filter((t) => t.groupId === group.id && t.status === 'DONE').length,
    [allTasks, group.id]
  );

  const totalHere = isSubgroupLevel ? rawTasks.length : groupTotalTasks;
  const doneHere = isSubgroupLevel ? completedCount : groupDoneTasks;
  const groupComputedStatus = useMemo(
    () => getGroupComputedStatus(group, allTasks),
    [group, allTasks]
  );

  const groupStatusBadge = {
    WAITING: {
      text: t('groupStatusWaiting'),
      className: 'bg-gray-100 text-gray-600 border-gray-200',
    },
    IN_PROGRESS: {
      text: t('groupStatusInProgress'),
      className: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    DONE: {
      text: t('groupStatusDone'),
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
  }[groupComputedStatus];

  return (
    <div className="space-y-6">
      {/* Breadcrumb bar */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
        <button
          type="button"
          onClick={onBackToAll}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-gray-100 text-gray-700 font-medium transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t('allTasksBreadcrumb')}
        </button>

        <ChevronRight className="w-3.5 h-3.5 text-gray-400" />

        {isSubgroupLevel ? (
          <>
            <button
              type="button"
              onClick={onBackToGroup}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-gray-100 text-gray-700 font-medium transition-colors max-w-[220px] truncate"
            >
              <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: group.color }} />
              <span className="truncate">{group.name}</span>
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-50 text-[#1D4ED8] font-medium max-w-[260px] truncate">
              <CornerDownRight className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{subgroup!.name}</span>
            </span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-50 text-[#1D4ED8] font-medium max-w-[300px] truncate">
            <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: group.color }} />
            <span className="truncate">{group.name}</span>
          </span>
        )}
      </div>

      {/* Container Header Banner */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold border"
                style={{
                  backgroundColor: `${group.color}14`,
                  borderColor: `${group.color}35`,
                  color: group.color,
                }}
              >
                {isSubgroupLevel ? (
                  <CornerDownRight className="w-3.5 h-3.5" />
                ) : (
                  <Folder className="w-3.5 h-3.5" />
                )}
                {isSubgroupLevel ? t('subgroupBadge') : t('groupBadge')}
              </span>

              {!isSubgroupLevel && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${groupStatusBadge.className}`}
                >
                  {groupStatusBadge.text}
                </span>
              )}

              {activeContainer.reviewComment &&
              activeContainer.status !== 'DONE' &&
              activeContainer.status !== 'IN_REVIEW' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                  <MessageSquareWarning className="w-3.5 h-3.5 text-amber-700" />
                  {t('changesRequestedBadge')}
                </span>
              ) : activeContainer.status === 'IN_REVIEW' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-purple-100 text-purple-800 border border-purple-300">
                  <GitPullRequest className="w-3.5 h-3.5" />
                  {t('containerPrInReviewBadge')}
                </span>
              ) : activeContainer.requirePr && activeContainer.status === 'DONE' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {t('containerPrApprovedBadge')}
                </span>
              ) : activeContainer.requirePr ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200">
                  <GitPullRequest className="w-3.5 h-3.5" />
                  {t('requirePrBadge')}
                </span>
              ) : null}

              <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-gray-100 text-gray-600">
                {doneHere}/{totalHere}
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-semibold text-gray-900 leading-snug break-words">
              {activeContainer.name}
            </h2>

            {activeContainer.shortDescription && (
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed break-words">
                {activeContainer.shortDescription}
              </p>
            )}

            {activeContainer.prUrl && (
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <a
                  href={activeContainer.prUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-[#1D4ED8] border border-blue-200/80 text-xs font-mono hover:bg-blue-100/80 transition-colors max-w-full"
                >
                  <GitPullRequest className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{activeContainer.prUrl}</span>
                  <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                </a>
                {activeContainer.reviewer && (
                  <span className="inline-flex items-center gap-1 text-xs text-gray-600">
                    <UserCheck className="w-3.5 h-3.5 text-purple-500" />
                    {t('reviewerLabel')}: <strong>{activeContainer.reviewer.name}</strong>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-100 shrink-0">
            {activeContainer.requirePr &&
              activeContainer.status !== 'DONE' &&
              canSubmitPr && (
                <Button
                  variant={
                    activeContainer.status === 'OPEN' && totalHere > 0 && doneHere === totalHere
                      ? 'success'
                      : 'primary'
                  }
                  size="sm"
                  loading={isContainerBusy}
                  onClick={() =>
                    onSubmitContainerPr({
                      kind: containerKind,
                      id: activeContainer.id,
                      name: activeContainer.name,
                      prUrl: activeContainer.prUrl,
                      doneTasks: doneHere,
                      totalTasks: totalHere,
                    })
                  }
                >
                  <GitPullRequest className="w-3.5 h-3.5" />
                  {activeContainer.status === 'IN_REVIEW' ? t('updatePrBtn') : t('submitPrBtn')}
                </Button>
              )}
            {activeContainer.fullDescription && (
              <Button variant="secondary" size="sm" onClick={() => setSpecOpen(true)}>
                <FileText className="w-3.5 h-3.5" />
                {t('openSpecBtn')}
              </Button>
            )}
            {isLead && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onCreateTaskInContainer(group.id, subgroup?.id ?? null)}
              >
                <Plus className="w-3.5 h-3.5" />
                {t('newTask')}
              </Button>
            )}
          </div>
        </div>

        {/* Reviewer changes-requested comment banner */}
        {activeContainer.reviewComment && activeContainer.status !== 'DONE' && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
            <MessageSquareWarning className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-amber-900">{t('reviewCommentLabel')}</p>
              <p className="whitespace-pre-wrap break-words leading-relaxed">
                {activeContainer.reviewComment}
              </p>
            </div>
          </div>
        )}

        {/* Ready-to-submit hint when all inner tasks are done */}
        {activeContainer.requirePr &&
          activeContainer.status === 'OPEN' &&
          totalHere > 0 &&
          doneHere === totalHere &&
          canSubmitPr && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-xs text-emerald-800">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                {t('containerPrReadyHint')}
              </span>
            </div>
          )}

        {/* Inline Review controls if this container is currently in review and user can review it */}
        {canReviewContainer && (
          <div className="pt-3 border-t border-purple-200/60 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="success"
                size="sm"
                loading={isContainerBusy}
                onClick={() => onApproveContainerReview(containerKind, activeContainer.id)}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t('approvePrBtn')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isContainerBusy}
                onClick={() => {
                  setChangesOpen((v) => !v);
                  setChangesComment('');
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t('requestChangesBtn')}
              </Button>
            </div>
            {changesOpen && (
              <div className="flex items-center gap-2 max-w-md">
                <input
                  type="text"
                  value={changesComment}
                  onChange={(e) => setChangesComment(e.target.value)}
                  placeholder={t('changesCommentPlaceholder')}
                  className="flex-1 h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                />
                <Button
                  variant="danger"
                  size="sm"
                  loading={isContainerBusy}
                  onClick={() => {
                    onRequestContainerChanges(containerKind, activeContainer.id, changesComment);
                    setChangesOpen(false);
                    setChangesComment('');
                  }}
                >
                  OK
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Subgroups grid (only at Group level) */}
      {!isSubgroupLevel && group.subgroups.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm sm:text-base font-semibold text-gray-900">
              {t('subgroupsHeading')}
            </h3>
            <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-gray-200/70 text-gray-700">
              {group.subgroups.length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {[...group.subgroups]
              .sort((a, b) => {
                const stA = subgroupStats.get(a.id) ?? { total: 0, done: 0 };
                const stB = subgroupStats.get(b.id) ?? { total: 0, done: 0 };
                const doneA = (a.requirePr ? a.status === 'DONE' : stA.total > 0 && stA.done === stA.total) ? 1 : 0;
                const doneB = (b.requirePr ? b.status === 'DONE' : stB.total > 0 && stB.done === stB.total) ? 1 : 0;
                return doneA - doneB;
              })
              .map((sg) => {
                const st = subgroupStats.get(sg.id) ?? { total: 0, done: 0 };
                return (
                  <ContainerCard
                    key={sg.id}
                    kind="subgroup"
                    name={sg.name}
                    color={group.color}
                    shortDescription={sg.shortDescription}
                    assigneeName={sg.assignee?.name ?? group.assignee?.name ?? null}
                    requirePr={sg.requirePr}
                    status={sg.status}
                    reviewComment={sg.reviewComment}
                    totalTasks={st.total}
                    doneTasks={st.done}
                    onOpen={() => onOpenSubgroup(sg.id)}
                  />
                );
              })}
          </div>
        </section>
      )}

      {/* Tasks inside this Group root or Subgroup */}
      {(isSubgroupLevel || rawTasks.length > 0 || group.subgroups.length === 0) && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-semibold text-gray-900">
                {isSubgroupLevel ? t('tasksInSubgroupHeading') : t('tasksInGroupHeading')}
              </h3>
              <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB]">
                {visibleTasks.length}
              </span>
            </div>

            {completedCount > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setHideCompleted((v) => !v)}
              >
                {hideCompleted ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span>
                  {hideCompleted ? t('showCompleted') : t('hideCompleted')} ({completedCount})
                </span>
              </Button>
            )}
          </div>

          {visibleTasks.length === 0 ? (
            <div className="bg-white border border-gray-200 border-dashed rounded-xl p-8 text-center">
              <Inbox className="w-5 h-5 text-gray-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-gray-700">{t('noAssignedTasksLead')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {visibleTasks.map((task) => {
                const variant =
                  task.assigneeId === null && !task.assignedToLead ? 'common' : 'assigned';
                return (
                  <TaskCard
                    key={task.id}
                    task={task}
                    variant={variant}
                    userRole={userRole}
                    currentMemberId={currentMemberId}
                    busyTaskId={busyTaskId}
                    onOpen={onOpenTask}
                    onTake={onTake}
                    onSetInProgress={onSetInProgress}
                    onComplete={onComplete}
                    onAskHelp={onAskHelp}
                  />
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Markdown Spec Modal for Group / Subgroup */}
      <Modal
        open={specOpen}
        onClose={() => setSpecOpen(false)}
        title={activeContainer.name}
        subtitle={isSubgroupLevel ? t('subgroupBadge') : t('groupBadge')}
        size="xl"
      >
        <div className="space-y-4">
          {activeContainer.shortDescription && (
            <p className="text-sm text-gray-700 leading-relaxed">
              {activeContainer.shortDescription}
            </p>
          )}
          <div className="markdown-body bg-white border border-gray-200/80 rounded-lg p-4">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {activeContainer.fullDescription}
            </ReactMarkdown>
          </div>
        </div>
      </Modal>
    </div>
  );
}
