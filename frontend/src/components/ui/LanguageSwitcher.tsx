import { useI18n } from '../../context/LanguageContext';

export function LanguageSwitcher() {
  const { lang, setLang } = useI18n();

  return (
    <div
      className="inline-flex items-center p-0.5 rounded-lg bg-gray-100 border border-gray-200/80 text-[11px] font-medium"
      role="group"
      aria-label="Language"
    >
      <button
        type="button"
        onClick={() => setLang('ru')}
        className={`px-2 py-1 rounded-md transition-colors ${
          lang === 'ru'
            ? 'bg-white text-gray-900 shadow-xs'
            : 'text-gray-500 hover:text-gray-900'
        }`}
      >
        RU
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`px-2 py-1 rounded-md transition-colors ${
          lang === 'en'
            ? 'bg-white text-gray-900 shadow-xs'
            : 'text-gray-500 hover:text-gray-900'
        }`}
      >
        EN
      </button>
    </div>
  );
}
