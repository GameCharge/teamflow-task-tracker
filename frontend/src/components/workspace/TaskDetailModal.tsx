import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Calendar,
  Clock,
  User as UserIcon,
  UserCheck,
  GitPullRequest,
  ExternalLink,
  Pencil,
  Trash2,
  Lock,
  Play,
  Check,
  CheckCircle2,
  RotateCcw,
  Hand,
  MessageSquareWarning,
} from 'lucide-react';
import type { Task, UserRole, WorkspaceMember } from '../../types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { TagBadge } from '../ui/TagBadge';
import { formatDateShort, formatDateTimeFull, isOverdue } from '../../utils/date';
import { useI18n } from '../../context/LanguageContext';

interface TaskDetailModalProps {
  task: Task | null;
  userRole: UserRole;
  currentMemberId: string | null;
  members: WorkspaceMember[];
  busy: boolean;
  onClose: () => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onTake: (task: Task) => void;
  onSetInProgress: (task: Task) => void;
  onComplete: (task: Task) => void;
  onAskHelp: (task: Task) => void;
  onAssignReviewer: (taskId: string, reviewerId: string | null) => void;
  onApproveReview: (task: Task) => void;
  onRequestChanges: (task: Task, comment: string) => void;
}

function getLinkLabel(href: string): string | null {
  try {
    const host = new URL(href).hostname.toLowerCase();
    if (host.includes('github.com')) return 'GitHub';
    if (host.includes('gitlab.com')) return 'GitLab';
    if (host.includes('figma.com')) return 'Figma';
    return null;
  } catch {
    return null;
  }
}

