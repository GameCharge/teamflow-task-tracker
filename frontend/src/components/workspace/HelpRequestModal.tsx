import React, { useState, useEffect } from 'react';
import { MessageSquareWarning, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { Task } from '../../types';
import { useToast } from '../../context/ToastContext';

interface HelpRequestModalProps {
  task: Task | null;
  onClose: () => void;
}

export function HelpRequestModal({ task, onClose }: HelpRequestModalProps) {
  const { showToast } = useToast();
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setMessage('');
      setError(null);
    }
  }, [task]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task) return;

    const trimmed = message.trim();
    if (trimmed.length < 3) {
      setError('Опишите сложность подробнее (минимум 3 символа)');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await api.sendHelpRequest(task.id, trimmed);
      showToast('Сообщение отправлено тимлиду', 'success');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось отправить сообщение');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      title="Написать тимлиду"
      subtitle={task ? `По задаче: ${task.title}` : undefined}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900">
          <MessageSquareWarning className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            Тимлид получит мгновенное уведомление с вашим текстом и ссылкой на эту задачу.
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
            В чём возникла сложность?
          </label>
          <textarea
            required
            autoFocus
            rows={4}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Например: не хватает доступа к staging API или нужно уточнить контракт ответа..."
            className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" loading={loading}>
            Отправить тимлиду
          </Button>
        </div>
      </form>
    </Modal>
  );
}
