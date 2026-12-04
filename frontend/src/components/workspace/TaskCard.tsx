import {
  Lock,
  GitPullRequest,
  Calendar,
  User as UserIcon,
  Play,
  Check,
  Hand,
  ExternalLink,
  MessageSquareWarning,
} from 'lucide-react';
import type { Task, UserRole } from '../../types';
import { TagBadge } from '../ui/TagBadge';
import { Button } from '../ui/Button';
import { formatDateShort, isOverdue } from '../../utils/date';

interface TaskCardProps {
  task: Task;
  variant: 'common' | 'assigned';
  userRole: UserRole;
  currentMemberId: string | null;
  busyTaskId: string | null;
  onOpen: (task: Task) => void;
  onTake: (task: Task) => void;
  onSetInProgress: (task: Task) => void;
  onComplete: (task: Task) => void;
  onAskHelp: (task: Task) => void;
}

const statusLabel: Record<Task['status'], { text: string; className: string }> = {
  OPEN: { text: 'Открыта', className: 'bg-gray-100 text-gray-600' },
  ASSIGNED: { text: 'Назначена', className: 'bg-blue-50 text-blue-700' },
  IN_PROGRESS: { text: 'В работе', className: 'bg-amber-50 text-amber-700' },
  DONE: { text: 'Выполнено', className: 'bg-emerald-50 text-emerald-700' },
};

export function TaskCard({
  task,
  variant,
  userRole,
  currentMemberId,
  busyTaskId,
  onOpen,
  onTake,
  onSetInProgress,
  onComplete,
  onAskHelp,
}: TaskCardProps) {
  const isBusy = busyTaskId === task.id;
  const isDone = task.status === 'DONE';
  const overdue = isOverdue(task.deadline, isDone);
  const canManageStatus =
    userRole === 'LEAD' || (userRole === 'MEMBER' && task.assigneeId === currentMemberId);

  return (
    <article
      onClick={() => onOpen(task)}
      className={`group bg-white border rounded-xl p-4 flex flex-col justify-between gap-3 transition-all duration-150 cursor-pointer hover:border-gray-300 hover:shadow-xs ${
        isDone ? 'border-gray-200/80 bg-gray-50/40' : 'border-gray-200'
      }`}
    >
      <div className="space-y-2.5">
        {/* Top row: tags + indicators */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {task.tags.slice(0, 3).map((tag) => (
              <TagBadge key={tag.id} tag={tag} />
            ))}
            {variant === 'assigned' && (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${statusLabel[task.status].className}`}
              >
                {statusLabel[task.status].text}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {task.isPasswordProtected && (
              <span
                className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-amber-50 text-amber-700 border border-amber-200/70"
                title="Задача защищена паролем"
              >
                <Lock className="w-3.5 h-3.5" />
              </span>
            )}
            {task.requirePr && !task.prUrl && (
              <span
                className="inline-flex items-center gap-1 px-1.5 h-6 rounded-md bg-gray-100 text-gray-600 border border-gray-200/80 text-[11px] font-medium"
                title="Для завершения требуется ссылка на Pull Request"
              >
                <GitPullRequest className="w-3 h-3" />
                PR
              </span>
            )}
          </div>
        </div>

        {/* Title & short description */}
        <div>
          <h3
            className={`text-[15px] font-semibold leading-snug group-hover:text-[#2563EB] transition-colors ${
              isDone ? 'text-gray-500 line-through decoration-gray-300' : 'text-gray-900'
            }`}
          >
            {task.title}
          </h3>
          <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
            {task.shortDescription}
          </p>
        </div>

        {/* PR Link badge if added */}
        {task.prUrl && (
          <div>
            <a
              href={task.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-mono hover:bg-emerald-100/80 transition-colors max-w-full"
            >
              <GitPullRequest className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Pull Request</span>
              <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
            </a>
          </div>
        )}
      </div>

      {/* Footer: meta + action buttons */}
      <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
          <span
            className={`inline-flex items-center gap-1 ${
              overdue ? 'text-red-600 font-medium' : ''
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            {formatDateShort(task.deadline)}
          </span>

          {variant === 'assigned' && task.assignee && (
            <span className="inline-flex items-center gap-1 text-gray-600">
              <UserIcon className="w-3.5 h-3.5 text-gray-400" />
              {task.assignee.name}
            </span>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {variant === 'common' && userRole === 'MEMBER' && (
            <Button
              variant="primary"
              size="sm"
              loading={isBusy}
              onClick={() => onTake(task)}
            >
              <Hand className="w-3.5 h-3.5" />
              Взять
            </Button>
          )}

          {variant === 'assigned' && canManageStatus && (
            <>
              {task.status !== 'IN_PROGRESS' && !isDone && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={isBusy}
                  onClick={() => onSetInProgress(task)}
                >
                  <Play className="w-3 h-3" />
                  В работе
                </Button>
              )}

              {!isDone && (
                <Button
                  variant="success"
                  size="sm"
                  loading={isBusy}
                  onClick={() => onComplete(task)}
                >
                  <Check className="w-3.5 h-3.5" />
                  Выполнено
                </Button>
              )}

              {!isDone && userRole === 'MEMBER' && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onAskHelp(task)}
                  title="Написать тимлиду о сложности"
                  className="text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                >
                  <MessageSquareWarning className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Помощь</span>
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
