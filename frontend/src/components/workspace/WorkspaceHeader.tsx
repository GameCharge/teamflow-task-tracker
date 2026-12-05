import { useState, useRef, useEffect } from 'react';
import {
  Plus,
  LogOut,
  Users,
  Tag as TagIcon,
  FolderKanban,
  Upload,
  Shield,
  User as UserIcon,
  ChevronDown,
  Check,
  ArrowRightLeft,
  Menu,
  X,
  Plug,
} from 'lucide-react';
import type { AppNotification, AuthUser, StoredSession, WorkspaceMember } from '../../types';
import { Button } from '../ui/Button';
import { LanguageSwitcher } from '../ui/LanguageSwitcher';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { NotificationsDropdown } from './NotificationsDropdown';
import { useI18n } from '../../context/LanguageContext';
import { formatLastSeen } from '../../utils/date';

interface WorkspaceHeaderProps {
  teamName: string;
  user: AuthUser;
  sessions: StoredSession[];
  members: WorkspaceMember[];
  leadOnline: boolean;
  leadLastSeenAt: string | null;
  leadInProgressCount: number;
  selectedMemberId: string;
  notifications: AppNotification[];
  browserPermission: NotificationPermission | 'unsupported';
  onSelectMemberFilter: (memberId: string) => void;
  onSwitchTeam: (teamId: string) => void;
  onAddTeam: () => void;
  onCreateTask: () => void;
  onManageMembers: () => void;
  onManageTags: () => void;
  onManageGroups: () => void;
  onBulkImport: () => void;
  onOpenMcp: () => void;
  onLogout: () => void;
  onMarkAllNotificationsRead: () => void;
  onSelectNotification: (notification: AppNotification) => void;
  onEnableBrowserNotifications: () => void;
  socketConnected: boolean;
}

