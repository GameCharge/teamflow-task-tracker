import React, { useState, useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { TeamSummary } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../context/LanguageContext';

interface AuthTeamModalProps {
  team: TeamSummary | null;
  onClose: () => void;
}

export function AuthTeamModal({ team, onClose }: AuthTeamModalProps) {
  const { login } = useAuth();
  const { showToast } = useToast();
  const { t } = useI18n();

  const [tab, setTab] = useState<'MEMBER' | 'LEAD'>('MEMBER');
  const [memberId, setMemberId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (team) {
      setTab('MEMBER');
      setMemberId(team.members[0]?.id ?? '');
      setPassword('');
      setError(null);
    }
  }, [team]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!team) return;
    setError(null);

    if (tab === 'MEMBER' && !memberId) {
      setError(t('noActiveMembers'));
      return;
    }

    setLoading(true);
    try {
      const payload =
        tab === 'LEAD'
          ? { role: 'LEAD' as const, password }
          : { role: 'MEMBER' as const, memberId, password };

      const result = await api.authTeam(team.id, payload);
      login(result.token, result.user);
      showToast(`${t('welcomeToast')} «${team.name}»`, 'success');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Auth error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={Boolean(team)}
      onClose={onClose}
      title={team ? `${t('loginToTeam')} «${team.name}»` : t('loginToTeam')}
      size="sm"
    >
      <div className="space-y-4">
        {/* Role tabs */}
        <div className="grid grid-cols-2 p-1 bg-gray-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setTab('MEMBER');
              setPassword('');
              setError(null);
            }}
            className={`h-8 text-xs font-medium rounded-md transition-all ${
              tab === 'MEMBER'
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('iAmMember')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('LEAD');
              setPassword('');
              setError(null);
            }}
            className={`h-8 text-xs font-medium rounded-md transition-all ${
              tab === 'LEAD'
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('iAmLead')}
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === 'MEMBER' && (
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                {t('yourName')}
              </label>
              {team && team.members.length > 0 ? (
                <select
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
                >
                  {team.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-gray-500 py-2">{t('noActiveMembers')}</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              {tab === 'LEAD' ? t('leadPassword') : t('personalMemberPassword')}
            </label>
            <input
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('enterPasswordPlaceholder')}
              className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose} disabled={loading}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={loading}
              disabled={tab === 'MEMBER' && (!team || team.members.length === 0)}
            >
              {t('enter')}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
