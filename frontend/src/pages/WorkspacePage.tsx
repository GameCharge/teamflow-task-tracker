import { useState, useEffect, useCallback, useMemo } from 'react';
import { Inbox, CheckCircle2, RefreshCw } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTeamSocket } from '../hooks/useTeamSocket';
import type { Task, WorkspaceData } from '../types';
import { WorkspaceHeader } from '../components/workspace/WorkspaceHeader';
import { TaskCard } from '../components/workspace/TaskCard';
import { TaskDetailModal } from '../components/workspace/TaskDetailModal';
import { TaskFormModal } from '../components/workspace/TaskFormModal';
import { UnlockTaskModal } from '../components/workspace/UnlockTaskModal';
import { PrConfirmModal } from '../components/workspace/PrConfirmModal';
import { ManageMembersModal } from '../components/workspace/ManageMembersModal';
import { Button } from '../components/ui/Button';

export function WorkspacePage() {
  const { token, user, logout } = useAuth();
  const { showToast } = useToast();

  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Team Lead filter
  const [selectedMemberId, setSelectedMemberId] = useState('');

  // Active modals & action state
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<Task | null>(null);
  const [prTarget, setPrTarget] = useState<Task | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [membersModalOpen, setMembersModalOpen] = useState(false);

  const teamId = user?.teamId ?? '';
  const isLead = user?.role === 'LEAD';

  const loadWorkspaceData = useCallback(async () => {
    if (!teamId) return;
    try {
      const [wsRes, tasksRes] = await Promise.all([
        api.getWorkspace(teamId),
        api.listTasks(teamId),
      ]);
      setWorkspace(wsRes.workspace);
      setTasks(tasksRes.tasks);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        showToast('Сессия истекла. Войдите снова.', 'error');
        logout();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить рабочее пространство');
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
              // Preserve locally unlocked fullDescription if already unlocked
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

  const { connected } = useTeamSocket({
    token,
    teamId: teamId || null,
    onTaskCreated: handleSocketTaskCreated,
    onTaskUpdated: handleSocketTaskUpdated,
    onTaskDeleted: handleSocketTaskDeleted,
    onTeamUpdated: refreshWorkspaceMeta,
  });

  // Partition tasks into two sections
  const commonTasks = useMemo(
    () => tasks.filter((t) => t.assigneeId === null && t.status !== 'DONE'),
    [tasks]
  );

  const assignedTasks = useMemo(() => {
    const withAssignee = tasks.filter((t) => t.assigneeId !== null);
    if (isLead) {
      if (selectedMemberId) {
        return withAssignee.filter((t) => t.assigneeId === selectedMemberId);
      }
      return withAssignee;
    }
    return withAssignee.filter((t) => t.assigneeId === user?.memberId);
  }, [tasks, isLead, selectedMemberId, user?.memberId]);

  // Open task modal (handles password protection via server check)
  const handleOpenTask = async (task: Task) => {
    try {
      const { task: fullTask } = await api.getTask(task.id);
      if (fullTask.isPasswordProtected && fullTask.isLocked) {
        setUnlockTarget(fullTask);
      } else {
        setDetailTask(fullTask);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Не удалось открыть задачу', 'error');
    }
  };

  const handleTakeTask = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      const { task: updated } = await api.takeTask(task.id);
      handleSocketTaskUpdated(updated);
      refreshWorkspaceMeta();
      showToast('Задача назначена вам', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Не удалось взять задачу', 'error');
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
      showToast('Статус изменен на «В работе»', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Не удалось обновить статус', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleCompleteRequest = (task: Task) => {
    if (task.requirePr && !task.prUrl) {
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
      showToast('Задача выполнена', 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Не удалось завершить задачу';
      showToast(msg, 'error');
      throw err;
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleReturnToCommon = async (task: Task) => {
    setBusyTaskId(task.id);
    try {
      const { task: updated } = await api.updateTaskStatus(task.id, 'OPEN');
      handleSocketTaskUpdated(updated);
      refreshWorkspaceMeta();
      showToast('Задача возвращена в общие', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Не удалось вернуть задачу', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDeleteTask = async (task: Task) => {
    if (!window.confirm(`Удалить задачу «${task.title}»?`)) return;
    setBusyTaskId(task.id);
    try {
      await api.deleteTask(task.id);
      handleSocketTaskDeleted({ id: task.id });
      refreshWorkspaceMeta();
      showToast('Задача удалена', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Не удалось удалить задачу', 'error');
    } finally {
      setBusyTaskId(null);
    }
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      <WorkspaceHeader
        teamName={workspace?.name ?? user.teamName}
        user={user}
        members={workspace?.members ?? []}
        selectedMemberId={selectedMemberId}
        onSelectMemberFilter={setSelectedMemberId}
        onCreateTask={() => {
          setEditingTask(null);
          setFormOpen(true);
        }}
        onManageMembers={() => setMembersModalOpen(true)}
        onLogout={logout}
        socketConnected={connected}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {loading ? (
          <div className="space-y-6">
            <div className="h-6 w-40 bg-gray-200 rounded animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-44 rounded-xl bg-white border border-gray-200 animate-pulse" />
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="bg-white border border-red-200 rounded-xl p-6 text-center">
            <p className="text-sm text-red-700 mb-3">{error}</p>
            <Button variant="secondary" size="sm" onClick={loadWorkspaceData}>
              <RefreshCw className="w-3.5 h-3.5" />
              Повторить
            </Button>
          </div>
        ) : (
          <>
            {/* Section 1: Общие задачи */}
            <section aria-labelledby="common-tasks-heading">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2">
                  <h2
                    id="common-tasks-heading"
                    className="text-sm sm:text-base font-semibold text-gray-900"
                  >
                    Общие задачи
                  </h2>
                  <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-gray-200/70 text-gray-700">
                    {commonTasks.length}
                  </span>
                </div>
                <span className="text-xs text-gray-500 hidden sm:inline">
                  Свободные задачи, доступные для взятия в работу
                </span>
              </div>

              {commonTasks.length === 0 ? (
                <div className="bg-white border border-gray-200 border-dashed rounded-xl p-8 text-center">
                  <Inbox className="w-5 h-5 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-gray-700">Нет свободных общих задач</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isLead
                      ? 'Создайте новую задачу, и она появится здесь.'
                      : 'Все задачи уже разобраны участниками команды.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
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
                      onReturnToCommon={handleReturnToCommon}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Section 2: Назначенные вам / Задачи участников */}
            <section aria-labelledby="assigned-tasks-heading" className="pt-2 border-t border-gray-200/70">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2">
                  <h2
                    id="assigned-tasks-heading"
                    className="text-sm sm:text-base font-semibold text-gray-900"
                  >
                    {isLead
                      ? selectedMemberId
                        ? `Назначенные: ${
                            workspace?.members.find((m) => m.id === selectedMemberId)?.name ?? ''
                          }`
                        : 'Назначенные задачи команды'
                      : 'Назначенные вам'}
                  </h2>
                  <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB]">
                    {assignedTasks.length}
                  </span>
                </div>
              </div>

              {assignedTasks.length === 0 ? (
                <div className="bg-white border border-gray-200 border-dashed rounded-xl p-8 text-center">
                  <CheckCircle2 className="w-5 h-5 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-gray-700">
                    {isLead ? 'Назначенных задач нет' : 'У вас пока нет назначенных задач'}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isLead
                      ? 'Назначьте исполнителя при создании задачи или дождитесь, пока участники возьмут задачи.'
                      : 'Выберите задачу из секции «Общие задачи» выше и нажмите «Взять».'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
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
                      onReturnToCommon={handleReturnToCommon}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Modals */}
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
        onReturnToCommon={handleReturnToCommon}
      />

      <TaskFormModal
        open={formOpen}
        teamId={teamId}
        members={workspace?.members ?? []}
        tags={workspace?.tags ?? []}
        editingTask={editingTask}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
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

      <PrConfirmModal
        task={prTarget}
        loading={Boolean(prTarget && busyTaskId === prTarget.id)}
        onClose={() => setPrTarget(null)}
        onConfirm={executeCompleteTask}
      />

      <ManageMembersModal
        open={membersModalOpen}
        teamId={teamId}
        members={workspace?.members ?? []}
        onClose={() => setMembersModalOpen(false)}
        onUpdated={() => {
          refreshWorkspaceMeta();
          loadWorkspaceData();
        }}
      />
    </div>
  );
}
