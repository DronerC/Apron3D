import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Compass, Globe, Search, X } from 'lucide-react';
import { formatCoordinate } from '../lib/geoFormat';
import {
  getClientAirportsIndex,
  type ClientAirportItem,
  type ClientAirportsIndex,
} from '../lib/clientAirportsDb';
import type { CoordinateFormat } from '../types/sign';

export type GlobalAirportItem = ClientAirportItem;

interface GlobalAirportPickerProps {
  selectedIcao: string;
  coordFormat: CoordinateFormat;
  gpsCoords: { lat: number; lon: number } | null;
  onSelectAirport: (airport: GlobalAirportItem) => void;
}

const SIZE_LABELS: Record<'L' | 'M' | 'S' | 'W', string> = {
  L: 'airports.size.large',
  M: 'airports.size.medium',
  S: 'airports.size.small',
  W: 'airports.size.seaplane',
};

const PAGE_SIZE = 40;

export const GlobalAirportPicker: React.FC<GlobalAirportPickerProps> = ({
  selectedIcao,
  coordFormat,
  gpsCoords,
  onSelectAirport,
}) => {
  const { t, i18n } = useTranslation();
  const [db, setDb] = useState<ClientAirportsIndex | null>(null);
  const [dbLoading, setDbLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [continent, setContinent] = useState<string>('AS');
  const [country, setCountry] = useState<string>('CN');
  const [region, setRegion] = useState<string>('');
  const [size, setSize] = useState<string>('major');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);

  // 中文界面用中文字段，其余语言一律用英文字段 / Chinese fields for zh UI, English fields otherwise
  const isZhLanguage = (i18n.resolvedLanguage || i18n.language || '')
    .toLowerCase()
    .startsWith('zh');
  const pickLocalizedName = (zh: string, en: string) => (isZhLanguage ? zh : en);
  const pickAlternateName = (zh: string, en: string) => (isZhLanguage ? en : zh);

  // Debounce search text
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Load static client-side airport database once
  useEffect(() => {
    let cancelled = false;
    setDbLoading(true);
    setError(null);
    getClientAirportsIndex()
      .then((index) => {
        if (!cancelled) setDb(index);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : t('airports.loadFailed'));
        }
      })
      .finally(() => {
        if (!cancelled) setDbLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [continent, country, region, size, debouncedQuery]);

  const continents = db?.continents ?? [];

  const countries = useMemo(() => {
    if (!db) return [];
    return continent ? db.countriesByContinent.get(continent) ?? [] : db.allCountries;
  }, [db, continent]);

  const regions = useMemo(() => {
    if (!db || !country) return [];
    return db.regionsByCountry.get(country) ?? [];
  }, [db, country]);

  const queryResult = useMemo(() => {
    if (!db) return { total: 0, items: [] as ClientAirportItem[] };
    return db.query({
      continent,
      country,
      region,
      size,
      q: debouncedQuery,
      limit: visibleLimit,
      offset: 0,
    });
  }, [db, continent, country, region, size, debouncedQuery, visibleLimit]);

  const nearest = useMemo(() => {
    if (!db || !gpsCoords) return [];
    return db.nearest(gpsCoords.lat, gpsCoords.lon, 3);
  }, [db, gpsCoords?.lat, gpsCoords?.lon]);

  const handleContinentChange = (nextContinent: string) => {
    setContinent(nextContinent);
    setCountry('');
    setRegion('');
  };

  const handleCountryChange = (nextCountry: string) => {
    setCountry(nextCountry);
    setRegion('');
  };

  const handleClearFilters = () => {
    setContinent('');
    setCountry('');
    setRegion('');
    setSize('all');
    setSearchInput('');
    setDebouncedQuery('');
  };

  return (
    <div className="space-y-4">
      {/* Database Overview Metadata (Zero pills) */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-1.5 font-semibold text-[#111318]">
          <Globe className="w-3.5 h-3.5 text-slate-600" />
          <span>{t('airports.dbTitle')}</span>
        </div>
        <div className="font-mono tabular-nums text-slate-500">
          {db
            ? t('airports.dbStats', {
                airports: db.totalAirports.toLocaleString(),
                countries: db.totalCountries,
              })
            : t('airports.unpackingIndex')}
        </div>
      </div>

      {/* Live GPS Nearest Airport Quick Pick */}
      {nearest.length > 0 && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111318]">
            <Compass className="w-3.5 h-3.5 text-slate-700" />
            <span>{t('airports.nearestTitle')}</span>
          </div>
          <div className="divide-y divide-slate-200/80">
            {nearest.map((ap) => (
              <button
                key={`near-${ap.icao}`}
                type="button"
                onClick={() => onSelectAirport(ap)}
                className="w-full py-2 flex items-center justify-between gap-2 text-left hover:text-[#111318] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold font-mono text-[#111318] truncate">
                    {ap.icao}
                    {ap.iata ? ` / ${ap.iata}` : ''} · {ap.name}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {pickLocalizedName(ap.countryNameZh, ap.countryNameEn)} ·{' '}
                    {t(SIZE_LABELS[ap.type])} ·{' '}
                    {t('airports.distanceKm', { distance: ap.distanceKm })}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#111318] underline underline-offset-4 shrink-0">
                  {t('airports.select')}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder={t('airports.searchPlaceholder')}
          className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-xl border border-slate-300 text-sm text-[#111318] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#111318]"
        />
        {searchInput && (
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setDebouncedQuery('');
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700"
            aria-label={t('airports.clearSearchAria')}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 3-Level Cascading Filter: Continent -> Country -> Region */}
      <div className="space-y-2.5">
        {/* Level 1: Continent Buttons */}
        <div>
          <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
            <span className="font-semibold text-slate-700">{t('airports.continentFilter')}</span>
            {(continent || country || region || debouncedQuery) && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs text-slate-500 hover:text-[#111318] underline underline-offset-2"
              >
                {t('airports.resetFilters')}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleContinentChange('')}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                continent === ''
                  ? 'bg-[#111318] text-white border-[#111318]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
              }`}
            >
              {t('airports.allContinents')}
            </button>
            {continents.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => handleContinentChange(c.code)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  continent === c.code
                    ? 'bg-[#111318] text-white border-[#111318]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                }`}
              >
                {pickLocalizedName(c.nameZh, c.nameEn)}
              </button>
            ))}
          </div>
        </div>

        {/* Level 2 & 3: Country & Region Cascading Selects */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="airport-country-select"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {t('airports.countryFilter')} ({countries.length})
            </label>
            <select
              id="airport-country-select"
              value={country}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-[#111318] focus:outline-none focus:ring-2 focus:ring-[#111318]"
            >
              <option value="">{t('airports.allCountriesOption', { total: countries.length })}</option>
              {countries.map((co) => (
                <option key={co.code} value={co.code}>
                  {pickLocalizedName(co.nameZh, co.nameEn)}{' '}
                  {co.nameEn !== co.nameZh ? `(${pickAlternateName(co.nameZh, co.nameEn)})` : ''} ·{' '}
                  {co.count}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="airport-region-select"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {t('airports.regionFilter')} {country ? `(${regions.length})` : ''}
            </label>
            <select
              id="airport-region-select"
              value={region}
              disabled={!country || regions.length === 0}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-[#111318] disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#111318]"
            >
              <option value="">
                {!country
                  ? t('airports.selectCountryFirst')
                  : regions.length === 0
                  ? t('airports.noSubRegions')
                  : t('airports.allRegionsOption', { total: regions.length })}
              </option>
              {regions.map((rg) => (
                <option key={rg.code} value={rg.code}>
                  {pickLocalizedName(rg.nameZh, rg.nameEn)}
                  {rg.nameEn !== rg.nameZh
                    ? ` (${pickAlternateName(rg.nameZh, rg.nameEn).replace(
                        /\s+Province|\s+Municipality/gi,
                        ''
                      )})`
                    : ''}{' '}
                  · {rg.count}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Scale Filter Segmented Control */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100">
            {(
              [
                { id: 'major', label: 'airports.filter.major' },
                { id: 'L', label: 'airports.filter.largeOnly' },
                { id: 'all', label: 'airports.filter.all' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSize(opt.id)}
                className={`min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  size === opt.id
                    ? 'bg-white text-[#111318] shadow-xs'
                    : 'text-slate-600 hover:text-[#111318]'
                }`}
              >
                {t(opt.label)}
              </button>
            ))}
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {t('airports.matchCount', { total: queryResult.total.toLocaleString() })}
          </span>
        </div>
      </div>

      {/* Results List */}
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
        {dbLoading ? (
          <div className="py-10 text-center text-xs text-slate-500">
            {t('airports.loadingIndex')}
          </div>
        ) : error ? (
          <div className="py-8 px-4 text-center text-xs text-amber-800">{error}</div>
        ) : queryResult.items.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-500">
            {t('airports.noResults')}
          </div>
        ) : (
          <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
            {queryResult.items.map((ap) => {
              const isSelected = selectedIcao.toUpperCase() === ap.icao.toUpperCase();
              return (
                <button
                  key={`${ap.icao}-${ap.country}-${ap.latitude}`}
                  type="button"
                  onClick={() => onSelectAirport(ap)}
                  className={`w-full min-h-[58px] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'bg-[#111318] text-white'
                      : 'bg-white hover:bg-slate-50 text-[#111318]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-xs font-bold shrink-0 ${
                          isSelected ? 'text-[#F7C600]' : 'text-[#111318]'
                        }`}
                      >
                        {ap.icao}
                        {ap.iata ? `/${ap.iata}` : ''}
                      </span>
                      <span className="text-xs font-semibold truncate">{ap.name}</span>
                    </div>
                    <div
                      className={`mt-1 text-[11px] font-mono tabular-nums truncate ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {t(SIZE_LABELS[ap.type])} ·{' '}
                      {pickLocalizedName(ap.countryNameZh, ap.countryNameEn)}
                      {ap.regionName
                        ? ` / ${pickLocalizedName(ap.regionName, ap.regionNameEn)}`
                        : ''}{' '}
                      ·{' '}
                      {formatCoordinate(ap.latitude, true, coordFormat)}{' '}
                      {formatCoordinate(ap.longitude, false, coordFormat)}
                      {ap.elevationMeters !== null ? ` · ${ap.elevationMeters}m` : ''}
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-[#F7C600] shrink-0" />}
                </button>
              );
            })}

            {queryResult.items.length < queryResult.total && (
              <div className="p-2.5 bg-slate-50 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                  className="min-h-[38px] px-4 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800"
                >
                  {t('airports.loadMore', {
                    remaining: (queryResult.total - queryResult.items.length).toLocaleString(),
                  })}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
