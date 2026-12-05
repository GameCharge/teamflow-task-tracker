import React, { useState, useEffect } from 'react';
import { GitPullRequest, AlertCircle, AlertTriangle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import type { Task } from '../../types';
import { useI18n } from '../../context/LanguageContext';

export interface ContainerPrTarget {
  kind: 'group' | 'subgroup';
  id: string;
  name: string;
  prUrl: string | null;
  doneTasks: number;
  totalTasks: number;
}

interface PrConfirmModalProps {
  task?: Task | null;
  containerTarget?: ContainerPrTarget | null;
  loading: boolean;
  onClose: () => void;
  onConfirmTask?: (task: Task, prUrl: string) => Promise<void>;
  onConfirmContainer?: (target: ContainerPrTarget, prUrl: string) => Promise<void>;
}

function isValidUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname);
  } catch {
    return false;
  }
}

export function PrConfirmModal({
  task = null,
  containerTarget = null,
  loading,
  onClose,
  onConfirmTask,
  onConfirmContainer,
}: PrConfirmModalProps) {
  const { t } = useI18n();
  const [prUrl, setPrUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const isOpen = Boolean(task || containerTarget);
  const subtitle = task ? task.title : containerTarget?.name;

  useEffect(() => {
    if (task) {
      setPrUrl(task.prUrl ?? '');
      setError(null);
    } else if (containerTarget) {
      setPrUrl(containerTarget.prUrl ?? '');
      setError(null);
    }
  }, [task, containerTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task && !containerTarget) return;

    const trimmed = prUrl.trim();
    if (!trimmed) {
      setError('Укажите ссылку на Pull Request');
      return;
    }
    if (!isValidUrl(trimmed)) {
      setError('Введите корректный URL (начинается с http:// или https://)');
      return;
    }

    setError(null);
    try {
      if (task && onConfirmTask) {
        await onConfirmTask(task, trimmed);
      } else if (containerTarget && onConfirmContainer) {
        await onConfirmContainer(containerTarget, trimmed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить PR');
    }
  };

  const hasUnfinishedContainerTasks =
    Boolean(containerTarget) &&
    containerTarget!.totalTasks > 0 &&
    containerTarget!.doneTasks < containerTarget!.totalTasks;

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={containerTarget ? t('containerPrModalTitle') : t('prModalTitle')}
      subtitle={subtitle}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-50/70 border border-blue-200/70 text-xs text-blue-900">
          <GitPullRequest className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
          <span>{containerTarget ? t('containerPrModalNotice') : t('prModalNotice')}</span>
        </div>

        {hasUnfinishedContainerTasks && containerTarget && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              {t('containerPrWarningUnfinished')
                .replace('{done}', String(containerTarget.doneTasks))
                .replace('{total}', String(containerTarget.totalTasks))}
            </span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            {t('prModalLabel')}
          </label>
          <input
            type="url"
            required
            autoFocus
            value={prUrl}
            onChange={(e) => {
              setPrUrl(e.target.value);
              if (error) setError(null);
            }}
            placeholder="https://github.com/org/repo/pull/123"
            className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm font-mono bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="success" loading={loading}>
            {t('prModalConfirm')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
