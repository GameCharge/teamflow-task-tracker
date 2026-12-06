import { useState } from 'react';
import {
  GitPullRequest,
  ExternalLink,
  CheckCircle2,
  RotateCcw,
  UserCheck,
  User as UserIcon,
  Folder,
  CornerDownRight,
  MessageSquareWarning,
} from 'lucide-react';
import type { ReviewContainerItem, Task, UserRole, WorkspaceMember } from '../../types';
import { Button } from '../ui/Button';
import { TagBadge } from '../ui/TagBadge';
import { useI18n } from '../../context/LanguageContext';

interface ReviewSectionProps {
  tasks: Task[];
  containers: ReviewContainerItem[];
  returnedTasks: Task[];
  returnedContainers: ReviewContainerItem[];
  userRole: UserRole;
  currentMemberId: string | null;
  members: WorkspaceMember[];
  busyTaskId: string | null;
  busyContainerId: string | null;
  onOpenTask: (task: Task) => void;
  onOpenContainer: (item: ReviewContainerItem) => void;
  onAssignReviewer: (taskId: string, reviewerId: string | null) => void;
  onApproveReview: (task: Task) => void;
  onRequestChanges: (task: Task, comment: string) => void;
  onAssignContainerReviewer: (
    kind: 'group' | 'subgroup',
    id: string,
    reviewerId: string | null
  ) => void;
  onApproveContainerReview: (kind: 'group' | 'subgroup', id: string) => void;
  onRequestContainerChanges: (kind: 'group' | 'subgroup', id: string, comment: string) => void;
}

