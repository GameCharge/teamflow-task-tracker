import type { GroupComputedStatus, Task, TaskGroup } from '../types';

export function getGroupComputedStatus(
  group: TaskGroup,
  allTasks: Task[]
): GroupComputedStatus {
  const groupTasks = allTasks.filter((t) => t.groupId === group.id);
  const hasSubgroups = group.subgroups.length > 0;

  // 1. DONE: group itself approved OR all subgroups inside have PR approved (or all tasks done if subgroup doesn't require PR)
  if (group.status === 'DONE') {
    return 'DONE';
  }
  if (hasSubgroups) {
    const allSubgroupsDone = group.subgroups.every((sg) => {
      if (sg.requirePr) return sg.status === 'DONE';
      const sgTasks = groupTasks.filter((t) => t.subgroupId === sg.id);
      return (
        sg.status === 'DONE' ||
        (sgTasks.length > 0 && sgTasks.every((t) => t.status === 'DONE'))
      );
    });
    if (allSubgroupsDone) {
      return 'DONE';
    }
  } else if (groupTasks.length > 0 && groupTasks.every((t) => t.status === 'DONE')) {
    return 'DONE';
  }

  // 2. IN_PROGRESS: at least one task in any subgroup (or group root) is IN_PROGRESS, IN_REVIEW, or DONE,
  //    or at least one subgroup is IN_REVIEW / DONE
  const hasStartedTask = groupTasks.some(
    (t) => t.status === 'IN_PROGRESS' || t.status === 'IN_REVIEW' || t.status === 'DONE'
  );
  const hasStartedSubgroup = group.subgroups.some(
    (sg) => sg.status === 'IN_REVIEW' || sg.status === 'DONE'
  );
  if (hasStartedTask || hasStartedSubgroup || group.status === 'IN_REVIEW') {
    return 'IN_PROGRESS';
  }

  // 3. WAITING: group exists, work hasn't started yet
  return 'WAITING';
}
