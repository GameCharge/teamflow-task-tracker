import React, { useState, useEffect, useRef } from 'react';
import { Bug, AlertCircle, ImagePlus, X, Loader2 } from 'lucide-react';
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
  const [attachments, setAttachments] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTitle('');
      setTagId('');
      setStepsToReproduce('');
      setDescription('');
      setAttachments([]);
      setUploading(false);
      setDragOver(false);
      setError(null);
    }
  }, [open]);

  const handleFilesUpload = async (fileList: File[]) => {
    const imageFiles = fileList.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    const remaining = 5 - attachments.length;
    if (remaining <= 0) {
      showToast('Максимум 5 изображений', 'info');
      return;
    }

    const batch = imageFiles.slice(0, remaining);
    setError(null);
    setUploading(true);
    try {
      const { urls } = await api.uploadBugImages(teamId, batch);
      setAttachments((prev) => [...prev, ...urls].slice(0, 5));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const pastedFiles = items
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f));

    if (pastedFiles.length > 0) {
      e.preventDefault();
      void handleFilesUpload(pastedFiles);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const droppedFiles = Array.from(e.dataTransfer?.files ?? []);
    void handleFilesUpload(droppedFiles);
  };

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
        attachments,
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
      <form onSubmit={handleSubmit} onPaste={handlePaste} className="space-y-4">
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
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('bugDescPlaceholder')}
            className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none resize-none"
          />
        </div>

        {/* Image attachments: Drag & Drop, File Picker, Clipboard Paste */}
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1.5">
            {t('bugAttachmentsLabel')} ({attachments.length}/5)
          </label>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
              dragOver
                ? 'border-[#2563EB] bg-blue-50/70'
                : 'border-gray-300 bg-gray-50/60 hover:bg-gray-100/70'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                void handleFilesUpload(files);
                e.target.value = '';
              }}
            />
            {uploading ? (
              <div className="inline-flex items-center gap-2 text-xs text-[#2563EB] font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t('bugUploading')}</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1 text-gray-500">
                <ImagePlus className="w-5 h-5 text-gray-400" />
                <span className="text-xs">{t('bugDropHint')}</span>
              </div>
            )}
          </div>

          {attachments.length > 0 && (
            <div className="mt-2.5 grid grid-cols-3 sm:grid-cols-5 gap-2">
              {attachments.map((url) => (
                <div
                  key={url}
                  className="relative group aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-100"
                >
                  <img src={url} alt="attachment" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((item) => item !== url))
                    }
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-gray-900/75 text-white flex items-center justify-center opacity-90 hover:bg-red-600"
                    aria-label={t('delete')}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <Button variant="secondary" onClick={onClose} disabled={loading || uploading}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={loading} disabled={uploading}>
            <Bug className="w-3.5 h-3.5" />
            {t('bugSubmitBtn')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
