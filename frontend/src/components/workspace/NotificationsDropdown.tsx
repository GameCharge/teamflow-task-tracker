import { useState, useRef, useEffect } from 'react';
import {
  Bell,
  CheckCheck,
  MessageSquareWarning,
  ClipboardList,
  BellRing,
  Bug,
  GitPullRequest,
} from 'lucide-react';
import type { AppNotification } from '../../types';
import { formatDateTimeFull } from '../../utils/date';
import { useI18n } from '../../context/LanguageContext';

interface NotificationsDropdownProps {
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onSelectNotification: (notification: AppNotification) => void;
  browserPermission: NotificationPermission | 'unsupported';
  onEnableBrowserNotifications: () => void;
}

export function NotificationsDropdown({
  notifications,
  onMarkAllRead,
  onSelectNotification,
  browserPermission,
  onEnableBrowserNotifications,
}: NotificationsDropdownProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors"
        aria-label={t('notifications')}
        title={t('notifications')}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-16 sm:top-10 sm:w-96 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden animate-modal">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <span className="text-xs font-semibold text-gray-900">
              {t('notifications')} {unreadCount > 0 ? `(${unreadCount})` : ''}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {t('markAllRead')}
              </button>
            )}
          </div>

          {browserPermission === 'default' && (
            <div className="px-4 py-2.5 bg-blue-50/70 border-b border-blue-100 flex items-center justify-between gap-2">
              <span className="text-[11px] text-blue-900 leading-snug">
                {t('enablePushBanner')}
              </span>
              <button
                type="button"
                onClick={onEnableBrowserNotifications}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#2563EB] text-white text-[11px] font-medium hover:bg-[#1D4ED8] shrink-0"
              >
                <BellRing className="w-3 h-3" />
                {t('enable')}
              </button>
            </div>
          )}

          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                {t('noNotifications')}
              </div>
            ) : (
              notifications.map((item) => {
                const isPrType =
                  item.type === 'PR_SUBMITTED' ||
                  item.type === 'REVIEW_ASSIGNED' ||
                  item.type === 'PR_APPROVED' ||
                  item.type === 'PR_CHANGES_REQUESTED';

                const iconClass =
                  item.type === 'HELP_REQUEST'
                    ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
                    : item.type === 'BUG_REPORT'
                    ? 'bg-red-50 text-red-700 border border-red-200/70'
                    : isPrType
                    ? 'bg-purple-50 text-purple-700 border border-purple-200/70'
                    : 'bg-blue-50 text-[#2563EB] border border-blue-200/70';

                const heading =
                  item.type === 'HELP_REQUEST'
                    ? `${item.senderName} ${t('notifHelpRequest')}`
                    : item.type === 'BUG_REPORT'
                    ? `${item.senderName} ${t('notifBugReport')}`
                    : item.type === 'PR_SUBMITTED'
                    ? `${item.senderName} ${t('notifPrSubmitted')}`
                    : item.type === 'REVIEW_ASSIGNED'
                    ? t('notifReviewAssigned')
                    : item.type === 'PR_APPROVED'
                    ? t('notifPrApproved')
                    : item.type === 'PR_CHANGES_REQUESTED'
                    ? t('notifPrChanges')
                    : t('notifTaskAssigned');

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectNotification(item);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors flex items-start gap-2.5 ${
                      !item.isRead ? 'bg-blue-50/30' : 'bg-white'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconClass}`}
                    >
                      {item.type === 'HELP_REQUEST' ? (
                        <MessageSquareWarning className="w-3.5 h-3.5" />
                      ) : item.type === 'BUG_REPORT' ? (
                        <Bug className="w-3.5 h-3.5" />
                      ) : isPrType ? (
                        <GitPullRequest className="w-3.5 h-3.5" />
                      ) : (
                        <ClipboardList className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-gray-900 truncate">
                          {heading}
                        </span>
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" />
                        )}
                      </div>
                      {item.taskTitle && (
                        <p className="text-[11px] font-medium text-gray-500 truncate mt-0.5">
                          {item.taskTitle}
                        </p>
                      )}
                      <p className="text-xs text-gray-700 mt-1 leading-snug whitespace-pre-wrap break-words">
                        {item.message}
                      </p>
                      <p className="text-[10px] text-gray-400 mt-1">
                        {formatDateTimeFull(item.createdAt)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
