import React, { useState, useEffect } from 'react';
import { GitPullRequest, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import type { Task } from '../../types';

interface PrConfirmModalProps {
  task: Task | null;
  loading: boolean;
  onClose: () => void;
  onConfirm: (task: Task, prUrl: string) => Promise<void>;
}

function isValidUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname);
  } catch {
    return false;
  }
}

export function PrConfirmModal({ task, loading, onClose, onConfirm }: PrConfirmModalProps) {
  const [prUrl, setPrUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setPrUrl(task.prUrl ?? '');
      setError(null);
    }
  }, [task]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task) return;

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
      await onConfirm(task, trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось завершить задачу');
    }
  };

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      title="Подтверждение выполнения"
      subtitle={task?.title}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-50/70 border border-blue-200/70 text-xs text-blue-900">
          <GitPullRequest className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
          <span>
            Для этой задачи включено обязательное требование Pull Request. Укажите ссылку на PR,
            чтобы перевести задачу в статус «Выполнено».
          </span>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Ссылка на Pull Request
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
            Отмена
          </Button>
          <Button type="submit" variant="success" loading={loading}>
            Подтвердить выполнение
          </Button>
        </div>
      </form>
    </Modal>
  );
}
