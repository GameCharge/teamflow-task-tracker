import React, { useState, useEffect } from 'react';
import { Bug, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { BugReport, Tag } from '../../types';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../context/LanguageContext';

interface BugReportFormModalProps {
  open: boolean;
  teamId: string;
  tags: Tag[];
  onClose: () => void;
  onCreated: (bug: BugReport) => void;
}

export function BugReportFormModal({
  open,
  teamId,
  tags,
  onClose,
  onCreated,
}: BugReportFormModalProps) {
  const { showToast } = useToast();
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const [tagId, setTagId] = useState<string>('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle('');
      setTagId('');
      setStepsToReproduce('');
      setDescription('');
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { bug } = await api.createBugReport(teamId, {
        title: title.trim(),
        description: description.trim(),
        stepsToReproduce: stepsToReproduce.trim(),
        tagId: tagId || null,
      });
      showToast(t('bugCreatedToast'), 'success');
      onCreated(bug);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('bugFormTitle')}
      subtitle={t('bugFormSubtitle')}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            {t('bugTitleLabel')}
          </label>
          <input
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('bugTitlePlaceholder')}
            className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            {t('bugTagLabel')}
          </label>
          <select
            value={tagId}
            onChange={(e) => setTagId(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
          >
            <option value="">{t('bugTagJustBug')}</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            {t('bugStepsLabel')}
          </label>
          <textarea
            rows={3}
            value={stepsToReproduce}
            onChange={(e) => setStepsToReproduce(e.target.value)}
            placeholder={t('bugStepsPlaceholder')}
            className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none resize-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            {t('bugDescLabel')}
          </label>
          <textarea
            required
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('bugDescPlaceholder')}
            className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={loading}>
            <Bug className="w-3.5 h-3.5" />
            {t('bugSubmitBtn')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
