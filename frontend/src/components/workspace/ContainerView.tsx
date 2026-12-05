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
  Eye,
  EyeOff,
  Inbox,
  ChevronRight,
} from 'lucide-react';
import type { Task, TaskGroup, TaskSubgroup, UserRole } from '../../types';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ContainerCard } from './ContainerCard';
import { TaskCard } from './TaskCard';
import { useI18n } from '../../context/LanguageContext';

interface ContainerViewProps {
  group: TaskGroup;
  subgroup: TaskSubgroup | null;
  allTasks: Task[];
  userRole: UserRole;
  currentMemberId: string | null;
  busyTaskId: string | null;
  onBackToAll: () => void;
  onBackToGroup: () => void;
  onOpenSubgroup: (subgroupId: string) => void;
  onOpenTask: (task: Task) => void;
  onTake: (task: Task) => void;
  onSetInProgress: (task: Task) => void;
  onComplete: (task: Task) => void;
  onAskHelp: (task: Task) => void;
  onCreateTaskInContainer: (groupId: string, subgroupId: string | null) => void;
}

export function ContainerView({
  group,
  subgroup,
  allTasks,
  userRole,
  currentMemberId,
  busyTaskId,
  onBackToAll,
  onBackToGroup,
  onOpenSubgroup,
  onOpenTask,
  onTake,
  onSetInProgress,
  onComplete,
  onAskHelp,
  onCreateTaskInContainer,
}: ContainerViewProps) {
  const { t } = useI18n();
  const isLead = userRole === 'LEAD';
  const [specOpen, setSpecOpen] = useState(false);
  const [hideCompleted, setHideCompleted] = useState(false);

  const activeContainer = subgroup ?? group;
  const isSubgroupLevel = Boolean(subgroup);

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

              {activeContainer.requirePr && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200">
                  <GitPullRequest className="w-3.5 h-3.5" />
                  {t('requirePrBadge')}
                </span>
              )}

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
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-100 shrink-0">
            {activeContainer.fullDescription && (
              <Button variant="secondary" size="sm" onClick={() => setSpecOpen(true)}>
                <FileText className="w-3.5 h-3.5" />
                {t('openSpecBtn')}
              </Button>
            )}
            {isLead && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onCreateTaskInContainer(group.id, subgroup?.id ?? null)}
              >
                <Plus className="w-3.5 h-3.5" />
                {t('newTask')}
              </Button>
            )}
          </div>
        </div>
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
            {group.subgroups.map((sg) => {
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
