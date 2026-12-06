import {
  Folder,
  CornerDownRight,
  ChevronRight,
  User as UserIcon,
  GitPullRequest,
  CheckCircle2,
  Layers,
  MessageSquareWarning,
} from 'lucide-react';
import type { GroupComputedStatus, TaskStatus } from '../../types';
import { useI18n } from '../../context/LanguageContext';

interface ContainerCardProps {
  kind: 'group' | 'subgroup';
  name: string;
  color?: string;
  shortDescription?: string;
  assigneeName?: string | null;
  requirePr?: boolean;
  status?: TaskStatus;
  groupStatus?: GroupComputedStatus;
  reviewComment?: string | null;
  hasSubgroupChangesRequested?: boolean;
  subgroupsCount?: number;
  totalTasks: number;
  doneTasks: number;
  onOpen: () => void;
}

export function ContainerCard({
  kind,
  name,
  color = '#2563EB',
  shortDescription,
  assigneeName,
  requirePr,
  status = 'OPEN',
  groupStatus,
  reviewComment,
  hasSubgroupChangesRequested,
  subgroupsCount,
  totalTasks,
  doneTasks,
  onOpen,
}: ContainerCardProps) {
  const { t } = useI18n();
  const progress = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  const allTasksDone = totalTasks > 0 && doneTasks === totalTasks;
  const isCompleted =
    kind === 'group' && groupStatus
      ? groupStatus === 'DONE'
      : requirePr
        ? status === 'DONE'
        : allTasksDone;
  const isInReview = status === 'IN_REVIEW';
  const hasChangesRequested = Boolean(reviewComment && !isCompleted && !isInReview);

  const groupStatusBadge: Record<GroupComputedStatus, { text: string; className: string }> = {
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
  };

  return (
    <article
      onClick={onOpen}
      className={`group border rounded-xl p-4 flex flex-col justify-between gap-3 transition-all duration-150 cursor-pointer ${
        isCompleted
          ? 'border-gray-200 bg-gray-100/80 opacity-80 hover:opacity-95'
          : hasChangesRequested || hasSubgroupChangesRequested
            ? 'border-amber-300 bg-amber-50/20 hover:border-amber-400 hover:shadow-xs'
            : isInReview
              ? 'border-purple-300/80 bg-white hover:border-purple-400 hover:shadow-xs'
              : 'border-gray-200 bg-white hover:border-[#2563EB]/40 hover:shadow-xs'
      }`}
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border"
              style={{
                backgroundColor: `${color}14`,
                borderColor: `${color}35`,
                color,
              }}
            >
              {kind === 'group' ? (
                <Folder className="w-3 h-3" />
              ) : (
                <CornerDownRight className="w-3 h-3" />
              )}
              {kind === 'group' ? t('groupBadge') : t('subgroupBadge')}
            </span>

            {kind === 'group' && groupStatus && (
              <span
                className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[11px] font-medium ${groupStatusBadge[groupStatus].className}`}
              >
                {groupStatusBadge[groupStatus].text}
              </span>
            )}

            {hasChangesRequested ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-semibold">
                <MessageSquareWarning className="w-3 h-3 text-amber-700" />
                {t('changesRequestedBadge')}
              </span>
            ) : hasSubgroupChangesRequested ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-semibold">
                <MessageSquareWarning className="w-3 h-3 text-amber-700" />
                {t('subgroupNeedsChangesBadge')}
              </span>
            ) : isInReview ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-100 text-purple-800 border border-purple-300 text-[11px] font-medium">
                <GitPullRequest className="w-3 h-3" />
                {t('containerPrInReviewBadge')}
              </span>
            ) : requirePr && status === 'DONE' ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
                <CheckCircle2 className="w-3 h-3" />
                {t('containerPrApprovedBadge')}
              </span>
            ) : requirePr ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200/80 text-[11px] font-medium">
                <GitPullRequest className="w-3 h-3" />
                PR
              </span>
            ) : null}
          </div>

          <span className="font-mono text-xs text-gray-500 shrink-0">
            {doneTasks}/{totalTasks}
          </span>
        </div>

        <div>
          <h3 className="text-[15px] font-semibold text-gray-900 leading-snug group-hover:text-[#2563EB] transition-colors">
            {name}
          </h3>
          {shortDescription && (
            <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
              {shortDescription}
            </p>
          )}
          {reviewComment && !isCompleted && (
            <div className="mt-2 flex items-start gap-1.5 p-2 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900">
              <MessageSquareWarning className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold block">{t('reviewCommentLabel')}:</span>
                <span className="line-clamp-2 break-words">{reviewComment}</span>
              </div>
            </div>
          )}
        </div>

        {/* Progress bar */}
        <div className="w-full h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${progress}%`,
              backgroundColor: isCompleted ? '#059669' : color,
            }}
          />
        </div>
      </div>

      <div className="pt-3 border-t border-gray-100 flex items-center justify-between gap-2 text-xs text-gray-500">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1 text-gray-600">
            <UserIcon className="w-3.5 h-3.5 text-gray-400" />
            {assigneeName || t('groupScopeCommon')}
          </span>
          {kind === 'group' && typeof subgroupsCount === 'number' && subgroupsCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-gray-400" />
              {subgroupsCount}
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#2563EB] group-hover:translate-x-0.5 transition-transform shrink-0">
          {t('openContainerBtn')}
          <ChevronRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </article>
  );
}
