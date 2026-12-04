import { useEffect, useRef } from 'react';
import {
  Bold,
  Italic,
  Code,
  FileCode2,
  Heading2,
  ListChecks,
  List,
  Quote,
  Link2,
  Tag as TagIcon,
  Check,
} from 'lucide-react';
import type { Tag } from '../../types';
import { useI18n } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';

export type MarkdownAction =
  | 'bold'
  | 'italic'
  | 'inlineCode'
  | 'codeBlock'
  | 'heading'
  | 'checklist'
  | 'bulletList'
  | 'quote'
  | 'link';

interface MarkdownContextMenuProps {
  position: { x: number; y: number } | null;
  tags: Tag[];
  selectedTagIds: string[];
  onAction: (action: MarkdownAction) => void;
  onToggleTag: (tagId: string) => void;
  onClose: () => void;
}

const formatItems: Array<{
  action: MarkdownAction;
  labelKey: TranslationKey;
  hint: string;
  icon: typeof Bold;
}> = [
  { action: 'bold', labelKey: 'ctxBold', hint: '**text**', icon: Bold },
  { action: 'italic', labelKey: 'ctxItalic', hint: '*text*', icon: Italic },
  { action: 'heading', labelKey: 'ctxHeading', hint: '## ', icon: Heading2 },
  { action: 'checklist', labelKey: 'ctxChecklist', hint: '- [ ] ', icon: ListChecks },
  { action: 'bulletList', labelKey: 'ctxBulletList', hint: '- ', icon: List },
  { action: 'inlineCode', labelKey: 'ctxInlineCode', hint: '`code`', icon: Code },
  { action: 'codeBlock', labelKey: 'ctxCodeBlock', hint: '```', icon: FileCode2 },
  { action: 'quote', labelKey: 'ctxQuote', hint: '> ', icon: Quote },
  { action: 'link', labelKey: 'ctxLink', hint: '[](url)', icon: Link2 },
];

export function MarkdownContextMenu({
  position,
  tags,
  selectedTagIds,
  onAction,
  onToggleTag,
  onClose,
}: MarkdownContextMenuProps) {
  const { t } = useI18n();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!position) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [position, onClose]);

  if (!position) return null;

  // Keep menu inside viewport bounds
  const menuWidth = 248;
  const menuHeight = 390;
  const left = Math.min(position.x, Math.max(8, window.innerWidth - menuWidth - 12));
  const top = Math.min(position.y, Math.max(8, window.innerHeight - menuHeight - 12));

  return (
    <div
      ref={menuRef}
      style={{ left, top, width: menuWidth }}
      className="fixed z-[90] bg-white border border-gray-200 rounded-xl shadow-xl py-1.5 text-xs animate-modal"
      role="menu"
    >
      <div className="px-3 py-1 text-[10px] font-medium text-gray-400">
        {t('ctxFormatting')}
      </div>
      <div className="px-1">
        {formatItems.map(({ action, labelKey, hint, icon: Icon }) => (
          <button
            key={action}
            type="button"
            onClick={() => {
              onAction(action);
              onClose();
            }}
            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-gray-700 hover:bg-gray-100 hover:text-gray-900 transition-colors"
            role="menuitem"
          >
            <span className="inline-flex items-center gap-2">
              <Icon className="w-3.5 h-3.5 text-gray-500" />
              <span>{t(labelKey)}</span>
            </span>
            <span className="font-mono text-[10px] text-gray-400">{hint}</span>
          </button>
        ))}
      </div>

      {tags.length > 0 && (
        <>
          <div className="my-1.5 border-t border-gray-100" />
          <div className="px-3 py-1 flex items-center gap-1.5 text-[10px] font-medium text-gray-400">
            <TagIcon className="w-3 h-3" />
            <span>
              {t('ctxTaskTags')} ({selectedTagIds.length}/3)
            </span>
          </div>
          <div className="px-2.5 pb-1.5 flex flex-wrap gap-1">
            {tags.map((tag) => {
              const active = selectedTagIds.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => onToggleTag(tag.id)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors"
                  style={{
                    backgroundColor: active ? `${tag.color}18` : '#FFFFFF',
                    borderColor: active ? tag.color : '#E5E7EB',
                    color: active ? tag.color : '#4B5563',
                  }}
                >
                  {active ? (
                    <Check className="w-2.5 h-2.5" />
                  ) : (
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: tag.color }}
                    />
                  )}
                  {tag.name}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
