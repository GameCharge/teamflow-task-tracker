import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Plus,
  AlertCircle,
  Lock,
  GitPullRequest,
  Bold,
  Italic,
  ListChecks,
  Code,
  Heading2,
  Link2,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { Tag, Task, TaskGroup, UserRole, WorkspaceMember } from '../../types';
import { getQuickDeadlineDate, toDateInputValue } from '../../utils/date';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../context/LanguageContext';
import { MarkdownContextMenu, type MarkdownAction } from './MarkdownContextMenu';

interface TaskFormModalProps {
  open: boolean;
  teamId: string;
  userRole: UserRole;
  currentMemberId: string | null;
  members: WorkspaceMember[];
  tags: Tag[];
  groups: TaskGroup[];
  initialGroupId?: string | null;
  initialSubgroupId?: string | null;
  editingTask: Task | null;
  onClose: () => void;
  onSaved: (task: Task, isEdit: boolean) => void;
  onTagCreated: (tag: Tag) => void;
}

const TAG_COLORS = [
  '#2563EB',
  '#DC2626',
  '#059669',
  '#7C3AED',
  '#D97706',
  '#0891B2',
  '#DB2777',
  '#4B5563',
];

export function TaskFormModal({
  open,
  teamId,
  userRole,
  currentMemberId,
  members,
  tags,
  groups,
  initialGroupId = null,
  initialSubgroupId = null,
  editingTask,
  onClose,
  onSaved,
  onTagCreated,
}: TaskFormModalProps) {
  const { showToast } = useToast();
  const { t } = useI18n();
  const isEdit = Boolean(editingTask);
  const isMember = userRole === 'MEMBER';

  const [title, setTitle] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [mdTab, setMdTab] = useState<'write' | 'preview'>('write');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [groupId, setGroupId] = useState<string>('');
  const [subgroupId, setSubgroupId] = useState<string>('');
  const [deadline, setDeadline] = useState<string>('');
  const [requirePr, setRequirePr] = useState(false);
  const [isPasswordProtected, setIsPasswordProtected] = useState(false);
  const [password, setPassword] = useState('');

  // Custom tag creation
  const [showNewTag, setShowNewTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[0]);
  const [creatingTag, setCreatingTag] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const specTextareaRef = useRef<HTMLTextAreaElement>(null);

  const applyMarkdownFormat = (action: MarkdownAction) => {
    const el = specTextareaRef.current;
    const start = el ? el.selectionStart : fullDescription.length;
    const end = el ? el.selectionEnd : fullDescription.length;
    const selected = fullDescription.slice(start, end);
    const before = fullDescription.slice(0, start);
    const after = fullDescription.slice(end);
    const needsLeadingNewline = start > 0 && !before.endsWith('\n') ? '\n' : '';

    let inserted = '';
    let cursorOffset = 0;

    switch (action) {
      case 'bold': {
        const inner = selected || 'жирный текст';
        inserted = `**${inner}**`;
        cursorOffset = selected ? inserted.length : 2;
        break;
      }
      case 'italic': {
        const inner = selected || 'курсив';
        inserted = `*${inner}*`;
        cursorOffset = selected ? inserted.length : 1;
        break;
      }
      case 'inlineCode': {
        const inner = selected || 'код';
        inserted = `\`${inner}\``;
        cursorOffset = selected ? inserted.length : 1;
        break;
      }
      case 'codeBlock': {
        const inner = selected || '// ваш код';
        inserted = `${needsLeadingNewline}\`\`\`ts\n${inner}\n\`\`\`\n`;
        cursorOffset = inserted.length;
        break;
      }
      case 'heading': {
        const inner = selected || 'Раздел';
        inserted = `${needsLeadingNewline}## ${inner}`;
        cursorOffset = inserted.length;
        break;
      }
      case 'checklist': {
        const lines = selected
          ? selected
              .split('\n')
              .map((l) => `- [ ] ${l}`)
              .join('\n')
          : '- [ ] Пункт чек-листа';
        inserted = `${needsLeadingNewline}${lines}`;
        cursorOffset = inserted.length;
        break;
      }
      case 'bulletList': {
        const lines = selected
          ? selected
              .split('\n')
              .map((l) => `- ${l}`)
              .join('\n')
          : '- Пункт списка';
        inserted = `${needsLeadingNewline}${lines}`;
        cursorOffset = inserted.length;
        break;
      }
      case 'quote': {
        const inner = selected || 'Важное примечание';
        inserted = `${needsLeadingNewline}> ${inner}`;
        cursorOffset = inserted.length;
        break;
      }
      case 'link': {
        const inner = selected || 'Документация';
        inserted = `[${inner}](https://)`;
        cursorOffset = inserted.length - 1;
        break;
      }
    }

    const nextValue = before + inserted + after;
    setFullDescription(nextValue);

    requestAnimationFrame(() => {
      if (!specTextareaRef.current) return;
      specTextareaRef.current.focus();
      const pos = start + cursorOffset;
      specTextareaRef.current.setSelectionRange(pos, pos);
    });
  };

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setShortDescription(editingTask.shortDescription);
      setFullDescription(editingTask.fullDescription ?? '');
      setSelectedTagIds(editingTask.tags.map((t) => t.id));
      setAssigneeId(editingTask.assigneeId ?? '');
      setGroupId(editingTask.groupId ?? '');
      setSubgroupId(editingTask.subgroupId ?? '');
      setDeadline(editingTask.deadline ? toDateInputValue(new Date(editingTask.deadline)) : '');
      setRequirePr(editingTask.requirePr);
      setIsPasswordProtected(editingTask.isPasswordProtected);
      setPassword('');
    } else {
      setTitle('');
      setShortDescription('');
      setFullDescription('');
      setSelectedTagIds([]);
      const initGrp = initialGroupId ? groups.find((g) => g.id === initialGroupId) : undefined;
      const initSg =
        initGrp && initialSubgroupId
          ? initGrp.subgroups.find((sg) => sg.id === initialSubgroupId)
          : undefined;
      const suggestedAssignee = initSg?.assigneeId || initGrp?.assigneeId || '';
      setAssigneeId(isMember && currentMemberId ? currentMemberId : suggestedAssignee);
      setGroupId(initialGroupId ?? '');
      setSubgroupId(initialSubgroupId ?? '');
      setDeadline('');
      setRequirePr(false);
      setIsPasswordProtected(false);
      setPassword('');
    }
    setMdTab('write');
    setShowNewTag(false);
    setNewTagName('');
    setError(null);
  }, [open, editingTask, isMember, currentMemberId, initialGroupId, initialSubgroupId, groups]);

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) => {
      if (prev.includes(tagId)) {
        return prev.filter((id) => id !== tagId);
      }
      if (prev.length >= 3) {
        showToast('Можно выбрать максимум 3 тега', 'info');
        return prev;
      }
      return [...prev, tagId];
    });
  };

  const handleCreateCustomTag = async () => {
    if (!newTagName.trim()) return;
    setCreatingTag(true);
    try {
      const { tag } = await api.createTag(teamId, {
        name: newTagName.trim(),
        color: newTagColor,
      });
      onTagCreated(tag);
      if (selectedTagIds.length < 3) {
        setSelectedTagIds((prev) => [...prev, tag.id]);
      }
      setNewTagName('');
      setShowNewTag(false);
      showToast(`Тег «${tag.name}» создан`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Не удалось создать тег', 'error');
    } finally {
      setCreatingTag(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isPasswordProtected && !isEdit && password.trim().length < 2) {
      setError('Укажите пароль для защищенной задачи (минимум 2 символа)');
      return;
    }

    if (isPasswordProtected && isEdit && !editingTask?.isPasswordProtected && password.trim().length < 2) {
      setError('Укажите пароль для включения защиты');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        title: title.trim(),
        shortDescription: shortDescription.trim(),
        fullDescription,
        tagIds: selectedTagIds,
        assigneeId: assigneeId || null,
        groupId: groupId || null,
        subgroupId: subgroupId || null,
        deadline: deadline ? new Date(`${deadline}T18:00:00`).toISOString() : null,
        requirePr,
        isPasswordProtected,
        password: password.trim() || undefined,
      };

      if (isEdit && editingTask) {
        const { task } = await api.updateTask(editingTask.id, payload);
        showToast('Задача обновлена', 'success');
        onSaved(task, true);
      } else {
        const { task } = await api.createTask(teamId, payload);
        showToast('Задача создана', 'success');
        onSaved(task, false);
      }
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось сохранить задачу');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Редактировать задачу' : 'Новая задача'}
      subtitle="Заполните детали задачи и настройте параметры выполнения"
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* 1. Title */}
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Название задачи
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Кратко и конкретно опишите задачу"
            className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        {/* 2. Short description */}
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Краткое описание
          </label>
          <textarea
            required
            rows={2}
            maxLength={300}
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            placeholder="Отображается на карточке задачи (до 2 строк)"
            className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none resize-none"
          />
        </div>

        {/* 3. Full technical spec (Markdown) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-gray-700">
              Подробное техническое задание (Markdown)
            </label>
            <div className="inline-flex p-0.5 bg-gray-100 rounded-md text-xs">
              <button
                type="button"
                onClick={() => setMdTab('write')}
                className={`px-2 py-0.5 rounded font-medium ${
                  mdTab === 'write' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                }`}
              >
                Редактор
              </button>
              <button
                type="button"
                onClick={() => setMdTab('preview')}
                className={`px-2 py-0.5 rounded font-medium ${
                  mdTab === 'preview' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-500'
                }`}
              >
                Предпросмотр
              </button>
            </div>
          </div>

          {mdTab === 'write' ? (
            <div className="space-y-1.5">
              {/* Quick formatting hint bar (also great on mobile where right-click isn't available) */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded-t-lg border border-b-0 border-gray-200 bg-gray-50/80">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => applyMarkdownFormat('bold')}
                    className="p-1.5 rounded hover:bg-gray-200/70 text-gray-600 hover:text-gray-900"
                    title="Жирный текст (**текст**)"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownFormat('italic')}
                    className="p-1.5 rounded hover:bg-gray-200/70 text-gray-600 hover:text-gray-900"
                    title="Курсив (*текст*)"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownFormat('heading')}
                    className="p-1.5 rounded hover:bg-gray-200/70 text-gray-600 hover:text-gray-900"
                    title="Заголовок (## )"
                  >
                    <Heading2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownFormat('checklist')}
                    className="p-1.5 rounded hover:bg-gray-200/70 text-gray-600 hover:text-gray-900"
                    title="Чек-лист (- [ ])"
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownFormat('inlineCode')}
                    className="p-1.5 rounded hover:bg-gray-200/70 text-gray-600 hover:text-gray-900"
                    title="Код (`код`)"
                  >
                    <Code className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyMarkdownFormat('link')}
                    className="p-1.5 rounded hover:bg-gray-200/70 text-gray-600 hover:text-gray-900"
                    title="Ссылка ([текст](url))"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="text-[11px] text-gray-400 hidden sm:inline">
                  ПКМ в поле — меню форматирования и тегов
                </span>
              </div>

              <textarea
                ref={specTextareaRef}
                rows={6}
                value={fullDescription}
                onChange={(e) => setFullDescription(e.target.value)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenuPos({ x: e.clientX, y: e.clientY });
                }}
                placeholder={'## Контекст\nОпишите требования...\n\n- [ ] Пункт чек-листа\n- Ссылка на Figma / GitHub\n\n(Нажмите ПКМ для быстрого добавления чек-листа, жирного текста, кода или тега)'}
                className="w-full -mt-1.5 px-3 py-2 rounded-b-lg border border-gray-200 text-sm font-mono bg-white focus:border-[#2563EB] focus:outline-none"
              />

              <MarkdownContextMenu
                position={contextMenuPos}
                tags={tags}
                selectedTagIds={selectedTagIds}
                onAction={applyMarkdownFormat}
                onToggleTag={toggleTag}
                onClose={() => setContextMenuPos(null)}
              />
            </div>
          ) : (
            <div className="min-h-[144px] max-h-60 overflow-y-auto p-3 rounded-lg border border-gray-200 bg-gray-50/50 markdown-body">
              {fullDescription.trim() ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{fullDescription}</ReactMarkdown>
              ) : (
                <p className="text-xs text-gray-400">Нечего отображать</p>
              )}
            </div>
          )}
        </div>

        {/* 4. Tags */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-gray-700">
              Теги ({selectedTagIds.length}/3)
            </label>
            {!isMember && (
              <button
                type="button"
                onClick={() => setShowNewTag((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('customTag')}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => {
              const selected = selectedTagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleTag(tag.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-all"
                  style={{
                    backgroundColor: selected ? `${tag.color}18` : '#FFFFFF',
                    borderColor: selected ? tag.color : '#E5E7EB',
                    color: selected ? tag.color : '#4B5563',
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  />
                  {tag.name}
                </button>
              );
            })}
          </div>

          {showNewTag && (
            <div className="mt-2.5 p-3 rounded-lg bg-gray-50 border border-gray-200 space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="Название тега"
                  maxLength={30}
                  className="flex-1 h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                />
                <Button
                  variant="primary"
                  size="sm"
                  loading={creatingTag}
                  onClick={handleCreateCustomTag}
                >
                  Добавить
                </Button>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-gray-500 mr-1">Цвет:</span>
                {TAG_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setNewTagColor(color)}
                    className={`w-5 h-5 rounded-full transition-transform ${
                      newTagColor === color ? 'ring-2 ring-offset-1 ring-gray-900 scale-110' : ''
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`Выбрать цвет ${color}`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Group & Subgroup selectors */}
        {groups.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('groupLabel')}
              </label>
              <select
                value={groupId}
                onChange={(e) => {
                  const nextGid = e.target.value;
                  setGroupId(nextGid);
                  setSubgroupId('');
                  if (!isEdit && !isMember && nextGid) {
                    const grp = groups.find((g) => g.id === nextGid);
                    if (grp?.assigneeId) setAssigneeId(grp.assigneeId);
                  }
                }}
                className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">{t('noGroupOption')}</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} {g.assignee ? `(${g.assignee.name})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('subgroupLabel')}
              </label>
              <select
                value={subgroupId}
                disabled={!groupId}
                onChange={(e) => {
                  const nextSgid = e.target.value;
                  setSubgroupId(nextSgid);
                  if (!isEdit && !isMember && nextSgid) {
                    const grp = groups.find((g) => g.id === groupId);
                    const sg = grp?.subgroups.find((s) => s.id === nextSgid);
                    if (sg?.assigneeId) setAssigneeId(sg.assigneeId);
                  }
                }}
                className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none disabled:opacity-50"
              >
                <option value="">{t('noSubgroupOption')}</option>
                {(groups.find((g) => g.id === groupId)?.subgroups ?? []).map((sg) => (
                  <option key={sg.id} value={sg.id}>
                    {sg.name} {sg.assignee ? `(${sg.assignee.name})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* 5 & 6. Assignee + Deadline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              {t('assignee')}
            </label>
            {isMember ? (
              <div className="h-9 px-3 rounded-lg border border-gray-200 bg-gray-50 text-xs text-gray-600 flex items-center">
                {t('onlyForYourself')}
              </div>
            ) : (
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
              >
                {!(isEdit && editingTask?.assigneeId) && (
                  <option value="">{t('placeInCommon')}</option>
                )}
                <option value="__LEAD__">{t('assignToLeadOption')}</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({t('inWorkCount').toLowerCase()}: {m.inProgressCount})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Дедлайн
            </label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
            />
            <div className="flex items-center gap-1.5 mt-1.5">
              <button
                type="button"
                onClick={() => setDeadline(getQuickDeadlineDate('today'))}
                className="px-2 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-[11px] font-medium text-gray-700 transition-colors"
              >
                Сегодня
              </button>
              <button
                type="button"
                onClick={() => setDeadline(getQuickDeadlineDate('tomorrow'))}
                className="px-2 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-[11px] font-medium text-gray-700 transition-colors"
              >
                Завтра
              </button>
              <button
                type="button"
                onClick={() => setDeadline(getQuickDeadlineDate('friday'))}
                className="px-2 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-[11px] font-medium text-gray-700 transition-colors"
              >
                Пятница
              </button>
              {deadline && (
                <button
                  type="button"
                  onClick={() => setDeadline('')}
                  className="px-2 py-0.5 rounded text-[11px] text-gray-400 hover:text-gray-700"
                >
                  Сбросить
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 7 & 8. Toggles */}
        <div className="space-y-2.5 pt-1">
          <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-gray-200 bg-gray-50/50 cursor-pointer hover:bg-gray-50">
            <div className="flex items-center gap-2.5">
              <GitPullRequest className="w-4 h-4 text-gray-500" />
              <div>
                <p className="text-xs font-medium text-gray-900">Требовать ссылку на PR</p>
                <p className="text-[11px] text-gray-500">
                  Задачу нельзя будет завершить без валидной ссылки на Pull Request
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={requirePr}
              onChange={(e) => setRequirePr(e.target.checked)}
              className="w-4 h-4 accent-[#2563EB] rounded"
            />
          </label>

          <div className="p-3 rounded-lg border border-gray-200 bg-gray-50/50 space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-gray-500" />
                <div>
                  <p className="text-xs font-medium text-gray-900">Защитить задачу паролем</p>
                  <p className="text-[11px] text-gray-500">
                    Полное описание будет скрыто до ввода пароля
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={isPasswordProtected}
                onChange={(e) => setIsPasswordProtected(e.target.checked)}
                className="w-4 h-4 accent-[#2563EB] rounded"
              />
            </label>

            {isPasswordProtected && (
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  isEdit && editingTask?.isPasswordProtected
                    ? 'Оставьте пустым, чтобы сохранить текущий пароль'
                    : 'Введите пароль задачи (минимум 2 символа)'
                }
                className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" loading={loading}>
            {isEdit ? 'Сохранить изменения' : 'Создать задачу'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