export function WorkspaceHeader({
  teamName,
  user,
  sessions,
  members,
  leadOnline,
  leadLastSeenAt,
  leadInProgressCount,
  selectedMemberId,
  notifications,
  browserPermission,
  onSelectMemberFilter,
  onSwitchTeam,
  onAddTeam,
  onCreateTask,
  onManageMembers,
  onManageTags,
  onManageGroups,
  onBulkImport,
  onOpenMcp,
  onLogout,
  onMarkAllNotificationsRead,
  onSelectNotification,
  onEnableBrowserNotifications,
  socketConnected,
}: WorkspaceHeaderProps) {
  const { t, lang } = useI18n();
  const isLead = user.role === 'LEAD';
  const [teamMenuOpen, setTeamMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const teamMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!teamMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (teamMenuRef.current && !teamMenuRef.current.contains(e.target as Node)) {
        setTeamMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [teamMenuOpen]);

  return (
    <header className="bg-white border-b border-gray-200/90 sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
      <div className="max-w-6xl mx-auto px-3 sm:px-6">
        {/* Top bar */}
        <div className="h-14 flex items-center justify-between gap-2 min-w-0">
          {/* Logo + Team Switcher */}
          <div ref={teamMenuRef} className="relative flex items-center gap-2 min-w-0 flex-1">
            <img
              src="/logo.png"
              alt="OneWay Tasks"
              className="w-7 h-7 rounded-lg shadow-xs object-cover shrink-0"
            />

            <button
              type="button"
              onClick={() => setTeamMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 min-w-0 px-1.5 py-1 rounded-lg hover:bg-gray-100 transition-colors text-left max-w-full"
              title={t('yourTeams')}
            >
              <span className="text-sm sm:text-base font-semibold text-gray-900 truncate">
                {teamName}
              </span>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  socketConnected ? 'bg-emerald-500' : 'bg-gray-300'
                }`}
                title={socketConnected ? t('realtimeActive') : t('realtimeConnecting')}
              />
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            </button>

            {teamMenuOpen && (
              <div className="absolute left-0 top-11 w-64 max-w-[calc(100vw-1.5rem)] bg-white border border-gray-200 rounded-xl shadow-xl z-50 py-1.5 animate-modal">
                <div className="px-3 py-1.5 text-[11px] font-medium text-gray-400">
                  {t('yourTeams')} ({sessions.length})
                </div>
                <div className="max-h-56 overflow-y-auto">
                  {sessions.map((s) => {
                    const isActive = s.user.teamId === user.teamId;
                    return (
                      <button
                        key={s.user.teamId}
                        type="button"
                        onClick={() => {
                          setTeamMenuOpen(false);
                          if (!isActive) onSwitchTeam(s.user.teamId);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                          isActive
                            ? 'bg-[#EFF6FF] text-[#1D4ED8] font-medium'
                            : 'text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{s.user.teamName}</p>
                          <p className="text-[11px] text-gray-500 truncate">
                            {s.user.role === 'LEAD' ? t('teamLead') : s.user.memberName}
                          </p>
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 shrink-0 text-[#2563EB]" />}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1 pt-1 border-t border-gray-100 px-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTeamMenuOpen(false);
                      onAddTeam();
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-[#2563EB] hover:bg-blue-50 transition-colors"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    {t('switchToAnotherTeam')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop-only controls */}
            <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-100 text-xs font-medium text-gray-700">
              {isLead ? (
                <Shield className="w-3.5 h-3.5 text-[#2563EB]" />
              ) : (
                <UserIcon className="w-3.5 h-3.5 text-gray-500" />
              )}
              <span>{isLead ? t('teamLead') : user.memberName}</span>
            </div>

            <div className="hidden md:flex items-center gap-1.5">
              <ThemeSwitcher />
              <LanguageSwitcher />
            </div>

            <NotificationsDropdown
              notifications={notifications}
              onMarkAllRead={onMarkAllNotificationsRead}
              onSelectNotification={onSelectNotification}
              browserPermission={browserPermission}
              onEnableBrowserNotifications={onEnableBrowserNotifications}
            />

            <div className="hidden md:flex items-center">
              <Button variant="secondary" size="sm" onClick={onOpenMcp} title={t('mcpModalTitle')}>
                <Plug className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{t('mcpBtn')}</span>
              </Button>
            </div>

            {isLead && (
              <div className="hidden md:flex items-center gap-1.5">
                <Button variant="secondary" size="sm" onClick={onBulkImport} title={t('importBtn')}>
                  <Upload className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">{t('importBtn')}</span>
                </Button>
                <Button variant="secondary" size="sm" onClick={onManageGroups} title={t('groupsBtn')}>
                  <FolderKanban className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">{t('groupsBtn')}</span>
                </Button>
                <Button variant="secondary" size="sm" onClick={onManageTags} title={t('tagsBtn')}>
                  <TagIcon className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">{t('tagsBtn')}</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onManageMembers}
                  title={t('membersBtn')}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">{t('membersBtn')}</span>
                </Button>
              </div>
            )}

            <Button variant="primary" size="sm" onClick={onCreateTask}>
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('newTask')}</span>
              <span className="sm:hidden">{t('newTaskShort')}</span>
            </Button>

            <div className="hidden md:block">
              <Button
                variant="ghost"
                size="sm"
                onClick={onLogout}
                title={t('logout')}
                aria-label={t('logout')}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">{t('logout')}</span>
              </Button>
            </div>

            {/* Mobile hamburger button (< md) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
              aria-label="Меню"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile collapsible menu panel */}
        {mobileMenuOpen && (
          <div className="md:hidden py-3 border-t border-gray-100 space-y-3 animate-modal">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-100 text-xs font-medium text-gray-700">
                {isLead ? (
                  <Shield className="w-3.5 h-3.5 text-[#2563EB]" />
                ) : (
                  <UserIcon className="w-3.5 h-3.5 text-gray-500" />
                )}
                <span>{isLead ? t('teamLead') : user.memberName}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ThemeSwitcher />
                <LanguageSwitcher />
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenMcp();
              }}
            >
              <Plug className="w-3.5 h-3.5" />
              {t('mcpModalTitle')}
            </Button>

            {isLead && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onManageGroups();
                  }}
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  {t('groupsBtn')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onBulkImport();
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  {t('importBtn')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onManageTags();
                  }}
                >
                  <TagIcon className="w-3.5 h-3.5" />
                  {t('tagsBtn')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onManageMembers();
                  }}
                >
                  <Users className="w-3.5 h-3.5" />
                  {t('membersBtn')}
                </Button>
              </div>
            )}

            <div className="pt-1 border-t border-gray-100 flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="text-red-600 hover:bg-red-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t('logout')}
              </Button>
            </div>
          </div>
        )}

        {/* Members bar & Lead filter */}
        <div className="py-2 border-t border-gray-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={onManageMembers}
            className="text-xs text-gray-500 hover:text-[#2563EB] mr-1 shrink-0 transition-colors cursor-pointer"
            title={t('manageMembersTitle')}
          >
            {t('teamLabel')}
          </button>
          {isLead ? (
            <>
              <button
                type="button"
                onClick={() => onSelectMemberFilter('')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors border shrink-0 ${
                  selectedMemberId === ''
                    ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {t('allMembers')}
              </button>
              <button
                type="button"
                onClick={() =>
                  onSelectMemberFilter(selectedMemberId === '__LEAD__' ? '' : '__LEAD__')
                }
                title={formatLastSeen(leadLastSeenAt, leadOnline, lang)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors border shrink-0 ${
                  selectedMemberId === '__LEAD__'
                    ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    leadOnline ? 'bg-emerald-500' : 'bg-gray-300'
                  }`}
                />
                <span>{t('teamLead')}</span>
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.2 rounded ${
                    selectedMemberId === '__LEAD__'
                      ? 'bg-[#2563EB]/15 text-[#1D4ED8]'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {leadInProgressCount}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onManageMembers}
              title={formatLastSeen(leadLastSeenAt, leadOnline, lang)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border shrink-0 bg-gray-50 text-gray-700 border-gray-200/80 hover:bg-gray-100 transition-colors"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  leadOnline ? 'bg-emerald-500' : 'bg-gray-300'
                }`}
              />
              <span>{t('teamLead')}</span>
            </button>
          )}
          {members.map((member) => {
            const isCurrentUser = !isLead && user.memberId === member.id;
            const isSelected = isLead && selectedMemberId === member.id;
            const presenceTitle = formatLastSeen(member.lastSeenAt, member.isOnline, lang);
            const content = (
              <>
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    member.isOnline ? 'bg-emerald-500' : 'bg-gray-300'
                  }`}
                />
                <span>{member.name}</span>
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.2 rounded ${
                    isSelected || isCurrentUser
                      ? 'bg-[#2563EB]/15 text-[#1D4ED8]'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                  title={t('inWorkCount')}
                >
                  {member.inProgressCount}
                </span>
              </>
            );

            if (isLead) {
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => onSelectMemberFilter(isSelected ? '' : member.id)}
                  title={presenceTitle}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors border shrink-0 ${
                    isSelected
                      ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {content}
                </button>
              );
            }

            return (
              <button
                key={member.id}
                type="button"
                onClick={onManageMembers}
                title={presenceTitle}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border shrink-0 transition-colors ${
                  isCurrentUser
                    ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                    : 'bg-gray-50 text-gray-700 border-gray-200/80 hover:bg-gray-100'
                }`}
              >
                {content}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