export function TaskDetailModal({
  task,
  userRole,
  currentMemberId,
  members,
  busy,
  onClose,
  onEdit,
  onDelete,
  onTake,
  onSetInProgress,
  onComplete,
  onAskHelp,
  onAssignReviewer,
  onApproveReview,
  onRequestChanges,
}: TaskDetailModalProps) {
  const { t } = useI18n();
  if (!task) return null;

  const isLead = userRole === 'LEAD';
  const isDone = task.status === 'DONE';
  const isInReview = task.status === 'IN_REVIEW';
  const overdue = isOverdue(task.deadline, isDone);
  const isOwnTask = userRole === 'MEMBER' && task.assigneeId === currentMemberId;
  const canManageStatus = (isLead && task.assigneeId !== null) || isOwnTask;
  const canApproveReview =
    isInReview &&
    (isLead || (userRole === 'MEMBER' && task.reviewerId === currentMemberId && task.assigneeId !== currentMemberId));
  const eligibleReviewers = members.filter((m) => m.id !== task.assigneeId);

  const statusBadge: Record<Task['status'], { text: string; className: string }> = {
    OPEN: { text: t('statusCommon'), className: 'bg-gray-100 text-gray-700 border-gray-200' },
    ASSIGNED: { text: t('statusAssigned'), className: 'bg-blue-50 text-blue-700 border-blue-200' },
    IN_PROGRESS: { text: t('statusInProgress'), className: 'bg-amber-50 text-amber-700 border-amber-200' },
    IN_REVIEW: { text: t('statusInReview'), className: 'bg-purple-50 text-purple-700 border-purple-200' },
    DONE: { text: t('statusDone'), className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  };

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      title={task.title}
      size="xl"
      headerAction={
        isLead ? (
          <div className="flex items-center gap-1">
            <Button variant="secondary" size="sm" onClick={() => onEdit(task)} disabled={busy}>
              <Pencil className="w-3.5 h-3.5" />
              Редактировать
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(task)}
              disabled={busy}
              className="text-gray-400 hover:text-red-600 hover:bg-red-50"
              aria-label="Удалить задачу"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {/* Tags & status */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border ${statusBadge[task.status].className}`}
          >
            {statusBadge[task.status].text}
          </span>
          {task.tags.map((tag) => (
            <TagBadge key={tag.id} tag={tag} />
          ))}
          {task.isPasswordProtected && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200/80">
              <Lock className="w-3 h-3" />
              Защищена паролем
            </span>
          )}
          {task.requirePr && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
              <GitPullRequest className="w-3 h-3" />
              Требуется PR
            </span>
          )}
        </div>

        {/* Reviewer changes-requested comment banner */}
        {task.reviewComment && !isDone && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
            <MessageSquareWarning className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-amber-900">{t('reviewCommentLabel')}</p>
              <p className="whitespace-pre-wrap break-words leading-relaxed">
                {task.reviewComment}
              </p>
            </div>
          </div>
        )}

        {/* Metadata grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-lg bg-gray-50/80 border border-gray-200/80 text-xs">
          <div className="flex items-center gap-2">
            <UserIcon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <div>
              <p className="text-gray-500">Исполнитель</p>
              <p className="font-medium text-gray-900 mt-0.5">
                {task.assignee ? task.assignee.name : 'Не назначен'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className={`w-3.5 h-3.5 shrink-0 ${overdue ? 'text-red-500' : 'text-gray-400'}`} />
            <div>
              <p className="text-gray-500">Дедлайн</p>
              <p className={`font-medium mt-0.5 ${overdue ? 'text-red-600' : 'text-gray-900'}`}>
                {formatDateShort(task.deadline)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <div>
              <p className="text-gray-500">Создана</p>
              <p className="font-medium text-gray-900 mt-0.5">
                {formatDateTimeFull(task.createdAt)}
              </p>
            </div>
          </div>
        </div>

        {/* Pull Request link if present */}
        {task.prUrl && (
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200">
            <div className="flex items-center gap-2 min-w-0">
              <GitPullRequest className="w-4 h-4 text-emerald-700 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-emerald-900">Pull Request прикреплен</p>
                <a
                  href={task.prUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-emerald-700 hover:underline truncate block"
                >
                  {task.prUrl}
                </a>
              </div>
            </div>
            <a
              href={task.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-emerald-200 text-xs font-medium text-emerald-800 hover:bg-emerald-50 shrink-0"
            >
              Открыть
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}

        {/* Review panel when IN_REVIEW */}
        {isInReview && (
          <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-purple-900">
                <UserCheck className="w-4 h-4 text-purple-700" />
                <span>
                  {task.reviewer
                    ? `${t('reviewerLabel')}: ${task.reviewer.name}`
                    : t('reviewerNotAssigned')}
                </span>
              </div>

              {isLead && (
                <select
                  value={task.reviewerId ?? ''}
                  disabled={busy}
                  onChange={(e) =>
                    onAssignReviewer(task.id, e.target.value ? e.target.value : null)
                  }
                  className="h-8 px-2.5 rounded-md border border-purple-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">{t('assignReviewerPlaceholder')}</option>
                  {eligibleReviewers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {canApproveReview && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  variant="success"
                  size="sm"
                  loading={busy}
                  onClick={() => onApproveReview(task)}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {t('approvePrBtn')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={busy}
                  onClick={() => onRequestChanges(task, '')}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('requestChangesBtn')}
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Short description */}
        <div>
          <h3 className="text-xs font-medium text-gray-500 mb-1">Краткое описание</h3>
          <p className="text-sm text-gray-800 leading-relaxed">{task.shortDescription}</p>
        </div>

        {/* Full technical specification (Markdown) */}
        <div className="border-t border-gray-100 pt-4">
          <h3 className="text-xs font-medium text-gray-500 mb-2.5">Техническое задание</h3>
          {task.fullDescription && task.fullDescription.trim().length > 0 ? (
            <div className="markdown-body bg-white border border-gray-200/80 rounded-lg p-4">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  a: ({ href, children }) => {
                    const safeHref = href ?? '#';
                    const badge = getLinkLabel(safeHref);
                    return (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#2563EB] hover:underline break-all"
                      >
                        {badge && (
                          <span className="px-1.5 py-0.2 rounded bg-blue-50 border border-blue-200/70 text-[11px] font-medium text-[#1D4ED8] no-underline">
                            {badge}
                          </span>
                        )}
                        <span>{children}</span>
                        <ExternalLink className="w-3 h-3 inline shrink-0 opacity-70" />
                      </a>
                    );
                  },
                }}
              >
                {task.fullDescription}
              </ReactMarkdown>
            </div>
          ) : (
            <p className="text-sm text-gray-400 italic">
              Подробное техническое задание не добавлено.
            </p>
          )}
        </div>

        {/* Status actions footer */}
        <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {task.assigneeId === null && !isDone && (
              <Button variant="primary" size="md" loading={busy} onClick={() => onTake(task)}>
                <Hand className="w-4 h-4" />
                {t('takeTaskFull')}
              </Button>
            )}

            {canManageStatus && !isDone && !isInReview && (
              <>
                {task.status !== 'IN_PROGRESS' && (
                  <Button
                    variant="secondary"
                    size="md"
                    loading={busy}
                    onClick={() => onSetInProgress(task)}
                  >
                    <Play className="w-3.5 h-3.5" />
                    {t('inProgressBtn')}
                  </Button>
                )}

                <Button
                  variant={task.requirePr ? 'primary' : 'success'}
                  size="md"
                  loading={busy}
                  onClick={() => onComplete(task)}
                >
                  {task.requirePr ? (
                    <>
                      <GitPullRequest className="w-4 h-4" />
                      {t('submitForReviewBtn')}
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      {t('doneBtn')}
                    </>
                  )}
                </Button>
              </>
            )}

            {userRole === 'MEMBER' && !isDone && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => onAskHelp(task)}
                className="text-amber-700 border-amber-200 hover:bg-amber-50 hover:border-amber-300"
              >
                <MessageSquareWarning className="w-4 h-4" />
                Написать тимлиду
              </Button>
            )}
          </div>

          <Button variant="secondary" size="md" onClick={onClose}>
            Закрыть
          </Button>
        </div>
      </div>
    </Modal>
  );
}
