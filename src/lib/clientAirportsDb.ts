import JSZip from 'jszip';
import i18n from '../i18n';

export type AirportSizeCode = 'L' | 'M' | 'S' | 'W';

export interface ClientAirportItem {
  icao: string;
  iata: string;
  name: string;
  type: AirportSizeCode;
  latitude: number;
  longitude: number;
  elevationMeters: number | null;
  continent: string;
  country: string;
  countryNameZh: string;
  countryNameEn: string;
  region: string;
  regionName: string;
  /** 地区英文显示名 / English display name of the region */
  regionNameEn: string;
  municipality: string;
  distanceKm?: number;
}

interface InternalAirportRecord extends ClientAirportItem {
  searchBlob: string;
}

export interface ContinentItem {
  code: string;
  nameZh: string;
  nameEn: string;
  count: number;
  largeCount: number;
  countryCount: number;
}

export interface CountryItem {
  code: string;
  continent: string;
  nameZh: string;
  nameEn: string;
  count: number;
  largeCount: number;
  regionCount: number;
}

export interface RegionItem {
  code: string;
  country: string;
  nameZh: string;
  nameEn: string;
  count: number;
  largeCount: number;
}

export interface ClientAirportsIndex {
  totalAirports: number;
  totalCountries: number;
  continents: ContinentItem[];
  allCountries: CountryItem[];
  countriesByContinent: Map<string, CountryItem[]>;
  regionsByCountry: Map<string, RegionItem[]>;
  query: (params: {
    continent?: string;
    country?: string;
    region?: string;
    size?: string;
    q?: string;
    limit?: number;
    offset?: number;
  }) => { total: number; items: ClientAirportItem[] };
  nearest: (lat: number, lon: number, limit?: number) => ClientAirportItem[];
}

const CONTINENT_META: Record<string, { zh: string; en: string; order: number }> = {
  AS: { zh: '亚洲', en: 'Asia', order: 1 },
  EU: { zh: '欧洲', en: 'Europe', order: 2 },
  NA: { zh: '北美洲', en: 'North America', order: 3 },
  OC: { zh: '大洋洲', en: 'Oceania', order: 4 },
  SA: { zh: '南美洲', en: 'South America', order: 5 },
  AF: { zh: '非洲', en: 'Africa', order: 6 },
  AN: { zh: '南极洲', en: 'Antarctica', order: 7 },
};

const CN_PROVINCE_ZH: Record<string, string> = {
  'CN-11': '北京',
  'CN-12': '天津',
  'CN-13': '河北',
  'CN-14': '山西',
  'CN-15': '内蒙古',
  'CN-21': '辽宁',
  'CN-22': '吉林',
  'CN-23': '黑龙江',
  'CN-31': '上海',
  'CN-32': '江苏',
  'CN-33': '浙江',
  'CN-34': '安徽',
  'CN-35': '福建',
  'CN-36': '江西',
  'CN-37': '山东',
  'CN-41': '河南',
  'CN-42': '湖北',
  'CN-43': '湖南',
  'CN-44': '广东',
  'CN-45': '广西',
  'CN-46': '海南',
  'CN-50': '重庆',
  'CN-51': '四川',
  'CN-52': '贵州',
  'CN-53': '云南',
  'CN-54': '西藏',
  'CN-61': '陕西',
  'CN-62': '甘肃',
  'CN-63': '青海',
  'CN-64': '宁夏',
  'CN-65': '新疆',
  'HK-U-A': '香港',
  'MO-U-A': '澳门',
};

const TYPE_SORT_WEIGHT: Record<AirportSizeCode, number> = {
  L: 0,
  M: 1,
  S: 2,
  W: 3,
};

let loadPromise: Promise<ClientAirportsIndex> | null = null;

