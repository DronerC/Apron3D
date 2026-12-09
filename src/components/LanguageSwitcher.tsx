import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from '../i18n/languages';
import { storeLanguage } from '../i18n/detectLanguage';

export const LanguageSwitcher: React.FC = () => {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const current =
    SUPPORTED_LANGUAGES.find((lang) => lang.code === i18n.resolvedLanguage) ??
    SUPPORTED_LANGUAGES.find((lang) => lang.code === i18n.language) ??
    SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (code: string) => {
    storeLanguage(code);
    void i18n.changeLanguage(code);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('languageSwitcher.label')}
        className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-600 hover:text-[#111318] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
      >
        <Globe className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline whitespace-nowrap">{current.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={t('languageSwitcher.label')}
          className="absolute right-0 mt-1.5 w-44 py-1 rounded-xl bg-white border border-slate-200 shadow-lg z-50"
        >
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isCurrent = lang.code === current.code;
            return (
              <li key={lang.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isCurrent}
                  onClick={() => handleSelect(lang.code)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-100 transition-colors cursor-pointer ${
                    isCurrent ? 'font-semibold text-[#111318]' : 'text-slate-600'
                  }`}
                >
                  <span className="whitespace-nowrap">{lang.label}</span>
                  {isCurrent && <Check className="w-4 h-4 shrink-0 text-[#111318]" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
