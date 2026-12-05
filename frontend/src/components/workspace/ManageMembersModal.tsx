import React, { useState } from 'react';
import { Plus, Trash2, AlertCircle, KeyRound, Check, Shield } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { WorkspaceMember } from '../../types';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../context/LanguageContext';
import { formatLastSeen } from '../../utils/date';

interface ManageMembersModalProps {
  open: boolean;
  teamId: string;
  isLead: boolean;
  leadOnline: boolean;
  leadLastSeenAt: string | null;
  leadInProgressCount: number;
  members: WorkspaceMember[];
  onClose: () => void;
  onUpdated: () => void;
}

export function ManageMembersModal({
  open,
  teamId,
  isLead,
  leadOnline,
  leadLastSeenAt,
  leadInProgressCount,
  members,
  onClose,
  onUpdated,
}: ManageMembersModalProps) {
  const { showToast } = useToast();
  const { t, lang } = useI18n();
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [editingPwdId, setEditingPwdId] = useState<string | null>(null);
  const [updatedPwd, setUpdatedPwd] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingPwdId, setSavingPwdId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || newPassword.length < 4) {
      setError(t('min4Chars'));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await api.addMember(teamId, newName.trim(), newPassword);
      setNewName('');
      setNewPassword('');
      showToast(`${t('add')}: ${newName.trim()}`, 'success');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (memberId: string) => {
    if (updatedPwd.length < 4) {
      setError(t('min4Chars'));
      return;
    }
    setError(null);
    setSavingPwdId(memberId);
    try {
      await api.updateMemberPassword(teamId, memberId, updatedPwd);
      setEditingPwdId(null);
      setUpdatedPwd('');
      showToast(t('passwordUpdatedToast'), 'success');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setSavingPwdId(null);
    }
  };

  const handleRemove = async (member: WorkspaceMember) => {
    setError(null);
    setRemovingId(member.id);
    try {
      await api.removeMember(teamId, member.id);
      showToast(`${t('delete')}: ${member.name}`, 'info');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('manageMembersTitle')}
      subtitle={t('manageMembersSubtitle').replace('{count}', String(members.length))}
      size="md"
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg overflow-hidden">
          {/* Team Lead presence row */}
          <div className="px-3.5 py-2.5 bg-gray-50/70">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      leadOnline ? 'bg-emerald-500' : 'bg-gray-300'
                    }`}
                  />
                  <Shield className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <p className="text-sm font-medium text-gray-900">{t('teamLead')}</p>
                </div>
                <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                  <span className={leadOnline ? 'text-emerald-600 font-medium' : 'text-gray-500'}>
                    {formatLastSeen(leadLastSeenAt, leadOnline, lang)}
                  </span>
                  <span>·</span>
                  <span>
                    {t('inWorkCount')}: {leadInProgressCount}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {members.length === 0 ? (
            <p className="p-4 text-xs text-gray-500 text-center">{t('noActiveMembers')}</p>
          ) : (
            members.map((member) => (
              <div key={member.id} className="px-3.5 py-2.5 bg-white space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          member.isOnline ? 'bg-emerald-500' : 'bg-gray-300'
                        }`}
                      />
                      <p className="text-sm font-medium text-gray-900 truncate">{member.name}</p>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span
                        className={
                          member.isOnline ? 'text-emerald-600 font-medium' : 'text-gray-500'
                        }
                      >
                        {formatLastSeen(member.lastSeenAt, member.isOnline, lang)}
                      </span>
                      <span>·</span>
                      <span>
                        {t('inWorkCount')}: {member.inProgressCount}
                      </span>
                    </p>
                  </div>
                  {isLead && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setEditingPwdId(editingPwdId === member.id ? null : member.id);
                          setUpdatedPwd('');
                        }}
                        title={t('changePassword')}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t('changePassword')}</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={removingId === member.id}
                        onClick={() => handleRemove(member)}
                        className="text-gray-400 hover:text-red-600 hover:bg-red-50"
                        aria-label={t('delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  )}
                </div>

                {isLead && editingPwdId === member.id && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="password"
                      value={updatedPwd}
                      onChange={(e) => setUpdatedPwd(e.target.value)}
                      placeholder={t('newPasswordPlaceholder')}
                      minLength={4}
                      className="flex-1 h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      loading={savingPwdId === member.id}
                      onClick={() => handleUpdatePassword(member.id)}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {t('save')}
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {isLead &&
          (members.length < 5 ? (
            <form
              onSubmit={handleAdd}
              className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2"
            >
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('memberNamePlaceholder')}
                className="min-w-0 w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={4}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t('memberPasswordPlaceholder')}
                className="min-w-0 w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={loading}
                className="shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t('add')}
              </Button>
            </form>
          ) : (
            <p className="text-xs text-gray-500">{t('memberLimitReached')}</p>
          ))}
      </div>
    </Modal>
  );
}