function createRegionDisplayResolver(): (isoCode: string, fallbackEn: string) => string {
  let displayNames: Intl.DisplayNames | null = null;
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      displayNames = new Intl.DisplayNames(['zh-CN'], { type: 'region' });
    }
  } catch {
    displayNames = null;
  }

  const cache = new Map<string, string>();
  return (isoCode: string, fallbackEn: string) => {
    const cached = cache.get(isoCode);
    if (cached) return cached;
    let zh = fallbackEn || isoCode;
    if (displayNames) {
      try {
        const res = displayNames.of(isoCode);
        if (res && res !== isoCode) zh = res;
      } catch {
        // Use fallback
      }
    }
    cache.set(isoCode, zh);
    return zh;
  };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function buildClientIndex(): Promise<ClientAirportsIndex> {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const zipUrl = `${normalizedBase}data/airports-db.zip`;

  const resp = await fetch(zipUrl);
  if (!resp.ok) {
    throw new Error(i18n.t('airports.error.loadFailed', { status: resp.status }));
  }
  const buf = await resp.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);

  const tsvFile = zip.file('airports.tsv');
  const metaFile = zip.file('geo-meta.json');
  if (!tsvFile || !metaFile) {
    throw new Error(i18n.t('airports.error.incomplete'));
  }

  const [tsvText, metaText] = await Promise.all([
    tsvFile.async('string'),
    metaFile.async('string'),
  ]);

  const metaRaw = JSON.parse(metaText) as {
    countries: Record<string, { name: string; continent: string }>;
    regions: Record<string, { name: string; country: string }>;
  };

  const getCountryZh = createRegionDisplayResolver();
  const lines = tsvText.split('\n');

  const airports: InternalAirportRecord[] = [];
  const continentCounts = new Map<
    string,
    { count: number; largeCount: number; countries: Set<string> }
  >();
  const countryCounts = new Map<
    string,
    { continent: string; count: number; largeCount: number; regions: Set<string> }
  >();
  const regionCounts = new Map<string, { country: string; count: number; largeCount: number }>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = line.split('\t');
    if (cols.length < 11) continue;

    const icao = cols[0];
    const iata = cols[1];
    const name = cols[2];
    const type = (cols[3] as AirportSizeCode) || 'S';
    const latitude = parseFloat(cols[4]);
    const longitude = parseFloat(cols[5]);
    const elevationMeters = cols[6] === '' ? null : parseInt(cols[6], 10);
    const continent = cols[7];
    const country = cols[8];
    const region = cols[9];
    const municipality = cols[10];

    const countryNameEn = metaRaw.countries[country]?.name ?? country;
    const countryNameZh = getCountryZh(country, countryNameEn);
    const regionEn = metaRaw.regions[region]?.name ?? region;
    const regionZh = CN_PROVINCE_ZH[region] ?? regionEn;
    const regionName =
      CN_PROVINCE_ZH[region] && regionEn && CN_PROVINCE_ZH[region] !== regionEn
        ? `${CN_PROVINCE_ZH[region]} (${regionEn.replace(/\s+Province|\s+Municipality|\s+Autonomous Region/gi, '')})`
        : regionZh;
    const regionNameEn = regionEn.replace(
      /\s+Province|\s+Municipality|\s+Autonomous Region/gi,
      ''
    );

    const searchBlob =
      `${icao} ${iata} ${name} ${municipality} ${countryNameZh} ${countryNameEn} ${regionZh} ${regionEn}`.toLowerCase();

    airports.push({
      icao,
      iata,
      name,
      type,
      latitude,
      longitude,
      elevationMeters,
      continent,
      country,
      countryNameZh,
      countryNameEn,
      region,
      regionName,
      regionNameEn,
      municipality,
      searchBlob,
    });

    const isLarge = type === 'L' || type === 'M' ? 1 : 0;

    let cStat = continentCounts.get(continent);
    if (!cStat) {
      cStat = { count: 0, largeCount: 0, countries: new Set() };
      continentCounts.set(continent, cStat);
    }
    cStat.count++;
    cStat.largeCount += isLarge;
    cStat.countries.add(country);

    let coStat = countryCounts.get(country);
    if (!coStat) {
      coStat = { continent, count: 0, largeCount: 0, regions: new Set() };
      countryCounts.set(country, coStat);
    }
    coStat.count++;
    coStat.largeCount += isLarge;
    if (region) coStat.regions.add(region);

    if (region) {
      let rStat = regionCounts.get(region);
      if (!rStat) {
        rStat = { country, count: 0, largeCount: 0 };
        regionCounts.set(region, rStat);
      }
      rStat.count++;
      rStat.largeCount += isLarge;
    }
  }

  airports.sort((a, b) => {
    const tw = TYPE_SORT_WEIGHT[a.type] - TYPE_SORT_WEIGHT[b.type];
    if (tw !== 0) return tw;
    const aHasIata = a.iata ? 0 : 1;
    const bHasIata = b.iata ? 0 : 1;
    if (aHasIata !== bHasIata) return aHasIata - bHasIata;
    return a.icao.localeCompare(b.icao);
  });

  const continents: ContinentItem[] = Array.from(continentCounts.entries())
    .filter(([code]) => Boolean(CONTINENT_META[code]))
    .map(([code, stat]) => ({
      code,
      nameZh: CONTINENT_META[code].zh,
      nameEn: CONTINENT_META[code].en,
      count: stat.count,
      largeCount: stat.largeCount,
      countryCount: stat.countries.size,
    }))
    .sort((a, b) => (CONTINENT_META[a.code]?.order ?? 99) - (CONTINENT_META[b.code]?.order ?? 99));

  const allCountries: CountryItem[] = Array.from(countryCounts.entries())
    .map(([code, stat]) => {
      const en = metaRaw.countries[code]?.name ?? code;
      return {
        code,
        continent: stat.continent,
        nameZh: getCountryZh(code, en),
        nameEn: en,
        count: stat.count,
        largeCount: stat.largeCount,
        regionCount: stat.regions.size,
      };
    })
    .sort((a, b) => b.largeCount - a.largeCount || b.count - a.count);

  const countriesByContinent = new Map<string, CountryItem[]>();
  for (const co of allCountries) {
    const list = countriesByContinent.get(co.continent) ?? [];
    list.push(co);
    countriesByContinent.set(co.continent, list);
  }

  const regionsByCountry = new Map<string, RegionItem[]>();
  for (const [code, stat] of regionCounts.entries()) {
    const en = metaRaw.regions[code]?.name ?? code;
    const zh = CN_PROVINCE_ZH[code] ?? en;
    const list = regionsByCountry.get(stat.country) ?? [];
    list.push({
      code,
      country: stat.country,
      nameZh: zh,
      nameEn: en,
      count: stat.count,
      largeCount: stat.largeCount,
    });
    regionsByCountry.set(stat.country, list);
  }
  for (const list of regionsByCountry.values()) {
    list.sort(
      (a, b) => b.largeCount - a.largeCount || b.count - a.count || a.nameEn.localeCompare(b.nameEn)
    );
  }

  return {
    totalAirports: airports.length,
    totalCountries: allCountries.length,
    continents,
    allCountries,
    countriesByContinent,
    regionsByCountry,
    query(params) {
      const continent = params.continent?.trim().toUpperCase() || '';
      const country = params.country?.trim().toUpperCase() || '';
      const region = params.region?.trim().toUpperCase() || '';
      const size = params.size?.trim() || 'all';
      const q = params.q?.trim().toLowerCase() || '';
      const qTokens = q ? q.split(/\s+/).filter(Boolean) : [];
      const limit = Math.max(1, Math.min(100, params.limit ?? 40));
      const offset = Math.max(0, params.offset ?? 0);

      const matched: InternalAirportRecord[] = [];
      for (let i = 0; i < airports.length; i++) {
        const a = airports[i];
        if (continent && a.continent !== continent) continue;
        if (country && a.country !== country) continue;
        if (region && a.region !== region) continue;

        if (size === 'major') {
          if (a.type !== 'L' && a.type !== 'M') continue;
        } else if (size === 'L' || size === 'M' || size === 'S' || size === 'W') {
          if (a.type !== size) continue;
        }

        if (qTokens.length > 0) {
          let ok = true;
          for (const tok of qTokens) {
            if (!a.searchBlob.includes(tok)) {
              ok = false;
              break;
            }
          }
          if (!ok) continue;
        }
        matched.push(a);
      }

      if (q && q.length <= 4) {
        const upper = q.toUpperCase();
        matched.sort((a, b) => {
          const aExact = a.icao === upper || a.iata === upper ? 0 : 1;
          const bExact = b.icao === upper || b.iata === upper ? 0 : 1;
          if (aExact !== bExact) return aExact - bExact;
          return TYPE_SORT_WEIGHT[a.type] - TYPE_SORT_WEIGHT[b.type];
        });
      }

      return {
        total: matched.length,
        items: matched.slice(offset, offset + limit),
      };
    },
    nearest(lat, lon, limit = 3) {
      const candidates: Array<{ airport: InternalAirportRecord; distanceKm: number }> = [];
      for (let i = 0; i < airports.length; i++) {
        const a = airports[i];
        if (Math.abs(a.latitude - lat) > 2.5 || Math.abs(a.longitude - lon) > 3.5) continue;
        candidates.push({ airport: a, distanceKm: haversineKm(lat, lon, a.latitude, a.longitude) });
      }
      if (candidates.length === 0) {
        for (let i = 0; i < airports.length; i++) {
          const a = airports[i];
          if (a.type !== 'L' && a.type !== 'M') continue;
          candidates.push({ airport: a, distanceKm: haversineKm(lat, lon, a.latitude, a.longitude) });
        }
      }
      candidates.sort((a, b) => a.distanceKm - b.distanceKm);
      return candidates.slice(0, limit).map(({ airport, distanceKm }) => ({
        ...airport,
        distanceKm: Number(distanceKm.toFixed(1)),
      }));
    },
  };
}

/**
 * Loads the static global 49,349-airport bundle once in the browser (100% static, zero backend required).
 */
export function getClientAirportsIndex(): Promise<ClientAirportsIndex> {
  if (!loadPromise) {
    loadPromise = buildClientIndex().catch((err) => {
      loadPromise = null;
      throw err;
    });
  }
  return loadPromise;
}
