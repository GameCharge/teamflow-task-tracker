import React, { useState, useEffect } from 'react';
import { Lock, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError, setTaskUnlockToken } from '../../api/client';
import type { Task } from '../../types';

interface UnlockTaskModalProps {
  task: Task | null;
  onClose: () => void;
  onUnlocked: (unlockedTask: Task) => void;
}

export function UnlockTaskModal({ task, onClose, onUnlocked }: UnlockTaskModalProps) {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setPassword('');
      setError(null);
    }
  }, [task]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task) return;
    setError(null);
    setLoading(true);
    try {
      const { task: unlockedTask, unlockToken } = await api.unlockTask(task.id, password);
      setTaskUnlockToken(task.id, unlockToken);
      onUnlocked(unlockedTask);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Неверный пароль задачи');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      title="Задача защищена паролем"
      subtitle={task?.title}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            Полное техническое задание скрыто. Введите пароль задачи для просмотра содержимого.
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
            Пароль задачи
          </label>
          <input
            type="password"
            required
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Введите пароль"
            className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" loading={loading}>
            Открыть задачу
          </Button>
        </div>
      </form>
    </Modal>
  );
}
