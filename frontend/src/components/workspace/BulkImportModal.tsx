import React, { useState, useRef } from 'react';
import {
  Upload,
  FileText,
  Folder,
  CornerDownRight,
  Trash2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { WorkspaceMember } from '../../types';
import { parseImportFile, type ParsedGroupDraft, type ParsedTaskDraft } from '../../utils/importParser';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../context/LanguageContext';

interface BulkImportModalProps {
  open: boolean;
  teamId: string;
  members: WorkspaceMember[];
  onClose: () => void;
  onImported: () => void;
}

export function BulkImportModal({
  open,
  teamId,
  members,
  onClose,
  onImported,
}: BulkImportModalProps) {
  const { showToast } = useToast();
  const { t } = useI18n();
  const [groups, setGroups] = useState<ParsedGroupDraft[]>([]);
  const [standaloneTasks, setStandaloneTasks] = useState<ParsedTaskDraft[]>([]);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setGroups([]);
    setStandaloneTasks([]);
    setFileNames([]);
    setError(null);
    setDragOver(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleFiles = async (files: File[]) => {
    setError(null);
    const valid = files.filter((f) => /\.(md|markdown|json|txt)$/i.test(f.name));
    if (valid.length === 0) {
      setError('Поддерживаются файлы формата .md и .json');
      return;
    }

    const nextGroups: ParsedGroupDraft[] = [...groups];
    const nextTasks: ParsedTaskDraft[] = [...standaloneTasks];
    const nextNames: string[] = [...fileNames];

    try {
      for (const file of valid) {
        const text = await file.text();
        const parsed = parseImportFile(file.name, text, members, nextGroups.length);
        nextGroups.push(...parsed.groups);
        nextTasks.push(...parsed.tasks);
        nextNames.push(file.name);
      }
      setGroups(nextGroups);
      setStandaloneTasks(nextTasks);
      setFileNames(nextNames);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка разбора файла');
    }
  };

  const updateGroupAssignee = (groupIdx: number, assigneeId: string | null) => {
    setGroups((prev) =>
      prev.map((g, i) =>
        i === groupIdx
          ? {
              ...g,
              assigneeId,
              subgroups: g.subgroups.map((sg) => ({
                ...sg,
                assigneeId,
                tasks: sg.tasks.map((task) => ({ ...task, assigneeId })),
              })),
              tasks: g.tasks.map((task) => ({ ...task, assigneeId })),
            }
          : g
      )
    );
  };

  const removeGroup = (groupIdx: number) => {
    setGroups((prev) => prev.filter((_, i) => i !== groupIdx));
  };

  const totalSubgroups = groups.reduce((acc, g) => acc + g.subgroups.length, 0);
  const totalTasks =
    standaloneTasks.length +
    groups.reduce(
      (acc, g) =>
        acc + g.tasks.length + g.subgroups.reduce((sAcc, sg) => sAcc + sg.tasks.length, 0),
      0
    );

  const handleImport = async () => {
    if (groups.length === 0 && standaloneTasks.length === 0) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.bulkImport(teamId, {
        groups: groups.map((g) => ({
          name: g.name,
          color: g.color,
          shortDescription: g.shortDescription,
          fullDescription: g.fullDescription,
          assigneeId: g.assigneeId,
          requirePr: g.requirePr,
          subgroups: g.subgroups.map((sg) => ({
            name: sg.name,
            shortDescription: sg.shortDescription,
            fullDescription: sg.fullDescription,
            assigneeId: sg.assigneeId,
            requirePr: sg.requirePr,
            tasks: sg.tasks.map((task) => ({
              title: task.title,
              shortDescription: task.shortDescription,
              fullDescription: task.fullDescription,
              assigneeId: task.assigneeId,
              requirePr: task.requirePr,
              tagIds: task.tagIds,
            })),
          })),
          tasks: g.tasks.map((task) => ({
            title: task.title,
            shortDescription: task.shortDescription,
            fullDescription: task.fullDescription,
            assigneeId: task.assigneeId,
            requirePr: task.requirePr,
            tagIds: task.tagIds,
          })),
        })),
        tasks: standaloneTasks.map((task) => ({
          title: task.title,
          shortDescription: task.shortDescription,
          fullDescription: task.fullDescription,
          assigneeId: task.assigneeId,
          requirePr: task.requirePr,
          tagIds: task.tagIds,
        })),
      });

      showToast(
        `Импортировано: групп — ${res.createdGroups}, подгрупп — ${res.createdSubgroups}, задач — ${res.createdTasks}`,
        'success'
      );
      onImported();
      handleClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Ошибка импорта');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={t('importTitle')}
      subtitle={t('importSubtitle')}
      size="xl"
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void handleFiles(Array.from(e.dataTransfer?.files ?? []));
          }}
          onClick={() => inputRef.current?.click()}
          className={`border border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
            dragOver
              ? 'border-[#2563EB] bg-blue-50/70'
              : 'border-gray-300 bg-gray-50/60 hover:bg-gray-100/70'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".md,.markdown,.json,.txt"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleFiles(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
          <Upload className="w-6 h-6 text-[#2563EB] mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-800">{t('importDropTitle')}</p>
          <p className="text-xs text-gray-500 mt-1">{t('importDropHint')}</p>
        </div>

        {/* Summary & Preview */}
        {(groups.length > 0 || standaloneTasks.length > 0) && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Готово к загрузке: <strong>{groups.length}</strong> групп,{' '}
                  <strong>{totalSubgroups}</strong> подгрупп, <strong>{totalTasks}</strong> задач
                </span>
              </div>
              <button
                type="button"
                onClick={reset}
                className="text-xs text-emerald-800 hover:underline font-medium"
              >
                {t('reset')}
              </button>
            </div>

            {fileNames.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {fileNames.map((fn, i) => (
                  <span
                    key={`${fn}-${i}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[11px] font-mono"
                  >
                    <FileText className="w-3 h-3 text-gray-400" />
                    {fn}
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {groups.map((grp, idx) => {
                const grpTasksCount =
                  grp.tasks.length + grp.subgroups.reduce((s, sg) => s + sg.tasks.length, 0);
                return (
                  <div
                    key={idx}
                    className="border border-gray-200 rounded-xl p-3 bg-white space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Folder className="w-4 h-4 shrink-0" style={{ color: grp.color }} />
                        <span className="text-xs sm:text-sm font-semibold text-gray-900 truncate">
                          {grp.name}
                        </span>
                        <span className="font-mono text-[11px] text-gray-400 shrink-0">
                          ({grp.subgroups.length} / {grpTasksCount})
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={grp.assigneeId ?? ''}
                          onChange={(e) =>
                            updateGroupAssignee(idx, e.target.value ? e.target.value : null)
                          }
                          className="h-7 px-2 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                          title={t('assignee')}
                        >
                          <option value="">{t('groupScopeCommon')}</option>
                          <option value="__LEAD__">{t('teamLead')}</option>
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => removeGroup(idx)}
                          className="p-1 text-gray-400 hover:text-red-600 rounded"
                          aria-label={t('delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {grp.rawAssignee && !grp.assigneeId && !/^общ/i.test(grp.rawAssignee) && (
                      <p className="text-[11px] text-amber-700 bg-amber-50 px-2 py-1 rounded">
                        В файле указан исполнитель «{grp.rawAssignee}» — выберите участника команды
                        справа или оставьте общей.
                      </p>
                    )}

                    {grp.subgroups.length > 0 && (
                      <div className="pl-5 space-y-1">
                        {grp.subgroups.map((sg, sIdx) => (
                          <div
                            key={sIdx}
                            className="flex items-center justify-between gap-2 text-xs text-gray-600"
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <CornerDownRight className="w-3 h-3 text-gray-400 shrink-0" />
                              <span className="truncate">{sg.name}</span>
                            </span>
                            <span className="font-mono text-[11px] text-gray-400 shrink-0">
                              {sg.tasks.length} {sg.requirePr ? '· PR' : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
          <Button variant="secondary" onClick={handleClose} disabled={loading}>
            {t('cancel')}
          </Button>
          <Button
            variant="primary"
            loading={loading}
            disabled={groups.length === 0 && standaloneTasks.length === 0}
            onClick={handleImport}
          >
            <Upload className="w-3.5 h-3.5" />
            {t('importSubmitBtn')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
