import type { WorkspaceMember } from '../types';

export interface ParsedTaskDraft {
  title: string;
  shortDescription: string;
  fullDescription: string;
  rawAssignee: string;
  assigneeId: string | null;
  requirePr: boolean;
  tagIds: string[];
}

export interface ParsedSubgroupDraft {
  name: string;
  shortDescription: string;
  fullDescription: string;
  rawAssignee: string;
  assigneeId: string | null;
  requirePr: boolean;
  tasks: ParsedTaskDraft[];
}

export interface ParsedGroupDraft {
  name: string;
  color: string;
  shortDescription: string;
  fullDescription: string;
  rawAssignee: string;
  assigneeId: string | null;
  requirePr: boolean;
  subgroups: ParsedSubgroupDraft[];
  tasks: ParsedTaskDraft[];
}

export interface ParsedImportBundle {
  groups: ParsedGroupDraft[];
  tasks: ParsedTaskDraft[];
}

const GROUP_PALETTE = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#0891B2', '#DB2777'];

export function matchAssigneeId(
  raw: string | undefined | null,
  members: WorkspaceMember[]
): string | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (!lower || lower.startsWith('общая') || lower.startsWith('общее') || lower === 'shared') {
    return null;
  }
  if (lower.includes('тимлид') || lower === 'lead' || lower === '__lead__') {
    return '__LEAD__';
  }
  // Exact or startsWith match against team members
  const exact = members.find((m) => m.name.trim().toLowerCase() === lower);
  if (exact) return exact.id;
  const partial = members.find((m) => {
    const mName = m.name.trim().toLowerCase();
    return lower.startsWith(mName) || mName.startsWith(lower);
  });
  return partial ? partial.id : null;
}

function parseSectionFields(body: string) {
  const ownerMatch = body.match(/\*\*0\)\s*[^*]+:\*\*\s*(.+)/i);
  const titleMatch = body.match(/\*\*1\)\s*[^*]+:\*\*\s*(.+)/i);
  const shortMatch = body.match(/\*\*2\)\s*[^*]+:\*\*\s*(.+)/i);
  const prMatch = body.match(/\*\*4\)\s*[^*]+:\*\*\s*(.+)/i);

  let fullDescription = '';
  const fenceMatch = body.match(/```(?:markdown|md)?\s*\r?\n([\s\S]*?)```/i);
  if (fenceMatch) {
    fullDescription = fenceMatch[1].trim();
  } else {
    const descHeader = body.match(/\*\*3\)\s*[^*]+:\*\*\s*\r?\n([\s\S]*?)(?=\r?\n\*\*4\)|$)/i);
    if (descHeader) {
      fullDescription = descHeader[1].trim();
    }
  }

  const prRaw = (prMatch?.[1] ?? '').trim().toLowerCase();
  const requirePr = prRaw.startsWith('да') || prRaw.startsWith('yes') || prRaw === 'true';

  return {
    rawAssignee: (ownerMatch?.[1] ?? '').trim(),
    title: (titleMatch?.[1] ?? '').trim(),
    shortDescription: (shortMatch?.[1] ?? '').trim(),
    fullDescription,
    requirePr,
  };
}

