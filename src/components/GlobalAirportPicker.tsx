import React, { useEffect, useMemo, useState } from 'react';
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
  L: '大型国际',
  M: '中型机场',
  S: '小型通航',
  W: '水上机场',
};

const PAGE_SIZE = 40;

export const GlobalAirportPicker: React.FC<GlobalAirportPickerProps> = ({
  selectedIcao,
  coordFormat,
  gpsCoords,
  onSelectAirport,
}) => {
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
          setError(err instanceof Error ? err.message : '无法加载全球机场静态数据包，请刷新重试。');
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
          <span>全球民航与通航机场库</span>
        </div>
        <div className="font-mono tabular-nums text-slate-500">
          {db
            ? `${db.totalAirports.toLocaleString()} 座机场 · ${db.totalCountries} 国家/地区`
            : '正在解压离线索引...'}
        </div>
      </div>

      {/* Live GPS Nearest Airport Quick Pick */}
      {nearest.length > 0 && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111318]">
            <Compass className="w-3.5 h-3.5 text-slate-700" />
            <span>距当前 GPS 最近的机场</span>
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
                    {ap.countryNameZh} · {SIZE_LABELS[ap.type]} · 距离 {ap.distanceKm} km
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#111318] underline underline-offset-4 shrink-0">
                  选用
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
          placeholder="搜索 ICAO / IATA / 机场名 / 城市（如 ZSPD、LAX、Tokyo、北京）"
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
            aria-label="清除搜索"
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
            <span className="font-semibold text-slate-700">1. 大洲筛选</span>
            {(continent || country || region || debouncedQuery) && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs text-slate-500 hover:text-[#111318] underline underline-offset-2"
              >
                重置全部筛选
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
              全部大洲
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
                {c.nameZh}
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
              2. 国家 / 地区 ({countries.length})
            </label>
            <select
              id="airport-country-select"
              value={country}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-[#111318] focus:outline-none focus:ring-2 focus:ring-[#111318]"
            >
              <option value="">全部国家 ({countries.length} 个)</option>
              {countries.map((co) => (
                <option key={co.code} value={co.code}>
                  {co.nameZh} {co.nameEn !== co.nameZh ? `(${co.nameEn})` : ''} · {co.count}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="airport-region-select"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              3. 省 / 州 / 行政区 {country ? `(${regions.length})` : ''}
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
                  ? '请先选择国家'
                  : regions.length === 0
                  ? '无下级分区'
                  : `全部地区 (${regions.length} 个)`}
              </option>
              {regions.map((rg) => (
                <option key={rg.code} value={rg.code}>
                  {rg.nameZh}
                  {rg.nameEn !== rg.nameZh
                    ? ` (${rg.nameEn.replace(/\s+Province|\s+Municipality/gi, '')})`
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
                { id: 'major', label: '中大型民航' },
                { id: 'L', label: '仅大型国际' },
                { id: 'all', label: '全部含通航' },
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
                {opt.label}
              </button>
            ))}
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            匹配 {queryResult.total.toLocaleString()} 座
          </span>
        </div>
      </div>

      {/* Results List */}
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
        {dbLoading ? (
          <div className="py-10 text-center text-xs text-slate-500">
            正在浏览器本地载入全球 49,349 座机场离线索引...
          </div>
        ) : error ? (
          <div className="py-8 px-4 text-center text-xs text-amber-800">{error}</div>
        ) : queryResult.items.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-500">
            当前筛选条件下未找到机场，可切换为「全部含通航」或清空关键词重试。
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
                      {SIZE_LABELS[ap.type]} · {ap.countryNameZh}
                      {ap.regionName ? ` / ${ap.regionName}` : ''} ·{' '}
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
                  加载更多（剩余 {(queryResult.total - queryResult.items.length).toLocaleString()} 座）
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
