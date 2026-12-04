import { BellRing } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useI18n } from '../../context/LanguageContext';

interface NotificationPromptModalProps {
  open: boolean;
  onEnable: () => void;
  onLater: () => void;
}

export function NotificationPromptModal({
  open,
  onEnable,
  onLater,
}: NotificationPromptModalProps) {
  const { t } = useI18n();

  return (
    <Modal open={open} onClose={onLater} title={t('notifModalTitle')} size="sm">
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/70">
          <div className="w-9 h-9 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4" />
          </div>
          <p className="text-xs text-blue-950 leading-relaxed">{t('notifModalDesc')}</p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <Button variant="secondary" onClick={onLater}>
            {t('later')}
          </Button>
          <Button variant="primary" onClick={onEnable}>
            <BellRing className="w-3.5 h-3.5" />
            {t('notifEnableBtn')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
