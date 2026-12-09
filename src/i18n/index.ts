import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DEFAULT_LANGUAGE, FALLBACK_LANGUAGE, SUPPORTED_LANGUAGE_CODES } from './languages';
import { detectLanguageByIp, detectLanguageSync, getStoredLanguage } from './detectLanguage';
import de from './locales/de.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import ja from './locales/ja.json';
import ko from './locales/ko.json';
import zhCN from './locales/zh-CN.json';
import zhTW from './locales/zh-TW.json';

const resources = {
  'zh-CN': { translation: zhCN },
  'zh-TW': { translation: zhTW },
  en: { translation: en },
  ja: { translation: ja },
  ko: { translation: ko },
  es: { translation: es },
  fr: { translation: fr },
  de: { translation: de },
};

void i18n.use(initReactI18next).init({
  resources,
  lng: detectLanguageSync(),
  fallbackLng: [FALLBACK_LANGUAGE, DEFAULT_LANGUAGE],
  supportedLngs: SUPPORTED_LANGUAGE_CODES,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

function applyDocumentLanguage(language: string): void {
  document.documentElement.lang = language;
  document.title = i18n.t('meta.title');
  const description = document.querySelector('meta[name="description"]');
  if (description) {
    description.setAttribute('content', i18n.t('meta.description'));
  }
}

i18n.on('languageChanged', applyDocumentLanguage);
applyDocumentLanguage(i18n.language);

// 用户未手动选择语言时，按访问 IP 所在国家自动切换
// When the visitor has not chosen a language manually, switch by Geo-IP country
if (!getStoredLanguage()) {
  void detectLanguageByIp().then((language) => {
    if (language && language !== i18n.language) {
      void i18n.changeLanguage(language);
    }
  });
}

export default i18n;