export function ReviewSection({
  tasks,
  containers,
  returnedTasks,
  returnedContainers,
  userRole,
  currentMemberId,
  members,
  busyTaskId,
  busyContainerId,
  onOpenTask,
  onOpenContainer,
  onAssignReviewer,
  onApproveReview,
  onRequestChanges,
  onAssignContainerReviewer,
  onApproveContainerReview,
  onRequestContainerChanges,
}: ReviewSectionProps) {
  const { t } = useI18n();
  const isLead = userRole === 'LEAD';
  const [changesTaskId, setChangesTaskId] = useState<string | null>(null);
  const [changesComment, setChangesComment] = useState('');
  const [changesContainerKey, setChangesContainerKey] = useState<string | null>(null);
  const [containerComment, setContainerComment] = useState('');

  const totalCount = tasks.length + containers.length;

  return (
    <section aria-labelledby="review-heading" className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <h2 id="review-heading" className="text-sm sm:text-base font-semibold text-gray-900">
            {t('reviewTabTitle')}
          </h2>
          <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200/70">
            {totalCount}
          </span>
        </div>
        <p className="text-xs text-gray-500 mt-0.5">
          {isLead ? t('reviewTabHintLead') : t('reviewTabHintMember')}
        </p>
      </div>

      {totalCount === 0 ? (
        <div className="bg-white border border-gray-200 border-dashed rounded-xl p-10 text-center">
          <GitPullRequest className="w-5 h-5 text-gray-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-700">{t('noReviewsYet')}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            {isLead ? t('noReviewsDescLead') : t('noReviewsDescMember')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {containers.map((item) => {
            const itemKey = `${item.kind}:${item.id}`;
            const isBusy = busyContainerId === item.id;
            const eligibleReviewers = members.filter((m) => m.id !== item.assigneeId);
            const canApprove =
              isLead ||
              (userRole === 'MEMBER' &&
                item.reviewerId === currentMemberId &&
                item.assigneeId !== currentMemberId);

            return (
              <article
                key={itemKey}
                onClick={() => onOpenContainer(item)}
                className="bg-white border border-purple-200/80 rounded-xl p-4 flex flex-col justify-between gap-3.5 hover:border-purple-300 hover:shadow-xs transition-all cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border"
                        style={{
                          backgroundColor: `${item.groupColor}14`,
                          borderColor: `${item.groupColor}35`,
                          color: item.groupColor,
                        }}
                      >
                        {item.kind === 'group' ? (
                          <Folder className="w-3 h-3" />
                        ) : (
                          <CornerDownRight className="w-3 h-3" />
                        )}
                        {item.kind === 'group' ? t('groupBadge') : t('subgroupBadge')}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-purple-50 text-purple-700 border border-purple-200">
                        <GitPullRequest className="w-3 h-3" />
                        {t('statusInReview')}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-gray-500">
                      {item.doneTasks}/{item.totalTasks}
                    </span>
                  </div>

                  <div>
                    {item.kind === 'subgroup' && (
                      <p className="text-[11px] text-gray-400 truncate mb-0.5">{item.groupName}</p>
                    )}
                    <h3 className="text-[15px] font-semibold text-gray-900 leading-snug hover:text-[#2563EB] transition-colors">
                      {item.name}
                    </h3>
                    {item.shortDescription && (
                      <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
                        {item.shortDescription}
                      </p>
                    )}
                  </div>

                  {item.prUrl && (
                    <a
                      href={item.prUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50 text-[#1D4ED8] border border-blue-200/80 text-xs font-mono hover:bg-blue-100/80 transition-colors max-w-full"
                    >
                      <GitPullRequest className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.prUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                    </a>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600 pt-1">
                    {item.assignee && (
                      <span className="inline-flex items-center gap-1">
                        <UserIcon className="w-3.5 h-3.5 text-gray-400" />
                        <span>
                          {t('assignee')}: <strong>{item.assignee.name}</strong>
                        </span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-purple-500" />
                      <span>
                        {item.reviewer ? (
                          <>
                            {t('reviewerLabel')}: <strong>{item.reviewer.name}</strong>
                          </>
                        ) : (
                          <span className="text-gray-400">{t('reviewerNotAssigned')}</span>
                        )}
                      </span>
                    </span>
                  </div>
                </div>

                <div
                  className="pt-3 border-t border-gray-100 space-y-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isLead && (
                    <div className="flex items-center gap-2">
                      <select
                        value={item.reviewerId ?? ''}
                        disabled={isBusy}
                        onChange={(e) =>
                          onAssignContainerReviewer(
                            item.kind,
                            item.id,
                            e.target.value ? e.target.value : null
                          )
                        }
                        className="flex-1 h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                      >
                        <option value="">{t('assignReviewerPlaceholder')}</option>
                        {eligibleReviewers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {canApprove && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          variant="success"
                          size="sm"
                          loading={isBusy}
                          onClick={() => onApproveContainerReview(item.kind, item.id)}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t('approvePrBtn')}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => {
                            setChangesContainerKey(changesContainerKey === itemKey ? null : itemKey);
                            setContainerComment('');
                          }}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {t('requestChangesBtn')}
                        </Button>
                      </div>

                      {changesContainerKey === itemKey && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={containerComment}
                            onChange={(e) => setContainerComment(e.target.value)}
                            placeholder={t('changesCommentPlaceholder')}
                            className="flex-1 h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                          />
                          <Button
                            variant="danger"
                            size="sm"
                            loading={isBusy}
                            onClick={() => {
                              onRequestContainerChanges(item.kind, item.id, containerComment);
                              setChangesContainerKey(null);
                              setContainerComment('');
                            }}
                          >
                            OK
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {tasks.map((task) => {
            const isBusy = busyTaskId === task.id;
            const eligibleReviewers = members.filter((m) => m.id !== task.assigneeId);
            const canApprove =
              isLead || (userRole === 'MEMBER' && task.reviewerId === currentMemberId && task.assigneeId !== currentMemberId);

            return (
              <article
                key={task.id}
                onClick={() => onOpenTask(task)}
                className="bg-white border border-purple-200/80 rounded-xl p-4 flex flex-col justify-between gap-3.5 hover:border-purple-300 hover:shadow-xs transition-all cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-purple-50 text-purple-700 border border-purple-200">
                      <GitPullRequest className="w-3 h-3" />
                      {t('statusInReview')}
                    </span>
                    {task.tags.slice(0, 3).map((tag) => (
                      <TagBadge key={tag.id} tag={tag} />
                    ))}
                  </div>

                  <div>
                    <h3 className="text-[15px] font-semibold text-gray-900 leading-snug hover:text-[#2563EB] transition-colors">
                      {task.title}
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
                      {task.shortDescription}
                    </p>
                  </div>

                  {task.prUrl && (
                    <a
                      href={task.prUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50 text-[#1D4ED8] border border-blue-200/80 text-xs font-mono hover:bg-blue-100/80 transition-colors max-w-full"
                    >
                      <GitPullRequest className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{task.prUrl}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                    </a>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600 pt-1">
                    {task.assignee && (
                      <span className="inline-flex items-center gap-1">
                        <UserIcon className="w-3.5 h-3.5 text-gray-400" />
                        <span>
                          {t('assignee')}: <strong>{task.assignee.name}</strong>
                        </span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-purple-500" />
                      <span>
                        {task.reviewer ? (
                          <>
                            {t('reviewerLabel')}: <strong>{task.reviewer.name}</strong>
                          </>
                        ) : (
                          <span className="text-gray-400">{t('reviewerNotAssigned')}</span>
                        )}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Controls (stop propagation so clicks don't open detail modal) */}
                <div
                  className="pt-3 border-t border-gray-100 space-y-2.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isLead && (
                    <div className="flex items-center gap-2">
                      <select
                        value={task.reviewerId ?? ''}
                        disabled={isBusy}
                        onChange={(e) =>
                          onAssignReviewer(task.id, e.target.value ? e.target.value : null)
                        }
                        className="flex-1 h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                      >
                        <option value="">{t('assignReviewerPlaceholder')}</option>
                        {eligibleReviewers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {canApprove && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          variant="success"
                          size="sm"
                          loading={isBusy}
                          onClick={() => onApproveReview(task)}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t('approvePrBtn')}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => {
                            setChangesTaskId(changesTaskId === task.id ? null : task.id);
                            setChangesComment('');
                          }}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {t('requestChangesBtn')}
                        </Button>
                      </div>

                      {changesTaskId === task.id && (
                        <div className="flex items-center gap-1.5">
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
                            loading={isBusy}
                            onClick={() => {
                              onRequestChanges(task, changesComment);
                              setChangesTaskId(null);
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
              </article>
            );
          })}
        </div>
      )}

      {/* Returned for changes section */}
      {(returnedContainers.length > 0 || returnedTasks.length > 0) && (
        <div className="pt-6 border-t border-gray-200/80 space-y-3">
          <div className="flex items-center gap-2">
            <MessageSquareWarning className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm sm:text-base font-semibold text-gray-900">
              {t('reviewReturnedHeading')}
            </h3>
            <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
              {returnedContainers.length + returnedTasks.length}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {returnedContainers.map((item) => (
              <article
                key={`returned:${item.kind}:${item.id}`}
                onClick={() => onOpenContainer(item)}
                className="bg-white border border-amber-300/90 rounded-xl p-4 space-y-2.5 hover:border-amber-400 hover:shadow-xs transition-all cursor-pointer"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border"
                      style={{
                        backgroundColor: `${item.groupColor}14`,
                        borderColor: `${item.groupColor}35`,
                        color: item.groupColor,
                      }}
                    >
                      {item.kind === 'group' ? (
                        <Folder className="w-3 h-3" />
                      ) : (
                        <CornerDownRight className="w-3 h-3" />
                      )}
                      {item.kind === 'group' ? t('groupBadge') : t('subgroupBadge')}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                      <MessageSquareWarning className="w-3 h-3 text-amber-700" />
                      {t('changesRequestedBadge')}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-gray-500">
                    {item.doneTasks}/{item.totalTasks}
                  </span>
                </div>

                <div>
                  {item.kind === 'subgroup' && (
                    <p className="text-[11px] text-gray-400 truncate mb-0.5">{item.groupName}</p>
                  )}
                  <h4 className="text-[15px] font-semibold text-gray-900 leading-snug">
                    {item.name}
                  </h4>
                </div>

                {item.reviewComment && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200/80 text-xs text-amber-950 whitespace-pre-wrap break-words">
                    {item.reviewComment}
                  </div>
                )}

                {item.prUrl && (
                  <a
                    href={item.prUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-[#1D4ED8] border border-blue-200/80 text-xs font-mono hover:bg-blue-100/80 transition-colors max-w-full"
                  >
                    <GitPullRequest className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.prUrl}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                  </a>
                )}
              </article>
            ))}

            {returnedTasks.map((task) => (
              <article
                key={`returned:task:${task.id}`}
                onClick={() => onOpenTask(task)}
                className="bg-white border border-amber-300/90 rounded-xl p-4 space-y-2.5 hover:border-amber-400 hover:shadow-xs transition-all cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                    <MessageSquareWarning className="w-3 h-3 text-amber-700" />
                    {t('changesRequestedBadge')}
                  </span>
                  {task.tags.slice(0, 3).map((tag) => (
                    <TagBadge key={tag.id} tag={tag} />
                  ))}
                </div>

                <h4 className="text-[15px] font-semibold text-gray-900 leading-snug">
                  {task.title}
                </h4>

                {task.reviewComment && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200/80 text-xs text-amber-950 whitespace-pre-wrap break-words">
                    {task.reviewComment}
                  </div>
                )}

                {task.prUrl && (
                  <a
                    href={task.prUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-[#1D4ED8] border border-blue-200/80 text-xs font-mono hover:bg-blue-100/80 transition-colors max-w-full"
                  >
                    <GitPullRequest className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{task.prUrl}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                  </a>
                )}
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
