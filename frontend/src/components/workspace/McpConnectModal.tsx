import React, { useState, useEffect, useCallback } from 'react';
import {
  Plug,
  KeyRound,
  Copy,
  Check,
  Trash2,
  Shield,
  User as UserIcon,
  AlertCircle,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { AuthUser, McpTokenRecord } from '../../types';
import { useI18n } from '../../context/LanguageContext';

interface McpConnectModalProps {
  open: boolean;
  user: AuthUser;
  onClose: () => void;
}

export function McpConnectModal({ open, user, onClose }: McpConnectModalProps) {
  const { t, lang } = useI18n();
  const [tokens, setTokens] = useState<McpTokenRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mcpUrl = `${window.location.origin}/mcp`;

  const loadTokens = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    setError(null);
    try {
      const { tokens: list } = await api.listMcpTokens(user.teamId);
      setTokens(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load MCP tokens');
    } finally {
      setLoading(false);
    }
  }, [open, user.teamId]);

  useEffect(() => {
    if (open) {
      setCreatedToken(null);
      setCopied(false);
      setName('');
      loadTokens();
    }
  }, [open, loadTokens]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const { token, record } = await api.createMcpToken(user.teamId, name.trim() || undefined);
      setCreatedToken(token);
      setTokens((prev) => [record, ...prev]);
      setName('');
      setCopied(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create token');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (tokenId: string) => {
    setRevokingId(tokenId);
    setError(null);
    try {
      await api.revokeMcpToken(user.teamId, tokenId);
      setTokens((prev) => prev.filter((item) => item.id !== tokenId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to revoke token');
    } finally {
      setRevokingId(null);
    }
  };

  const configJson = createdToken
    ? JSON.stringify(
        {
          mcpServers: {
            'oneway-tasks': {
              url: mcpUrl,
              headers: {
                Authorization: `Bearer ${createdToken}`,
              },
            },
          },
        },
        null,
        2
      )
    : '';

  const handleCopyConfig = async () => {
    if (!configJson) return;
    try {
      await navigator.clipboard.writeText(configJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const isLead = user.role === 'LEAD';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('mcpModalTitle')}
      subtitle={t('mcpModalSubtitle')}
      size="lg"
    >
      <div className="space-y-5">
        {/* Role & Endpoint info */}
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-gray-800">
              {isLead ? (
                <Shield className="w-3.5 h-3.5 text-[#2563EB]" />
              ) : (
                <UserIcon className="w-3.5 h-3.5 text-gray-500" />
              )}
              {isLead ? t('teamLead') : user.memberName}
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-700">
              {mcpUrl}
            </span>
          </div>
          <p className="text-gray-600 leading-relaxed">
            {isLead
              ? lang === 'ru'
                ? 'Агент получит права Тимлида: чтение и создание задач/групп/подгрупп, назначение ревьюеров, одобрение PR, обновление объявления и отчёты по команде.'
                : 'Your agent receives Team Lead permissions: manage tasks/groups/subgroups, assign reviewers, approve PRs, update announcements, and inspect team progress.'
              : lang === 'ru'
                ? 'Агент получит ваши права Участника: чтение ТЗ задач и подгрупп, взятие общих задач, перевод статусов, отправка PR задач/подгрупп, ревью назначенных PR и баг-репорты.'
                : 'Your agent receives your Member permissions: read task/subgroup specs, claim common tasks, update statuses, submit task/subgroup PRs, review assigned PRs, and report bugs.'}
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Create new token */}
        <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder={t('mcpTokenNamePlaceholder')}
            className="flex-1 h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
          />
          <Button type="submit" variant="primary" size="sm" loading={creating}>
            <KeyRound className="w-3.5 h-3.5" />
            {t('mcpCreateTokenBtn')}
          </Button>
        </form>

        {/* Freshly created token + ready-to-copy JSON snippet */}
        {createdToken && (
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-900 inline-flex items-center gap-1.5">
                <Plug className="w-3.5 h-3.5 text-emerald-600" />
                {t('mcpConfigHeading')}
              </span>
              <Button variant="secondary" size="sm" onClick={handleCopyConfig}>
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? t('mcpCopied') : t('mcpCopyConfig')}
              </Button>
            </div>
            <p className="text-[11px] text-emerald-800">{t('mcpTokenCreatedNotice')}</p>
            <pre className="p-3 rounded-lg bg-gray-900 text-gray-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {configJson}
            </pre>
          </div>
        )}

        {/* Existing tokens list */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-gray-700">{t('mcpActiveTokensHeading')}</h4>
          {loading ? (
            <div className="h-14 rounded-lg bg-gray-100 animate-pulse" />
          ) : tokens.length === 0 ? (
            <p className="text-xs text-gray-500 py-4 text-center border border-dashed border-gray-200 rounded-lg">
              {t('mcpNoTokens')}
            </p>
          ) : (
            <div className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden">
              {tokens.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900 truncate">{item.name}</span>
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                        {item.prefix}…
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {t('mcpLastUsed')}:{' '}
                      {item.lastUsedAt
                        ? new Date(item.lastUsedAt).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US')
                        : t('mcpNeverUsed')}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={revokingId === item.id}
                    onClick={() => handleRevoke(item.id)}
                    title={t('mcpRevokeBtn')}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-600" />
                    <span className="hidden sm:inline text-red-600">{t('mcpRevokeBtn')}</span>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
