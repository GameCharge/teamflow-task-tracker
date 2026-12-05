import React, { useState, useEffect } from 'react';
import { Megaphone, Pencil, X, Check } from 'lucide-react';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../context/LanguageContext';

interface TeamAnnouncementBannerProps {
  teamId: string;
  announcement: string | null;
  isLead: boolean;
  onUpdated: (next: string | null) => void;
}

export function TeamAnnouncementBanner({
  teamId,
  announcement,
  isLead,
  onUpdated,
}: TeamAnnouncementBannerProps) {
  const { showToast } = useToast();
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(announcement ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) {
      setDraft(announcement ?? '');
    }
  }, [announcement, editing]);

  if (!announcement && !isLead) {
    return null;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleaned = draft.trim() || null;
      const res = await api.updateAnnouncement(teamId, cleaned);
      onUpdated(res.announcement);
      setEditing(false);
      showToast(
        res.announcement ? t('announcementSavedToast') : t('announcementClearedToast'),
        'success'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      await api.updateAnnouncement(teamId, null);
      onUpdated(null);
      setDraft('');
      setEditing(false);
      showToast(t('announcementClearedToast'), 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <form
        onSubmit={handleSave}
        className="bg-white border border-blue-200 rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 shadow-xs"
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Megaphone className="w-4 h-4 text-[#2563EB] shrink-0" />
          <input
            type="text"
            autoFocus
            maxLength={500}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('announcementPlaceholder')}
            className="min-w-0 flex-1 h-8 px-2.5 rounded-lg border border-gray-200 text-xs sm:text-sm bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <div className="flex items-center justify-end gap-1.5 shrink-0">
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            <Check className="w-3.5 h-3.5" />
            {t('announcementPublish')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setEditing(false);
              setDraft(announcement ?? '');
            }}
            disabled={saving}
          >
            {t('cancel')}
          </Button>
        </div>
      </form>
    );
  }

  if (!announcement) {
    return (
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-gray-500 hover:text-[#2563EB] hover:bg-blue-50/60 border border-dashed border-gray-300/80 transition-colors"
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>{t('announcementAddBtn')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl px-3.5 py-2.5 flex items-start sm:items-center justify-between gap-3">
      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
        <Megaphone className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5 sm:mt-0" />
        <p className="text-xs sm:text-sm text-blue-950 leading-snug whitespace-pre-wrap break-words">
          {announcement}
        </p>
      </div>

      {isLead && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setEditing(true)}
            disabled={saving}
            className="p-1.5 rounded-md text-blue-700 hover:bg-blue-100/80 transition-colors"
            title={t('edit')}
            aria-label={t('edit')}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={saving}
            className="p-1.5 rounded-md text-blue-700 hover:bg-red-50 hover:text-red-600 transition-colors"
            title={t('announcementClear')}
            aria-label={t('announcementClear')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
