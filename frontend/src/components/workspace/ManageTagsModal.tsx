import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Check, X, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { Tag } from '../../types';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../context/LanguageContext';

interface ManageTagsModalProps {
  open: boolean;
  teamId: string;
  tags: Tag[];
  onClose: () => void;
  onUpdated: () => void;
}

const PRESET_COLORS = [
  '#2563EB',
  '#DC2626',
  '#059669',
  '#7C3AED',
  '#D97706',
  '#0891B2',
  '#DB2777',
  '#4B5563',
];

export function ManageTagsModal({
  open,
  teamId,
  tags,
  onClose,
  onUpdated,
}: ManageTagsModalProps) {
  const { showToast } = useToast();
  const { t } = useI18n();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(PRESET_COLORS[0]);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(PRESET_COLORS[0]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startEdit = (tag: Tag) => {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color);
    setError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setError(null);
    setCreating(true);
    try {
      await api.createTag(teamId, { name: newName.trim(), color: newColor });
      setNewName('');
      showToast(t('tagCreatedToast'), 'success');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (tagId: string) => {
    if (!editName.trim()) return;
    setError(null);
    setSavingId(tagId);
    try {
      await api.updateTag(teamId, tagId, { name: editName.trim(), color: editColor });
      setEditingId(null);
      showToast(t('tagUpdatedToast'), 'success');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (tag: Tag) => {
    if (!window.confirm(`${t('delete')} «${tag.name}»?`)) return;
    setError(null);
    setDeletingId(tag.id);
    try {
      await api.deleteTag(teamId, tag.id);
      if (editingId === tag.id) setEditingId(null);
      showToast(t('tagDeletedToast'), 'info');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('manageTagsTitle')}
      subtitle={t('manageTagsSubtitle')}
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
          {tags.length === 0 ? (
            <p className="p-4 text-xs text-gray-500 text-center">{t('noTagsYet')}</p>
          ) : (
            tags.map((tag) => {
              const isEditing = editingId === tag.id;
              return (
                <div key={tag.id} className="px-3.5 py-2.5 bg-white space-y-2">
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editName}
                          maxLength={30}
                          autoFocus
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveEdit(tag.id);
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          className="min-w-0 flex-1 h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                        />
                        <Button
                          variant="primary"
                          size="sm"
                          loading={savingId === tag.id}
                          onClick={() => handleSaveEdit(tag.id)}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {t('save')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingId(null)}
                          aria-label={t('cancel')}
                        >
                          <X className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {PRESET_COLORS.map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setEditColor(color)}
                            className={`w-5 h-5 rounded-full transition-transform ${
                              editColor.toLowerCase() === color.toLowerCase()
                                ? 'ring-2 ring-offset-1 ring-gray-900 scale-110'
                                : ''
                            }`}
                            style={{ backgroundColor: color }}
                            aria-label={color}
                          />
                        ))}
                        <input
                          type="color"
                          value={editColor}
                          onChange={(e) => setEditColor(e.target.value)}
                          className="w-6 h-6 p-0 border-0 rounded cursor-pointer bg-transparent"
                          title={t('colorLabel')}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium border"
                        style={{
                          backgroundColor: `${tag.color}14`,
                          borderColor: `${tag.color}35`,
                          color: tag.color,
                        }}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: tag.color }}
                        />
                        {tag.name}
                      </span>

                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => startEdit(tag)}
                          title={t('edit')}
                          aria-label={t('edit')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={deletingId === tag.id}
                          onClick={() => handleDelete(tag)}
                          className="text-gray-400 hover:text-red-600 hover:bg-red-50"
                          title={t('delete')}
                          aria-label={t('delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Add new tag form */}
        <form onSubmit={handleCreate} className="space-y-2.5 pt-1 border-t border-gray-100">
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input
              type="text"
              required
              maxLength={30}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('tagNamePlaceholder')}
              className="min-w-0 w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
            />
            <Button type="submit" variant="primary" size="md" loading={creating}>
              <Plus className="w-4 h-4" />
              {t('add')}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-gray-500 mr-1">{t('colorLabel')}</span>
            {PRESET_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setNewColor(color)}
                className={`w-5 h-5 rounded-full transition-transform ${
                  newColor.toLowerCase() === color.toLowerCase()
                    ? 'ring-2 ring-offset-1 ring-gray-900 scale-110'
                    : ''
                }`}
                style={{ backgroundColor: color }}
                aria-label={color}
              />
            ))}
            <input
              type="color"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              className="w-6 h-6 p-0 border-0 rounded cursor-pointer bg-transparent"
              title={t('colorLabel')}
            />
          </div>
        </form>
      </div>
    </Modal>
  );
}
