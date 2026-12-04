import React, { useState } from 'react';
import { Plus, Trash2, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { WorkspaceMember } from '../../types';
import { useToast } from '../../context/ToastContext';

interface ManageMembersModalProps {
  open: boolean;
  teamId: string;
  members: WorkspaceMember[];
  onClose: () => void;
  onUpdated: () => void;
}

export function ManageMembersModal({
  open,
  teamId,
  members,
  onClose,
  onUpdated,
}: ManageMembersModalProps) {
  const { showToast } = useToast();
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setError(null);
    setLoading(true);
    try {
      await api.addMember(teamId, newName.trim());
      setNewName('');
      showToast('Участник добавлен', 'success');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось добавить участника');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (member: WorkspaceMember) => {
    setError(null);
    setRemovingId(member.id);
    try {
      await api.removeMember(teamId, member.id);
      showToast(`Участник «${member.name}» удален, его незавершенные задачи возвращены в общие`, 'info');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось удалить участника');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Участники команды"
      subtitle={`Активно ${members.length} из 5 возможных участников`}
      size="sm"
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg overflow-hidden">
          {members.length === 0 ? (
            <p className="p-4 text-xs text-gray-500 text-center">Участников пока нет</p>
          ) : (
            members.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between px-3.5 py-2.5 bg-white"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">{member.name}</p>
                  <p className="text-xs text-gray-500">В работе: {member.inProgressCount}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={removingId === member.id}
                  onClick={() => handleRemove(member)}
                  className="text-gray-400 hover:text-red-600 hover:bg-red-50"
                  aria-label={`Удалить ${member.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))
          )}
        </div>

        {members.length < 5 ? (
          <form onSubmit={handleAdd} className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Имя нового участника"
              className="flex-1 h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
            />
            <Button type="submit" variant="primary" size="md" loading={loading}>
              <Plus className="w-4 h-4" />
              Добавить
            </Button>
          </form>
        ) : (
          <p className="text-xs text-gray-500">
            Достигнут максимальный лимит участников в команде (5 человек).
          </p>
        )}
      </div>
    </Modal>
  );
}
