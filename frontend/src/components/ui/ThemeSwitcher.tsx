import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme, type ThemeMode } from '../../context/ThemeContext';
import { useI18n } from '../../context/LanguageContext';

export function ThemeSwitcher() {
  const { mode, setMode } = useTheme();
  const { t } = useI18n();

  const items: Array<{ value: ThemeMode; icon: typeof Sun; title: string }> = [
    { value: 'light', icon: Sun, title: t('themeLight') },
    { value: 'system', icon: Monitor, title: t('themeSystem') },
    { value: 'dark', icon: Moon, title: t('themeDark') },
  ];

  return (
    <div
      className="inline-flex items-center p-0.5 rounded-lg bg-gray-100 border border-gray-200/80"
      role="group"
      aria-label={t('themeLabel')}
    >
      {items.map(({ value, icon: Icon, title }) => {
        const active = mode === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            title={title}
            aria-label={title}
            aria-pressed={active}
            className={`inline-flex items-center justify-center w-6 h-6 rounded-md transition-colors ${
              active
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        );
      })}
    </div>
  );
}