export function parseMarkdownDocument(
  markdown: string,
  members: WorkspaceMember[],
  colorIndex = 0
): ParsedImportBundle {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');

  // Split document into heading-delimited blocks, ignoring headings inside ``` code fences
  type Block = { level: number; heading: string; content: string };
  const blocks: Block[] = [];
  let inFence = false;
  let current: { level: number; heading: string; lines: string[] } | null = null;

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
    }
    if (!inFence) {
      const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (hMatch) {
        if (current) {
          blocks.push({
            level: current.level,
            heading: current.heading,
            content: current.lines.join('\n'),
          });
        }
        current = {
          level: hMatch[1].length,
          heading: hMatch[2].trim(),
          lines: [],
        };
        continue;
      }
    }
    if (current) {
      current.lines.push(line);
    }
  }
  if (current) {
    blocks.push({
      level: current.level,
      heading: current.heading,
      content: current.lines.join('\n'),
    });
  }

  const groups: ParsedGroupDraft[] = [];
  const standaloneTasks: ParsedTaskDraft[] = [];

  let activeGroup: ParsedGroupDraft | null = null;
  let activeSubgroup: ParsedSubgroupDraft | null = null;

  for (const block of blocks) {
    const fields = parseSectionFields(block.content);

    if (block.level === 1) {
      // Top-level Group heading (# Группа ...)
      activeGroup = {
        name: fields.title || block.heading,
        color: GROUP_PALETTE[(colorIndex + groups.length) % GROUP_PALETTE.length],
        shortDescription: fields.shortDescription,
        fullDescription: fields.fullDescription,
        rawAssignee: fields.rawAssignee,
        assigneeId: matchAssigneeId(fields.rawAssignee, members),
        requirePr: fields.requirePr,
        subgroups: [],
        tasks: [],
      };
      groups.push(activeGroup);
      activeSubgroup = null;
      continue;
    }

    if (block.level === 2) {
      const isGroupMeta = /уровень группы/i.test(block.heading);
      if (isGroupMeta && activeGroup) {
        if (fields.title) activeGroup.name = `${activeGroup.name.split('.')[0]}. ${fields.title}`;
        if (fields.shortDescription) activeGroup.shortDescription = fields.shortDescription;
        if (fields.fullDescription) activeGroup.fullDescription = fields.fullDescription;
        if (fields.rawAssignee) {
          activeGroup.rawAssignee = fields.rawAssignee;
          activeGroup.assigneeId = matchAssigneeId(fields.rawAssignee, members);
        }
        activeGroup.requirePr = fields.requirePr;
        continue;
      }

      // Subgroup (## Подгруппа ...)
      const sg: ParsedSubgroupDraft = {
        name: fields.title ? `${block.heading.split('.')[0]}.${block.heading.split('.')[1] ? block.heading.split('.')[1].split(' ')[0] : ''} ${fields.title}`.trim() : block.heading,
        shortDescription: fields.shortDescription,
        fullDescription: fields.fullDescription,
        rawAssignee: fields.rawAssignee || activeGroup?.rawAssignee || '',
        assigneeId:
          matchAssigneeId(fields.rawAssignee, members) ?? activeGroup?.assigneeId ?? null,
        requirePr: fields.requirePr,
        tasks: [],
      };
      // Prefer clean original heading if it already has a clear name
      if (/^подгруппа\s+\d+\.\d+/i.test(block.heading)) {
        sg.name = block.heading;
      }

      if (!activeGroup) {
        activeGroup = {
          name: 'Импортированная группа',
          color: GROUP_PALETTE[(colorIndex + groups.length) % GROUP_PALETTE.length],
          shortDescription: '',
          fullDescription: '',
          rawAssignee: sg.rawAssignee,
          assigneeId: sg.assigneeId,
          requirePr: false,
          subgroups: [],
          tasks: [],
        };
        groups.push(activeGroup);
      }
      activeGroup.subgroups.push(sg);
      activeSubgroup = sg;
      continue;
    }

    if (block.level === 3) {
      const prefix = /^задача\s+[\d.]+/i.test(block.heading) ? `${block.heading}: ` : '';
      const taskTitle = fields.title ? `${prefix}${fields.title}` : block.heading;
      const taskDraft: ParsedTaskDraft = {
        title: taskTitle.slice(0, 200),
        shortDescription: (fields.shortDescription || taskTitle).slice(0, 500),
        fullDescription: fields.fullDescription,
        rawAssignee: fields.rawAssignee || activeSubgroup?.rawAssignee || activeGroup?.rawAssignee || '',
        assigneeId:
          matchAssigneeId(fields.rawAssignee, members) ??
          activeSubgroup?.assigneeId ??
          activeGroup?.assigneeId ??
          null,
        requirePr: fields.requirePr,
        tagIds: [],
      };

      if (activeSubgroup) {
        activeSubgroup.tasks.push(taskDraft);
      } else if (activeGroup) {
        activeGroup.tasks.push(taskDraft);
      } else {
        standaloneTasks.push(taskDraft);
      }
    }
  }

  return { groups, tasks: standaloneTasks };
}

