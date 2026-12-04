import { Bug, Plus, Check, Play, Trash2, User as UserIcon, Clock } from 'lucide-react';
import type { BugReport, BugReportStatus, UserRole } from '../../types';
import { Button } from '../ui/Button';
import { TagBadge } from '../ui/TagBadge';
import { formatDateTimeFull } from '../../utils/date';
import { useI18n } from '../../context/LanguageContext';

interface BugReportsSectionProps {
  bugs: BugReport[];
  userRole: UserRole;
  busyBugId: string | null;
  onCreateBug: () => void;
  onUpdateStatus: (bugId: string, status: BugReportStatus) => void;
  onDeleteBug: (bug: BugReport) => void;
}

export function BugReportsSection({
  bugs,
  userRole,
  busyBugId,
  onCreateBug,
  onUpdateStatus,
  onDeleteBug,
}: BugReportsSectionProps) {
  const { t } = useI18n();
  const isLead = userRole === 'LEAD';

  const statusMeta: Record<BugReportStatus, { label: string; className: string }> = {
    OPEN: { label: t('bugStatusOpen'), className: 'bg-red-50 text-red-700 border-red-200' },
    IN_PROGRESS: {
      label: t('bugStatusInProgress'),
      className: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    RESOLVED: {
      label: t('bugStatusResolved'),
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
  };

  return (
    <section aria-labelledby="bugs-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 id="bugs-heading" className="text-sm sm:text-base font-semibold text-gray-900">
              {t('bugReportsTitle')}
            </h2>
            <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200/70">
              {bugs.length}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">{t('bugReportsHint')}</p>
        </div>

        <Button variant="primary" size="sm" onClick={onCreateBug}>
          <Plus className="w-3.5 h-3.5" />
          {t('reportBugBtn')}
        </Button>
      </div>

      {bugs.length === 0 ? (
        <div className="bg-white border border-gray-200 border-dashed rounded-xl p-10 text-center">
          <Bug className="w-5 h-5 text-gray-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-700">{t('noBugsYet')}</p>
          <p className="text-xs text-gray-500 mt-0.5 mb-4">{t('noBugsDesc')}</p>
          <Button variant="primary" size="sm" onClick={onCreateBug}>
            <Plus className="w-3.5 h-3.5" />
            {t('reportBugBtn')}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {bugs.map((bug) => {
            const isBusy = busyBugId === bug.id;
            const isResolved = bug.status === 'RESOLVED';

            return (
              <article
                key={bug.id}
                className={`bg-white border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                  isResolved ? 'border-gray-200/80 bg-gray-50/40' : 'border-gray-200'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${statusMeta[bug.status].className}`}
                      >
                        {statusMeta[bug.status].label}
                      </span>
                      {bug.tag ? (
                        <TagBadge tag={bug.tag} />
                      ) : (
                        <TagBadge tag={{ name: 'Баг', color: '#DC2626' }} />
                      )}
                    </div>

                    {isLead && (
                      <button
                        type="button"
                        onClick={() => onDeleteBug(bug)}
                        disabled={isBusy}
                        className="p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        aria-label={t('delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div>
                    <h3
                      className={`text-[15px] font-semibold leading-snug ${
                        isResolved ? 'text-gray-500 line-through' : 'text-gray-900'
                      }`}
                    >
                      {bug.title}
                    </h3>
                    <p className="text-xs text-gray-700 mt-1.5 leading-relaxed whitespace-pre-wrap">
                      {bug.description}
                    </p>
                  </div>

                  {bug.stepsToReproduce && (
                    <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200/70">
                      <p className="text-[11px] font-medium text-gray-500 mb-1">
                        {t('bugStepsHeading')}
                      </p>
                      <p className="text-xs text-gray-700 whitespace-pre-wrap font-mono leading-relaxed">
                        {bug.stepsToReproduce}
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-500">
                    <span className="inline-flex items-center gap-1">
                      <UserIcon className="w-3 h-3 text-gray-400" />
                      {bug.reporterName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-gray-400" />
                      {formatDateTimeFull(bug.createdAt)}
                    </span>
                  </div>

                  {!isResolved && (
                    <div className="flex items-center gap-1.5">
                      {bug.status !== 'IN_PROGRESS' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={isBusy}
                          onClick={() => onUpdateStatus(bug.id, 'IN_PROGRESS')}
                        >
                          <Play className="w-3 h-3" />
                          {t('bugStatusInProgress')}
                        </Button>
                      )}
                      <Button
                        variant="success"
                        size="sm"
                        loading={isBusy}
                        onClick={() => onUpdateStatus(bug.id, 'RESOLVED')}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {t('bugStatusResolved')}
                      </Button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
