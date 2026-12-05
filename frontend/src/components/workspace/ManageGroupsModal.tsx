import React, { useState } from 'react';
import {
  Folder,
  FolderPlus,
  CornerDownRight,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  AlertCircle,
  User as UserIcon,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../api/client';
import type { TaskGroup, TaskSubgroup, WorkspaceMember } from '../../types';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../context/LanguageContext';

interface ManageGroupsModalProps {
  open: boolean;
  teamId: string;
  groups: TaskGroup[];
  members: WorkspaceMember[];
  onClose: () => void;
  onUpdated: () => void;
}

const PRESET_COLORS = [
  '#2563EB',
  '#7C3AED',
  '#059669',
  '#D97706',
  '#DC2626',
  '#0891B2',
  '#DB2777',
  '#4B5563',
];

export function ManageGroupsModal({
  open,
  teamId,
  groups,
  members,
  onClose,
  onUpdated,
}: ManageGroupsModalProps) {
  const { showToast } = useToast();
  const { t } = useI18n();

  // New group draft
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupColor, setNewGroupColor] = useState(PRESET_COLORS[0]);
  const [newGroupAssignee, setNewGroupAssignee] = useState<string>('');
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Edit group state
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupColor, setEditGroupColor] = useState(PRESET_COLORS[0]);
  const [editGroupAssignee, setEditGroupAssignee] = useState<string>('');

  // New subgroup draft per group
  const [addingSubgroupFor, setAddingSubgroupFor] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');
  const [newSubAssignee, setNewSubAssignee] = useState<string>('');

  // Edit subgroup state
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editSubName, setEditSubName] = useState('');
  const [editSubAssignee, setEditSubAssignee] = useState<string>('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setError(null);
    setCreatingGroup(true);
    try {
      await api.createGroup(teamId, {
        name: newGroupName.trim(),
        color: newGroupColor,
        assigneeId: newGroupAssignee || null,
      });
      setNewGroupName('');
      setNewGroupAssignee('');
      showToast(t('groupCreatedToast'), 'success');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setCreatingGroup(false);
    }
  };

  const startEditGroup = (group: TaskGroup) => {
    setEditingGroupId(group.id);
    setEditGroupName(group.name);
    setEditGroupColor(group.color);
    setEditGroupAssignee(group.assigneeId ?? '');
    setError(null);
  };

  const handleSaveGroup = async (groupId: string) => {
    if (!editGroupName.trim()) return;
    setError(null);
    setBusyId(groupId);
    try {
      await api.updateGroup(teamId, groupId, {
        name: editGroupName.trim(),
        color: editGroupColor,
        assigneeId: editGroupAssignee || null,
      });
      setEditingGroupId(null);
      showToast(t('groupUpdatedToast'), 'success');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteGroup = async (group: TaskGroup) => {
    if (!window.confirm(`${t('delete')} «${group.name}»?`)) return;
    setError(null);
    setBusyId(group.id);
    try {
      await api.deleteGroup(teamId, group.id);
      if (editingGroupId === group.id) setEditingGroupId(null);
      showToast(t('groupDeletedToast'), 'info');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateSubgroup = async (groupId: string) => {
    if (!newSubName.trim()) return;
    setError(null);
    setBusyId(`new-sub-${groupId}`);
    try {
      await api.createSubgroup(teamId, groupId, {
        name: newSubName.trim(),
        assigneeId: newSubAssignee || null,
      });
      setNewSubName('');
      setNewSubAssignee('');
      setAddingSubgroupFor(null);
      showToast(t('subgroupCreatedToast'), 'success');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusyId(null);
    }
  };

  const startEditSubgroup = (sg: TaskSubgroup) => {
    setEditingSubId(sg.id);
    setEditSubName(sg.name);
    setEditSubAssignee(sg.assigneeId ?? '');
    setError(null);
  };

  const handleSaveSubgroup = async (subgroupId: string) => {
    if (!editSubName.trim()) return;
    setError(null);
    setBusyId(subgroupId);
    try {
      await api.updateSubgroup(teamId, subgroupId, {
        name: editSubName.trim(),
        assigneeId: editSubAssignee || null,
      });
      setEditingSubId(null);
      showToast(t('subgroupUpdatedToast'), 'success');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSubgroup = async (sg: TaskSubgroup) => {
    if (!window.confirm(`${t('delete')} «${sg.name}»?`)) return;
    setError(null);
    setBusyId(sg.id);
    try {
      await api.deleteSubgroup(teamId, sg.id);
      if (editingSubId === sg.id) setEditingSubId(null);
      showToast(t('subgroupDeletedToast'), 'info');
      onUpdated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusyId(null);
    }
  };

  const renderAssigneeSelect = (
    value: string,
    onChange: (val: string) => void,
    emptyLabel: string
  ) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-w-0 h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
    >
      <option value="">{emptyLabel}</option>
      <option value="__LEAD__">{t('teamLead')}</option>
      {members.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('manageGroupsTitle')}
      subtitle={t('manageGroupsSubtitle')}
      size="lg"
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Existing groups & subgroups */}
        {groups.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed border-gray-200 text-center text-xs text-gray-500">
            {t('noGroupsYet')}
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => {
              const isEditingGroup = editingGroupId === group.id;
              return (
                <div
                  key={group.id}
                  className="border border-gray-200 rounded-xl bg-white overflow-hidden"
                >
                  {/* Group header */}
                  <div className="px-3.5 py-2.5 bg-gray-50/70 border-b border-gray-100">
                    {isEditingGroup ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,180px)_auto] gap-2 items-center">
                          <input
                            type="text"
                            value={editGroupName}
                            maxLength={60}
                            autoFocus
                            onChange={(e) => setEditGroupName(e.target.value)}
                            className="min-w-0 w-full h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                          />
                          {renderAssigneeSelect(
                            editGroupAssignee,
                            setEditGroupAssignee,
                            t('groupScopeCommon')
                          )}
                          <div className="flex items-center gap-1">
                            <Button
                              variant="primary"
                              size="sm"
                              loading={busyId === group.id}
                              onClick={() => handleSaveGroup(group.id)}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditingGroupId(null)}
                            >
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {PRESET_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setEditGroupColor(c)}
                              className={`w-4 h-4 rounded-full ${
                                editGroupColor.toLowerCase() === c.toLowerCase()
                                  ? 'ring-2 ring-offset-1 ring-gray-900 scale-110'
                                  : ''
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Folder
                            className="w-4 h-4 shrink-0"
                            style={{ color: group.color }}
                          />
                          <span className="text-sm font-semibold text-gray-900 truncate">
                            {group.name}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-gray-100 text-gray-600">
                            <UserIcon className="w-3 h-3 text-gray-400" />
                            {group.assignee ? group.assignee.name : t('groupScopeCommon')}
                          </span>
                          <span className="font-mono text-[11px] text-gray-400">
                            ({group.tasksCount})
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setAddingSubgroupFor(
                                addingSubgroupFor === group.id ? null : group.id
                              );
                              setNewSubName('');
                              setNewSubAssignee('');
                            }}
                            title={t('addSubgroup')}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">{t('addSubgroup')}</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => startEditGroup(group)}
                            title={t('edit')}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            loading={busyId === group.id}
                            onClick={() => handleDeleteGroup(group)}
                            className="text-gray-400 hover:text-red-600 hover:bg-red-50"
                            title={t('delete')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Subgroups list */}
                  <div className="divide-y divide-gray-100">
                    {group.subgroups.map((sg) => {
                      const isEditingSub = editingSubId === sg.id;
                      return (
                        <div key={sg.id} className="px-3.5 py-2 pl-7">
                          {isEditingSub ? (
                            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,180px)_auto] gap-2 items-center">
                              <input
                                type="text"
                                value={editSubName}
                                maxLength={60}
                                autoFocus
                                onChange={(e) => setEditSubName(e.target.value)}
                                className="min-w-0 w-full h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                              />
                              {renderAssigneeSelect(
                                editSubAssignee,
                                setEditSubAssignee,
                                t('subgroupScopeInherit')
                              )}
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="primary"
                                  size="sm"
                                  loading={busyId === sg.id}
                                  onClick={() => handleSaveSubgroup(sg.id)}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setEditingSubId(null)}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <CornerDownRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                <span className="text-xs font-medium text-gray-800 truncate">
                                  {sg.name}
                                </span>
                                {sg.assignee && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] bg-blue-50 text-[#2563EB]">
                                    <UserIcon className="w-2.5 h-2.5" />
                                    {sg.assignee.name}
                                  </span>
                                )}
                                <span className="font-mono text-[11px] text-gray-400">
                                  ({sg.tasksCount})
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => startEditSubgroup(sg)}
                                  title={t('edit')}
                                >
                                  <Pencil className="w-3 h-3" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  loading={busyId === sg.id}
                                  onClick={() => handleDeleteSubgroup(sg)}
                                  className="text-gray-400 hover:text-red-600 hover:bg-red-50"
                                  title={t('delete')}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Add subgroup inline form */}
                    {addingSubgroupFor === group.id && (
                      <div className="px-3.5 py-2.5 pl-7 bg-blue-50/30">
                        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,180px)_auto] gap-2 items-center">
                          <input
                            type="text"
                            autoFocus
                            maxLength={60}
                            value={newSubName}
                            onChange={(e) => setNewSubName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleCreateSubgroup(group.id);
                              }
                            }}
                            placeholder={t('subgroupNamePlaceholder')}
                            className="min-w-0 w-full h-8 px-2.5 rounded-md border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
                          />
                          {renderAssigneeSelect(
                            newSubAssignee,
                            setNewSubAssignee,
                            t('subgroupScopeInherit')
                          )}
                          <Button
                            variant="primary"
                            size="sm"
                            loading={busyId === `new-sub-${group.id}`}
                            onClick={() => handleCreateSubgroup(group.id)}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {t('add')}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Create new group form */}
        <form
          onSubmit={handleCreateGroup}
          className="pt-3 border-t border-gray-100 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,180px)_auto] gap-2">
            <input
              type="text"
              required
              maxLength={60}
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder={t('groupNamePlaceholder')}
              className="min-w-0 w-full h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:border-[#2563EB] focus:outline-none"
            />
            <select
              value={newGroupAssignee}
              onChange={(e) => setNewGroupAssignee(e.target.value)}
              className="min-w-0 h-9 px-2.5 rounded-lg border border-gray-200 text-xs bg-white focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">{t('groupScopeCommon')}</option>
              <option value="__LEAD__">{t('teamLead')}</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <Button type="submit" variant="primary" size="md" loading={creatingGroup}>
              <FolderPlus className="w-4 h-4" />
              {t('add')}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-gray-500 mr-1">{t('colorLabel')}</span>
            {PRESET_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setNewGroupColor(color)}
                className={`w-5 h-5 rounded-full transition-transform ${
                  newGroupColor === color
                    ? 'ring-2 ring-offset-1 ring-gray-900 scale-110'
                    : ''
                }`}
                style={{ backgroundColor: color }}
                aria-label={color}
              />
            ))}
          </div>
        </form>
      </div>
    </Modal>
  );
}
