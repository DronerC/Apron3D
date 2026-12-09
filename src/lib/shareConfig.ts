import type { SignConfig } from '../types/sign';
import { DEFAULT_SIGN_CONFIG } from './geoFormat';

/**
 * Encodes the current SignConfig into a compact, serverless shareable URL.
 * Allows mobile-to-PC transfer on pure static Cloudflare Pages hosting without any backend database.
 */
export function buildShareableConfigUrl(config: SignConfig, autoOpenExport = true): string {
  const payload = {
    s: config.standId,
    i: config.icaoCode,
    u: config.subLabel,
    la: Number(config.latitude.toFixed(5)),
    lo: Number(config.longitude.toFixed(5)),
    h: Math.round(config.headingDeg),
    hr: config.headingRef,
    md: config.magneticDeclination,
    el: config.elevationMeters,
    cf: config.coordFormat,
    ly: config.layout,
    pm: config.printMode,
    cs: config.colorScheme,
    w: config.widthMm,
    ht: config.heightMm,
    bt: config.baseThicknessMm,
    lh: config.legendHeightMm,
    cr: config.cornerRadiusMm,
    sl: config.layerHeightMm,
    mt: config.mounting,
    ar: config.showHeadingArrow ? 1 : 0,
    ac: config.showAircraftGlyph ? 1 : 0,
    bd: config.showBorderFrame ? 1 : 0,
  };

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('cfg', b64);
  if (autoOpenExport) {
    url.searchParams.set('export', '1');
  }
  return url.toString();
}

/**
 * Parses a SignConfig from the current browser URL query string if present.
 */
export function parseConfigFromUrl(): { config: SignConfig; autoOpenExport: boolean } | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const b64 = params.get('cfg');
    if (!b64) return null;

    const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const p = JSON.parse(json) as Record<string, unknown>;

    const config: SignConfig = {
      ...DEFAULT_SIGN_CONFIG,
      standId: typeof p.s === 'string' ? p.s : DEFAULT_SIGN_CONFIG.standId,
      icaoCode: typeof p.i === 'string' ? p.i : DEFAULT_SIGN_CONFIG.icaoCode,
      subLabel: typeof p.u === 'string' ? p.u : DEFAULT_SIGN_CONFIG.subLabel,
      latitude: typeof p.la === 'number' ? p.la : DEFAULT_SIGN_CONFIG.latitude,
      longitude: typeof p.lo === 'number' ? p.lo : DEFAULT_SIGN_CONFIG.longitude,
      headingDeg: typeof p.h === 'number' ? p.h : DEFAULT_SIGN_CONFIG.headingDeg,
      headingRef: p.hr === 'T' ? 'T' : 'M',
      magneticDeclination: typeof p.md === 'number' ? p.md : 0,
      elevationMeters: typeof p.el === 'number' ? p.el : null,
      coordFormat: p.cf === 'dms' || p.cf === 'dd' ? p.cf : 'ddm',
      layout:
        p.ly === 'apron-square' || p.ly === 'compact-plate' ? p.ly : 'standard-split',
      printMode: p.pm === 'inlay' ? 'inlay' : 'relief',
      colorScheme:
        p.cs === 'amber-carbon' || p.cs === 'icao-tricolor' ? p.cs : 'icao-yellow-black',
      widthMm: typeof p.w === 'number' ? p.w : DEFAULT_SIGN_CONFIG.widthMm,
      heightMm: typeof p.ht === 'number' ? p.ht : DEFAULT_SIGN_CONFIG.heightMm,
      baseThicknessMm: typeof p.bt === 'number' ? p.bt : DEFAULT_SIGN_CONFIG.baseThicknessMm,
      legendHeightMm: typeof p.lh === 'number' ? p.lh : DEFAULT_SIGN_CONFIG.legendHeightMm,
      cornerRadiusMm: typeof p.cr === 'number' ? p.cr : DEFAULT_SIGN_CONFIG.cornerRadiusMm,
      layerHeightMm: typeof p.sl === 'number' ? p.sl : DEFAULT_SIGN_CONFIG.layerHeightMm,
      mounting:
        p.mt === 'none' || p.mt === 'sides-2' || p.mt === 'keychain' ? p.mt : 'corners-4',
      showHeadingArrow: p.ar !== 0,
      showAircraftGlyph: p.ac !== 0,
      showBorderFrame: p.bd !== 0,
    };

    return {
      config,
      autoOpenExport: params.get('export') === '1',
    };
  } catch {
    return null;
  }
}
