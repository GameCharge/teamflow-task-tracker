import { Users, CheckSquare } from 'lucide-react';
import type { TeamSummary } from '../../types';
import { Button } from '../ui/Button';
import { pluralizeTasks } from '../../utils/date';
import { useI18n } from '../../context/LanguageContext';

interface TeamCardProps {
  team: TeamSummary;
  onSelect: (team: TeamSummary) => void;
}

export function TeamCard({ team, onSelect }: TeamCardProps) {
  const { lang, t } = useI18n();

  const tasksText =
    lang === 'en'
      ? `${team.activeTasksCount} ${team.activeTasksCount === 1 ? 'task' : 'tasks'}`
      : pluralizeTasks(team.activeTasksCount);

  return (
    <div
      onClick={() => onSelect(team)}
      className="group bg-white border border-gray-200 rounded-xl p-4 sm:p-5 flex items-center justify-between gap-4 hover:border-gray-300 hover:shadow-xs transition-all duration-150 cursor-pointer"
    >
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold text-gray-900 truncate group-hover:text-[#2563EB] transition-colors">
          {team.name}
        </h3>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-gray-500">
          <span className="inline-flex items-center gap-1.5">
            <CheckSquare className="w-3.5 h-3.5 text-gray-400" />
            <span>
              {t('activeTasksLabel')}: {tasksText}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-gray-400" />
            <span>
              {t('membersLabel')}: {team.members.length}
            </span>
          </span>
        </div>
      </div>

      <Button
        variant="secondary"
        size="sm"
        onClick={(e) => {
          e.stopPropagation();
          onSelect(team);
        }}
        className="shrink-0 group-hover:border-[#2563EB]/40 group-hover:text-[#2563EB]"
      >
        {t('enter')}
      </Button>
    </div>
  );
}
