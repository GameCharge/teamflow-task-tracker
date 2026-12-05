import { useState, useMemo } from 'react';
import { Folder, ChevronDown, ChevronRight, CornerDownRight, Plus } from 'lucide-react';
import type { Task, TaskGroup, UserRole } from '../../types';
import { TaskCard } from './TaskCard';
import { useI18n } from '../../context/LanguageContext';

interface GroupedTaskGridProps {
  tasks: Task[];
  groups: TaskGroup[];
  variant: 'common' | 'assigned';
  userRole: UserRole;
  currentMemberId: string | null;
  busyTaskId: string | null;
  onOpen: (task: Task) => void;
  onTake: (task: Task) => void;
  onSetInProgress: (task: Task) => void;
  onComplete: (task: Task) => void;
  onAskHelp: (task: Task) => void;
  onQuickCreateInGroup?: (groupId: string, subgroupId?: string | null) => void;
}

export function GroupedTaskGrid({
  tasks,
  groups,
  variant,
  userRole,
  currentMemberId,
  busyTaskId,
  onOpen,
  onTake,
  onSetInProgress,
  onComplete,
  onAskHelp,
  onQuickCreateInGroup,
}: GroupedTaskGridProps) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');

  const toggleKey = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Determine if any task in this list belongs to a group
  const hasGroupedTasks = useMemo(() => tasks.some((task) => Boolean(task.groupId)), [tasks]);

  // Groups present in this task list (for compact group filter pills)
  const presentGroups = useMemo(() => {
    const ids = new Set(tasks.map((t) => t.groupId).filter(Boolean) as string[]);
    return groups.filter((g) => ids.has(g.id));
  }, [tasks, groups]);

  // If no tasks have groups, render flat grid directly (zero visual clutter!)
  if (!hasGroupedTasks) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            variant={variant}
            userRole={userRole}
            currentMemberId={currentMemberId}
            busyTaskId={busyTaskId}
            onOpen={onOpen}
            onTake={onTake}
            onSetInProgress={onSetInProgress}
            onComplete={onComplete}
            onAskHelp={onAskHelp}
          />
        ))}
      </div>
    );
  }

  const filteredTasks =
    selectedGroupId === '__UNGROUPED__'
      ? tasks.filter((t) => !t.groupId)
      : selectedGroupId
      ? tasks.filter((t) => t.groupId === selectedGroupId)
      : tasks;

  // Build structured buckets: by Group -> (root tasks + Subgroups) + ungrouped tasks
  const ungrouped = filteredTasks.filter((t) => !t.groupId);
  const groupedMap = new Map<string, Task[]>();
  for (const task of filteredTasks) {
    if (!task.groupId) continue;
    const arr = groupedMap.get(task.groupId) ?? [];
    arr.push(task);
    groupedMap.set(task.groupId, arr);
  }

  const orderedGroups = groups.filter((g) => groupedMap.has(g.id));

  const renderCards = (list: Task[]) => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
      {list.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          variant={variant}
          userRole={userRole}
          currentMemberId={currentMemberId}
          busyTaskId={busyTaskId}
          onOpen={onOpen}
          onTake={onTake}
          onSetInProgress={onSetInProgress}
          onComplete={onComplete}
          onAskHelp={onAskHelp}
        />
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Compact Group Filter bar */}
      {presentGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedGroupId('')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
              selectedGroupId === ''
                ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            {t('allGroupsFilter')}
          </button>
          {presentGroups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedGroupId(selectedGroupId === g.id ? '' : g.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                selectedGroupId === g.id
                  ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: g.color }}
              />
              <span>{g.name}</span>
            </button>
          ))}
          {tasks.some((t) => !t.groupId) && (
            <button
              type="button"
              onClick={() =>
                setSelectedGroupId(
                  selectedGroupId === '__UNGROUPED__' ? '' : '__UNGROUPED__'
                )
              }
              className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                selectedGroupId === '__UNGROUPED__'
                  ? 'bg-[#EFF6FF] text-[#2563EB] border-[#2563EB]/30'
                  : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {t('ungroupedTasks')}
            </button>
          )}
        </div>
      )}

      {/* Groups */}
      {orderedGroups.map((group) => {
        const groupTasks = groupedMap.get(group.id) ?? [];
        const groupKey = `g:${group.id}`;
        const isGroupCollapsed = Boolean(collapsed[groupKey]);

        const rootTasks = groupTasks.filter((t) => !t.subgroupId);
        const subMap = new Map<string, Task[]>();
        for (const task of groupTasks) {
          if (!task.subgroupId) continue;
          const arr = subMap.get(task.subgroupId) ?? [];
          arr.push(task);
          subMap.set(task.subgroupId, arr);
        }
        const orderedSubgroups = group.subgroups.filter((sg) => subMap.has(sg.id));

        return (
          <div
            key={group.id}
            className="rounded-xl border border-gray-200/90 bg-white/60 p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => toggleKey(groupKey)}
                className="inline-flex items-center gap-2 text-left min-w-0 group"
              >
                {isGroupCollapsed ? (
                  <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
                )}
                <Folder className="w-4 h-4 shrink-0" style={{ color: group.color }} />
                <span className="text-sm font-semibold text-gray-900 truncate group-hover:text-[#2563EB]">
                  {group.name}
                </span>
                {group.assignee && (
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                    {group.assignee.name}
                  </span>
                )}
                <span className="font-mono text-xs text-gray-400">{groupTasks.length}</span>
              </button>

              {userRole === 'LEAD' && onQuickCreateInGroup && (
                <button
                  type="button"
                  onClick={() => onQuickCreateInGroup(group.id, null)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-gray-500 hover:text-[#2563EB] hover:bg-blue-50 transition-colors shrink-0"
                  title={t('newTask')}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t('newTaskShort')}</span>
                </button>
              )}
            </div>

            {!isGroupCollapsed && (
              <div className="space-y-4">
                {rootTasks.length > 0 && renderCards(rootTasks)}

                {orderedSubgroups.map((sg) => {
                  const sgTasks = subMap.get(sg.id) ?? [];
                  const sgKey = `sg:${sg.id}`;
                  const isSgCollapsed = Boolean(collapsed[sgKey]);

                  return (
                    <div
                      key={sg.id}
                      className="pl-3 sm:pl-4 border-l-2 border-gray-200 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleKey(sgKey)}
                          className="inline-flex items-center gap-1.5 text-left min-w-0 group"
                        >
                          {isSgCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          )}
                          <CornerDownRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="text-xs font-semibold text-gray-700 truncate group-hover:text-[#2563EB]">
                            {sg.name}
                          </span>
                          {sg.assignee && (
                            <span className="text-[11px] px-1.5 py-0.5 rounded bg-blue-50 text-[#2563EB]">
                              {sg.assignee.name}
                            </span>
                          )}
                          <span className="font-mono text-[11px] text-gray-400">
                            {sgTasks.length}
                          </span>
                        </button>

                        {userRole === 'LEAD' && onQuickCreateInGroup && (
                          <button
                            type="button"
                            onClick={() => onQuickCreateInGroup(group.id, sg.id)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-gray-400 hover:text-[#2563EB] hover:bg-blue-50 transition-colors shrink-0"
                            title={t('newTask')}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {!isSgCollapsed && renderCards(sgTasks)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Ungrouped tasks */}
      {ungrouped.length > 0 && (
        <div className="space-y-2.5">
          {orderedGroups.length > 0 && (
            <h3 className="text-xs font-medium text-gray-500">
              {t('ungroupedTasks')} ({ungrouped.length})
            </h3>
          )}
          {renderCards(ungrouped)}
        </div>
      )}
    </div>
  );
}
