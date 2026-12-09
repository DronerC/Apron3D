export interface LanguageOption {
  code: string;
  /** 下拉菜单中显示的原生语言名 / Native language name shown in the dropdown */
  label: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'zh-CN', label: '简体中文' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
];

export const DEFAULT_LANGUAGE = 'en';
export const FALLBACK_LANGUAGE = 'en';

export const SUPPORTED_LANGUAGE_CODES = SUPPORTED_LANGUAGES.map((lang) => lang.code);

const SPANISH_SPEAKING_COUNTRIES = new Set([
  'AR', 'BO', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'ES', 'GT', 'HN', 'MX', 'NI', 'PA', 'PE',
  'PR', 'PY', 'SV', 'UY', 'VE',
]);

const FRENCH_SPEAKING_COUNTRIES = new Set(['BE', 'FR', 'MC', 'SN', 'CI']);
const GERMAN_SPEAKING_COUNTRIES = new Set(['AT', 'CH', 'DE', 'LI', 'LU']);
const TRADITIONAL_CHINESE_COUNTRIES = new Set(['HK', 'MO', 'TW']);

export function isSupportedLanguage(code: string | null | undefined): boolean {
  return Boolean(code) && SUPPORTED_LANGUAGE_CODES.includes(code as string);
}

/**
 * 将浏览器语言标签（如 zh-Hant-TW、en-GB）映射到受支持的语言代码。
 * Maps a BCP-47 language tag to one of the supported language codes.
 */
export function matchLanguageTag(tag: string | null | undefined): string | null {
  if (!tag) return null;
  const normalized = tag.trim().toLowerCase().replace(/_/g, '-');
  if (!normalized) return null;

  const exact = SUPPORTED_LANGUAGE_CODES.find((code) => code.toLowerCase() === normalized);
  if (exact) return exact;

  const [base, ...rest] = normalized.split('-');
  const region = rest.find((part) => part.length === 2);

  if (base === 'zh') {
    const traditional = rest.includes('hant') || (region && TRADITIONAL_CHINESE_COUNTRIES.has(region.toUpperCase()));
    return traditional ? 'zh-TW' : 'zh-CN';
  }

  const baseMatch = SUPPORTED_LANGUAGE_CODES.find((code) => code.toLowerCase() === base);
  return baseMatch ?? null;
}

/**
 * 将 Geo-IP 返回的国家代码映射到界面语言。
 * Maps a Geo-IP country code to an interface language.
 */
export function languageFromCountry(countryCode: string | null | undefined): string | null {
  if (!countryCode) return null;
  const country = countryCode.trim().toUpperCase();
  if (!country) return null;

  if (country === 'CN' || country === 'SG') return 'zh-CN';
  if (TRADITIONAL_CHINESE_COUNTRIES.has(country)) return 'zh-TW';
  if (country === 'JP') return 'ja';
  if (country === 'KR') return 'ko';
  if (SPANISH_SPEAKING_COUNTRIES.has(country)) return 'es';
  if (FRENCH_SPEAKING_COUNTRIES.has(country)) return 'fr';
  if (GERMAN_SPEAKING_COUNTRIES.has(country)) return 'de';
  return 'en';
}
