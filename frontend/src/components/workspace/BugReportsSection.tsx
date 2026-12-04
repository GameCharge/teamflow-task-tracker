import { useState, useMemo } from 'react';
import {
  Bug,
  Plus,
  Check,
  Play,
  Trash2,
  User as UserIcon,
  Clock,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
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
  const [hideResolved, setHideResolved] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const resolvedCount = useMemo(
    () => bugs.filter((b) => b.status === 'RESOLVED').length,
    [bugs]
  );

  // Always sort active bugs first and RESOLVED bugs at the bottom
  const visibleBugs = useMemo(() => {
    const filtered = hideResolved ? bugs.filter((b) => b.status !== 'RESOLVED') : bugs;
    return [...filtered].sort((a, b) => {
      const aDone = a.status === 'RESOLVED' ? 1 : 0;
      const bDone = b.status === 'RESOLVED' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [bugs, hideResolved]);

  const statusMeta: Record<BugReportStatus, { label: string; className: string }> = {
    OPEN: { label: t('bugStatusOpen'), className: 'bg-red-50 text-red-700 border-red-200' },
    IN_PROGRESS: {
      label: t('bugStatusInProgress'),
      className: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    RESOLVED: {
      label: t('bugStatusResolved'),
      className: 'bg-gray-200/80 text-gray-600 border-gray-300/80',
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
              {bugs.length - resolvedCount}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">{t('bugReportsHint')}</p>
        </div>

        <div className="flex items-center gap-2">
          {resolvedCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setHideResolved((v) => !v)}
            >
              {hideResolved ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              <span>
                {hideResolved ? t('showResolved') : t('hideResolved')} ({resolvedCount})
              </span>
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={onCreateBug}>
            <Plus className="w-3.5 h-3.5" />
            {t('reportBugBtn')}
          </Button>
        </div>
      </div>

      {visibleBugs.length === 0 ? (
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
          {visibleBugs.map((bug) => {
            const isBusy = busyBugId === bug.id;
            const isResolved = bug.status === 'RESOLVED';

            return (
              <article
                key={bug.id}
                className={`border rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isResolved
                    ? 'border-gray-200 bg-gray-100/80 opacity-75 grayscale-[30%]'
                    : 'border-gray-200 bg-white'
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
                    <p
                      className={`text-xs mt-1.5 leading-relaxed whitespace-pre-wrap ${
                        isResolved ? 'text-gray-500' : 'text-gray-700'
                      }`}
                    >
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

                  {bug.attachments && bug.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {bug.attachments.map((url) => (
                        <button
                          key={url}
                          type="button"
                          onClick={() => setLightboxUrl(url)}
                          className="w-16 h-16 rounded-lg overflow-hidden border border-gray-200 bg-gray-100 hover:ring-2 hover:ring-[#2563EB] transition-all"
                        >
                          <img
                            src={url}
                            alt="screenshot"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-gray-200/60 flex flex-wrap items-center justify-between gap-2">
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

      {/* Lightbox for full-size screenshot preview */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[100] bg-gray-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center"
            aria-label={t('close')}
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full screenshot"
            className="max-w-full max-h-[90vh] rounded-xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </section>
  );
}