export function parseImportFile(
  fileName: string,
  content: string,
  members: WorkspaceMember[],
  colorIndex = 0
): ParsedImportBundle {
  if (fileName.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(content);
    const groups: ParsedGroupDraft[] = (parsed.groups ?? []).map(
      (g: Record<string, unknown>, idx: number) => {
        const gRaw = String(g.assignee ?? g.rawAssignee ?? '');
        const gAssigneeId =
          typeof g.assigneeId === 'string'
            ? g.assigneeId
            : matchAssigneeId(gRaw, members);
        return {
          name: String(g.name ?? 'Группа'),
          color: String(g.color ?? GROUP_PALETTE[(colorIndex + idx) % GROUP_PALETTE.length]),
          shortDescription: String(g.shortDescription ?? ''),
          fullDescription: String(g.fullDescription ?? ''),
          rawAssignee: gRaw,
          assigneeId: gAssigneeId,
          requirePr: Boolean(g.requirePr),
          subgroups: ((g.subgroups as Array<Record<string, unknown>>) ?? []).map((sg) => {
            const sgRaw = String(sg.assignee ?? sg.rawAssignee ?? gRaw);
            const sgAssigneeId =
              typeof sg.assigneeId === 'string'
                ? sg.assigneeId
                : matchAssigneeId(sgRaw, members) ?? gAssigneeId;
            return {
              name: String(sg.name ?? 'Подгруппа'),
              shortDescription: String(sg.shortDescription ?? ''),
              fullDescription: String(sg.fullDescription ?? ''),
              rawAssignee: sgRaw,
              assigneeId: sgAssigneeId,
              requirePr: Boolean(sg.requirePr),
              tasks: ((sg.tasks as Array<Record<string, unknown>>) ?? []).map((t) => {
                const tRaw = String(t.assignee ?? t.rawAssignee ?? sgRaw);
                return {
                  title: String(t.title ?? 'Задача'),
                  shortDescription: String(t.shortDescription ?? t.title ?? ''),
                  fullDescription: String(t.fullDescription ?? ''),
                  rawAssignee: tRaw,
                  assigneeId:
                    typeof t.assigneeId === 'string'
                      ? t.assigneeId
                      : matchAssigneeId(tRaw, members) ?? sgAssigneeId,
                  requirePr: Boolean(t.requirePr),
                  tagIds: Array.isArray(t.tagIds) ? (t.tagIds as string[]) : [],
                };
              }),
            };
          }),
          tasks: ((g.tasks as Array<Record<string, unknown>>) ?? []).map((t) => {
            const tRaw = String(t.assignee ?? t.rawAssignee ?? gRaw);
            return {
              title: String(t.title ?? 'Задача'),
              shortDescription: String(t.shortDescription ?? t.title ?? ''),
              fullDescription: String(t.fullDescription ?? ''),
              rawAssignee: tRaw,
              assigneeId:
                typeof t.assigneeId === 'string'
                  ? t.assigneeId
                  : matchAssigneeId(tRaw, members) ?? gAssigneeId,
              requirePr: Boolean(t.requirePr),
              tagIds: Array.isArray(t.tagIds) ? (t.tagIds as string[]) : [],
            };
          }),
        };
      }
    );

    const tasks: ParsedTaskDraft[] = (parsed.tasks ?? []).map((t: Record<string, unknown>) => {
      const tRaw = String(t.assignee ?? t.rawAssignee ?? '');
      return {
        title: String(t.title ?? 'Задача'),
        shortDescription: String(t.shortDescription ?? t.title ?? ''),
        fullDescription: String(t.fullDescription ?? ''),
        rawAssignee: tRaw,
        assigneeId:
          typeof t.assigneeId === 'string' ? t.assigneeId : matchAssigneeId(tRaw, members),
        requirePr: Boolean(t.requirePr),
        tagIds: Array.isArray(t.tagIds) ? (t.tagIds as string[]) : [],
      };
    });

    return { groups, tasks };
  }

  return parseMarkdownDocument(content, members, colorIndex);
}
