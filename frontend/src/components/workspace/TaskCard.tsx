import {
  Lock,
  GitPullRequest,
  Calendar,
  User as UserIcon,
  UserCheck,
  Play,
  Check,
  Hand,
  ExternalLink,
  MessageSquareWarning,
  CheckCircle2,
  Folder,
} from 'lucide-react';
import type { Task, UserRole } from '../../types';
import { TagBadge } from '../ui/TagBadge';
import { Button } from '../ui/Button';
import { formatDateShort, isOverdue } from '../../utils/date';
import { useI18n } from '../../context/LanguageContext';

interface TaskCardProps {
  task: Task;
  variant: 'common' | 'assigned' | 'review';
  userRole: UserRole;
  currentMemberId: string | null;
  busyTaskId: string | null;
  onOpen: (task: Task) => void;
  onTake: (task: Task) => void;
  onSetInProgress: (task: Task) => void;
  onComplete: (task: Task) => void;
  onAskHelp: (task: Task) => void;
  onApproveReview?: (task: Task) => void;
}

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
  onApproveReview,
}: TaskCardProps) {
  const { t } = useI18n();
  const isBusy = busyTaskId === task.id;
  const isDone = task.status === 'DONE';
  const isInReview = task.status === 'IN_REVIEW';
  const overdue = isOverdue(task.deadline, isDone);
  const canManageStatus =
    userRole === 'LEAD' || (userRole === 'MEMBER' && task.assigneeId === currentMemberId);

  const statusLabel: Record<Task['status'], { text: string; className: string }> = {
    OPEN: { text: t('statusOpen'), className: 'bg-gray-100 text-gray-600' },
    ASSIGNED: { text: t('statusAssigned'), className: 'bg-blue-50 text-blue-700' },
    IN_PROGRESS: { text: t('statusInProgress'), className: 'bg-amber-50 text-amber-700' },
    IN_REVIEW: { text: t('statusInReview'), className: 'bg-purple-50 text-purple-700' },
    DONE: { text: t('statusDone'), className: 'bg-gray-200/80 text-gray-600' },
  };

  const hasChangesRequested = Boolean(task.reviewComment && !isDone && task.status !== 'IN_REVIEW');

  return (
    <article
      onClick={() => onOpen(task)}
      className={`group border rounded-xl p-4 flex flex-col justify-between gap-3 transition-all duration-150 cursor-pointer ${
        isDone
          ? 'border-gray-200 bg-gray-100/85 opacity-75 grayscale-[35%] hover:opacity-90'
          : hasChangesRequested
          ? 'border-amber-300 bg-amber-50/20 hover:border-amber-400 hover:shadow-xs'
          : variant === 'review'
          ? 'border-purple-200 bg-purple-50/25 hover:border-purple-300 hover:shadow-xs'
          : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-xs'
      }`}
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {task.tags.slice(0, 3).map((tag) => (
              <TagBadge key={tag.id} tag={tag} />
            ))}
            {hasChangesRequested ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                <MessageSquareWarning className="w-3 h-3 text-amber-700" />
                {t('changesRequestedBadge')}
              </span>
            ) : (
              variant !== 'common' && (
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${statusLabel[task.status].className}`}
                >
                  {statusLabel[task.status].text}
                </span>
              )
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {task.isPasswordProtected && (
              <span
                className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-amber-50 text-amber-700 border border-amber-200/70"
                title={t('protectedHint')}
              >
                <Lock className="w-3.5 h-3.5" />
              </span>
            )}
            {task.requirePr && !task.prUrl && (
              <span
                className="inline-flex items-center gap-1 px-1.5 h-6 rounded-md bg-gray-100 text-gray-600 border border-gray-200/80 text-[11px] font-medium"
                title={t('prRequiredHint')}
              >
                <GitPullRequest className="w-3 h-3" />
                PR
              </span>
            )}
          </div>
        </div>

        <div>
          {task.group && (
            <div className="inline-flex items-center gap-1 text-[11px] text-gray-500 mb-1 max-w-full">
              <Folder className="w-3 h-3 shrink-0" style={{ color: task.group.color }} />
              <span className="truncate">
                {task.group.name}
                {task.subgroup ? ` / ${task.subgroup.name}` : ''}
              </span>
            </div>
          )}
          <h3
            className={`text-[15px] font-semibold leading-snug group-hover:text-[#2563EB] transition-colors ${
              isDone ? 'text-gray-500 line-through decoration-gray-400' : 'text-gray-900'
            }`}
          >
            {task.title}
          </h3>
          <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
            {task.shortDescription}
          </p>
          {task.reviewComment && !isDone && (
            <div className="mt-2 flex items-start gap-1.5 p-2 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900">
              <MessageSquareWarning className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold block">{t('reviewCommentLabel')}:</span>
                <span className="line-clamp-2 break-words">{task.reviewComment}</span>
              </div>
            </div>
          )}
        </div>

        {task.prUrl && (
          <div>
            <a
              href={task.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-mono transition-colors max-w-full ${
                isInReview
                  ? 'bg-purple-50 text-purple-700 border-purple-200/80 hover:bg-purple-100/80'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/80'
              }`}
            >
              <GitPullRequest className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Pull Request</span>
              <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
            </a>
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-gray-200/60 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
          <span
            className={`inline-flex items-center gap-1 ${
              overdue ? 'text-red-600 font-medium' : ''
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            {task.deadline ? formatDateShort(task.deadline) : t('noDeadline')}
          </span>

          {variant !== 'common' && task.assignee && (
            <span className="inline-flex items-center gap-1 text-gray-600">
              <UserIcon className="w-3.5 h-3.5 text-gray-400" />
              {task.assignee.name}
            </span>
          )}

          {isInReview && task.reviewer && (
            <span className="inline-flex items-center gap-1 text-purple-700 font-medium">
              <UserCheck className="w-3.5 h-3.5" />
              {task.reviewer.name}
            </span>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {variant === 'common' && (
            <Button variant="primary" size="sm" loading={isBusy} onClick={() => onTake(task)}>
              <Hand className="w-3.5 h-3.5" />
              {t('takeTask')}
            </Button>
          )}

          {variant === 'review' && onApproveReview && (
            <Button
              variant="success"
              size="sm"
              loading={isBusy}
              onClick={() => onApproveReview(task)}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t('approvePrBtn')}
            </Button>
          )}

          {variant === 'assigned' && canManageStatus && !isDone && !isInReview && (
            <>
              {task.status !== 'IN_PROGRESS' && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={isBusy}
                  onClick={() => onSetInProgress(task)}
                >
                  <Play className="w-3 h-3" />
                  {t('inProgressBtn')}
                </Button>
              )}

              <Button
                variant={task.requirePr ? 'primary' : 'success'}
                size="sm"
                loading={isBusy}
                onClick={() => onComplete(task)}
              >
                {task.requirePr ? (
                  <>
                    <GitPullRequest className="w-3.5 h-3.5" />
                    {t('submitForReviewBtn')}
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    {t('doneBtn')}
                  </>
                )}
              </Button>

              {userRole === 'MEMBER' && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onAskHelp(task)}
                  title={t('askLeadBtn')}
                  className="text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                >
                  <MessageSquareWarning className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('helpBtn')}</span>
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
