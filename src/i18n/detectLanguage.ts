import { DEFAULT_LANGUAGE, languageFromCountry, matchLanguageTag } from './languages';

const STORAGE_KEY = 'apron3d.language';
const IP_CACHE_KEY = 'apron3d.ipLanguage';
const IP_LOOKUP_TIMEOUT_MS = 3500;

export function getStoredLanguage(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeLanguage(code: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // 隐私模式下 localStorage 不可用时忽略 / Ignore when localStorage is unavailable (private mode)
  }
}

/**
 * 同步推断初始语言：用户手动选择 > 浏览器语言 > 默认语言。
 * Synchronous initial guess: manual choice > browser language > default.
 */
export function detectLanguageSync(): string {
  const stored = matchLanguageTag(getStoredLanguage());
  if (stored) return stored;

  const fromNavigator =
    typeof navigator !== 'undefined'
      ? matchLanguageTag(navigator.languages?.[0] ?? navigator.language)
      : null;
  return fromNavigator ?? DEFAULT_LANGUAGE;
}

async function fetchCountryCode(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), IP_LOOKUP_TIMEOUT_MS);
  try {
    const resp = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { country_code?: string; country?: string };
    return data.country_code ?? data.country ?? null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 通过公开 Geo-IP 服务推断访问者所在国家，再映射到界面语言。
 * Infers the visitor's country via a public Geo-IP service and maps it to a language.
 */
export async function detectLanguageByIp(): Promise<string | null> {
  try {
    const cached = window.sessionStorage.getItem(IP_CACHE_KEY);
    if (cached) return cached;
  } catch {
    // sessionStorage 不可用时继续请求 / Continue without cache when sessionStorage is unavailable
  }

  const country =
    (await fetchCountryCode('https://ipwho.is/')) ??
    (await fetchCountryCode('https://ipapi.co/json/'));

  const language = languageFromCountry(country);
  if (language) {
    try {
      window.sessionStorage.setItem(IP_CACHE_KEY, language);
    } catch {
      // 忽略缓存写入失败 / Ignore cache write failures
    }
  }
  return language;
}
