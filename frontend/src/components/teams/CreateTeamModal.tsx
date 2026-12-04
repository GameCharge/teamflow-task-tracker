import React, { useState } from 'react';
import { Plus, Trash2, ShieldAlert } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { TeamSummary } from '../../types';
import { useToast } from '../../context/ToastContext';

interface CreateTeamModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (team: TeamSummary) => void;
}

export function CreateTeamModal({ open, onClose, onCreated }: CreateTeamModalProps) {
  const { showToast } = useToast();
  const [masterPassword, setMasterPassword] = useState('');
  const [name, setName] = useState('');
  const [leadPassword, setLeadPassword] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [members, setMembers] = useState<string[]>(['']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setMasterPassword('');
    setName('');
    setLeadPassword('');
    setMemberPassword('');
    setMembers(['']);
    setError(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleMemberChange = (index: number, value: string) => {
    setMembers((prev) => prev.map((m, i) => (i === index ? value : m)));
  };

  const handleAddMember = () => {
    if (members.length < 5) {
      setMembers((prev) => [...prev, '']);
    }
  };

  const handleRemoveMember = (index: number) => {
    if (members.length > 1) {
      setMembers((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedMembers = members.map((m) => m.trim()).filter(Boolean);
    if (cleanedMembers.length === 0) {
      setError('Укажите хотя бы одного участника команды');
      return;
    }

    setLoading(true);
    try {
      const { team } = await api.createTeam({
        masterPassword,
        name: name.trim(),
        leadPassword,
        memberPassword,
        members: cleanedMembers,
      });
      showToast(`Команда «${team.name}» создана`, 'success');
      onCreated(team);
      handleClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось создать команду');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Создать команду"
      subtitle="Настройте доступ для тимлида и до 5 участников"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Мастер-пароль системы
          </label>
          <input
            type="password"
            required
            value={masterPassword}
            onChange={(e) => setMasterPassword(e.target.value)}
            placeholder="Пароль администратора"
            className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Название команды
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, Frontend Core"
            className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Пароль тимлида
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={leadPassword}
              onChange={(e) => setLeadPassword(e.target.value)}
              placeholder="Минимум 4 символа"
              className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Общий пароль участников
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={memberPassword}
              onChange={(e) => setMemberPassword(e.target.value)}
              placeholder="Минимум 4 символа"
              className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-gray-700">
              Участники команды ({members.length}/5)
            </label>
            {members.length < 5 && (
              <button
                type="button"
                onClick={handleAddMember}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить
              </button>
            )}
          </div>
          <div className="space-y-2">
            {members.map((member, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  type="text"
                  value={member}
                  onChange={(e) => handleMemberChange(index, e.target.value)}
                  placeholder={`Имя участника ${index + 1}`}
                  className="flex-1 h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
                />
                {members.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(index)}
                    className="p-2 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                    aria-label="Удалить участника"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <Button variant="secondary" onClick={handleClose} disabled={loading}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" loading={loading}>
            Создать команду
          </Button>
        </div>
      </form>
    </Modal>
  );
}
