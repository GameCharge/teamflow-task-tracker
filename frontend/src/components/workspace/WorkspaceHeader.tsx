import { Plus, LogOut, Users, Layers, Shield, User as UserIcon } from 'lucide-react';
import type { AuthUser, WorkspaceMember } from '../../types';
import { Button } from '../ui/Button';

interface WorkspaceHeaderProps {
  teamName: string;
  user: AuthUser;
  members: WorkspaceMember[];
  selectedMemberId: string;
  onSelectMemberFilter: (memberId: string) => void;
  onCreateTask: () => void;
  onManageMembers: () => void;
  onLogout: () => void;
  socketConnected: boolean;
}

export function WorkspaceHeader({
  teamName,
  user,
  members,
  selectedMemberId,
  onSelectMemberFilter,
  onCreateTask,
  onManageMembers,
  onLogout,
  socketConnected,
}: WorkspaceHeaderProps) {
  const isLead = user.role === 'LEAD';

  return (
    <header className="bg-white border-b border-gray-200/90 sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Top bar */}
        <div className="h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#2563EB] flex items-center justify-center text-white shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex items-center gap-2.5">
              <h1 className="text-sm sm:text-base font-semibold text-gray-900 truncate">
                {teamName}
              </h1>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  socketConnected ? 'bg-emerald-500' : 'bg-gray-300'
                }`}
                title={
                  socketConnected
                    ? 'Синхронизация в реальном времени активна'
                    : 'Подключение к серверу...'
                }
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-100 text-xs font-medium text-gray-700">
              {isLead ? (
                <Shield className="w-3.5 h-3.5 text-[#2563EB]" />
              ) : (
                <UserIcon className="w-3.5 h-3.5 text-gray-500" />
              )}
              <span>{isLead ? 'Тимлид' : user.memberName}</span>
            </div>

            {isLead && (
              <>
                <Button variant="secondary" size="sm" onClick={onManageMembers}>
                  <Users className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Участники</span>
                </Button>
                <Button variant="primary" size="sm" onClick={onCreateTask}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Новая задача</span>
                </Button>
              </>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={onLogout}
              title="Выйти и сменить команду"
              aria-label="Выйти"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Выйти</span>
            </Button>
          </div>
        </div>

        {/* Members bar & Lead filter */}
        <div className="py-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-gray-500 mr-1">Команда:</span>
            {isLead && (
              <button
                type="button"
                onClick={() => onSelectMemberFilter('')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors border ${
                  selectedMemberId === ''
                    ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                Все участники
              </button>
            )}
            {members.map((member) => {
              const isCurrentUser = !isLead && user.memberId === member.id;
              const isSelected = isLead && selectedMemberId === member.id;
              const content = (
                <>
                  <span>{member.name}</span>
                  <span
                    className={`font-mono text-[11px] px-1.5 py-0.2 rounded ${
                      isSelected || isCurrentUser
                        ? 'bg-[#2563EB]/15 text-[#1D4ED8]'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                    title="Задач в работе"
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
                    onClick={() =>
                      onSelectMemberFilter(isSelected ? '' : member.id)
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors border ${
                      isSelected
                        ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                    }`}
                    title="Фильтровать задачи по участнику"
                  >
                    {content}
                  </button>
                );
              }

              return (
                <span
                  key={member.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${
                    isCurrentUser
                      ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                      : 'bg-gray-50 text-gray-700 border-gray-200/80'
                  }`}
                >
                  {content}
                </span>
              );
            })}
          </div>

          <div className="sm:hidden text-xs text-gray-500">
            Вы: <span className="font-medium text-gray-800">{isLead ? 'Тимлид' : user.memberName}</span>
          </div>
        </div>
      </div>
    </header>
  );
}
