import { useEffect, useState, useCallback } from 'react';
import { Plus, RefreshCw, ArrowLeft } from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { TeamSummary } from '../types';
import { Button } from '../components/ui/Button';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import { ThemeSwitcher } from '../components/ui/ThemeSwitcher';
import { TeamCard } from '../components/teams/TeamCard';
import { CreateTeamModal } from '../components/teams/CreateTeamModal';
import { AuthTeamModal } from '../components/teams/AuthTeamModal';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/LanguageContext';

export function TeamSelectPage() {
  const { user, isAddingTeam, cancelAddTeam } = useAuth();
  const { t } = useI18n();
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<TeamSummary | null>(null);

  const fetchTeams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { teams: list } = await api.listTeams();
      setTeams(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load teams');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTeams();
  }, [fetchTeams]);

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      <header className="border-b border-gray-200/80 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="OneWay Tasks"
              className="w-7 h-7 rounded-lg shadow-xs object-cover"
            />
            <span className="text-sm font-semibold text-gray-900 tracking-tight">
              OneWay Tasks
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <LanguageSwitcher />
            {isAddingTeam && user && (
              <Button variant="secondary" size="sm" onClick={cancelAddTeam}>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {t('backToTeam')} «{user.teamName}»
                </span>
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('createTeam')}</span>
              <span className="sm:hidden">{t('add')}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="mb-7">
          <h1 className="text-xl sm:text-2xl font-semibold text-gray-900 tracking-tight">
            {t('selectTeamTitle')}
          </h1>
          <p className="text-sm text-gray-500 mt-1">{t('selectTeamSubtitle')}</p>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-xl bg-white border border-gray-200 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="bg-white border border-red-200 rounded-xl p-6 text-center">
            <p className="text-sm text-red-700 mb-3">{error}</p>
            <Button variant="secondary" size="sm" onClick={fetchTeams}>
              <RefreshCw className="w-3.5 h-3.5" />
              {t('retry')}
            </Button>
          </div>
        ) : teams.length === 0 ? (
          <div className="bg-white border border-gray-200 border-dashed rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-gray-900">{t('noTeamsYet')}</p>
            <p className="text-xs text-gray-500 mt-1 mb-4">{t('noTeamsDesc')}</p>
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              {t('createTeam')}
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {teams.map((team) => (
              <TeamCard key={team.id} team={team} onSelect={setSelectedTeam} />
            ))}
          </div>
        )}
      </main>

      <CreateTeamModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(team) => setTeams((prev) => [team, ...prev])}
      />

      <AuthTeamModal team={selectedTeam} onClose={() => setSelectedTeam(null)} />
    </div>
  );
}
