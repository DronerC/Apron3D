import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Crosshair,
  Download,
  Globe,
  Layers,
  Lock,
  Navigation,
  Printer,
  Ruler,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';
import type {
  AirportStandPreset,
  ColorSchemeId,
  CoordinateFormat,
  MountingStyle,
  PrintConstructionMode,
  SignConfig,
  SignLayoutStyle,
} from './types/sign';
import {
  AIRPORT_PRESETS,
  calculateLayerBreakdown,
  COLOR_SCHEMES,
  DEFAULT_SIGN_CONFIG,
  formatCoordinate,
  formatHeadingCode,
  getDisplayHeading,
  normalizeHeading,
} from './lib/geoFormat';
import { generateMultiColor3MF } from './lib/export3mf';
import { useSensors } from './hooks/useSensors';
import { SignViewport3D } from './components/SignViewport3D';
import { Blueprint2D } from './components/Blueprint2D';
import { CompassInstrument } from './components/CompassInstrument';
import { ExportModal } from './components/ExportModal';
import { GlobalAirportPicker, type GlobalAirportItem } from './components/GlobalAirportPicker';
import { parseConfigFromUrl } from './lib/shareConfig';

type RightTab = 'sensors' | 'airports' | 'spec' | 'print';
type ViewportMode = '3d' | 'exploded' | '2d';

export default function App() {
  const initialShared = useMemo(() => parseConfigFromUrl(), []);
  const [config, setConfig] = useState<SignConfig>(
    () => initialShared?.config ?? DEFAULT_SIGN_CONFIG
  );
  const [activeTab, setActiveTab] = useState<RightTab>('sensors');
  const [viewMode, setViewMode] = useState<ViewportMode>('3d');
  const [exploded, setExploded] = useState(0);
  const [showBuildPlate, setShowBuildPlate] = useState(true);

  const [exportModalOpen, setExportModalOpen] = useState(
    () => Boolean(initialShared?.autoOpenExport)
  );
  const [exportAction, setExportAction] = useState<'bambu' | 'download'>('bambu');
  const [quickDownloading, setQuickDownloading] = useState(false);
  const [cfZipAvailable, setCfZipAvailable] = useState(false);
  const [cfZipStatus, setCfZipStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/cloudflare-zip', { method: 'HEAD', credentials: 'same-origin' })
      .then((r) => {
        const ct = r.headers.get('content-type') || '';
        if (!cancelled && r.ok && ct.includes('application/zip')) {
          setCfZipAvailable(true);
        }
      })
      .catch(() => {
        // Pure static Cloudflare Pages host: hide dev-only ZIP download button cleanly
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDownloadCloudflareZip = async () => {
    setCfZipStatus('正在拉取并校验部署包...');
    try {
      const resp = await fetch('/api/cloudflare-zip', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!resp.ok) {
        throw new Error(`下载失败 (HTTP ${resp.status})`);
      }
      const buf = await resp.arrayBuffer();
      const bytes = new Uint8Array(buf);
      // Verify real ZIP signature (PK\x03\x04) so an auth/HTML page can never be saved as a corrupt .zip
      if (bytes.byteLength < 100_000 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        throw new Error('返回内容不是有效的 ZIP 部署包，请刷新页面后重试');
      }
      const blob = new Blob([buf], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'apron3d-cloudflare-pages.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2500);
      setCfZipStatus(`已下载 (${(bytes.byteLength / (1024 * 1024)).toFixed(2)} MB)`);
      window.setTimeout(() => setCfZipStatus(null), 4000);
    } catch (err) {
      setCfZipStatus(err instanceof Error ? err.message : '下载部署包失败');
    }
  };

  const handleLiveReading = useCallback(
    (reading: {
      latitude?: number;
      longitude?: number;
      altitude?: number | null;
      heading?: number;
    }) => {
      setConfig((prev) => ({
        ...prev,
        latitude: reading.latitude !== undefined ? reading.latitude : prev.latitude,
        longitude: reading.longitude !== undefined ? reading.longitude : prev.longitude,
        elevationMeters:
          reading.altitude !== undefined ? reading.altitude : prev.elevationMeters,
        headingDeg: reading.heading !== undefined ? reading.heading : prev.headingDeg,
      }));
    },
    []
  );

  const { telemetry, startAllSensors, stopAllSensors, toggleLock, setLocked } = useSensors({
    onLiveReading: handleLiveReading,
  });

  const updateConfig = useCallback(<K extends keyof SignConfig>(key: K, value: SignConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }, []);

  const applyLayoutPreset = (layout: SignLayoutStyle) => {
    setConfig((prev) => {
      if (layout === 'standard-split') {
        return { ...prev, layout, widthMm: 180, heightMm: 80, cornerRadiusMm: 5 };
      }
      if (layout === 'apron-square') {
        return { ...prev, layout, widthMm: 150, heightMm: 120, cornerRadiusMm: 6 };
      }
      return { ...prev, layout, widthMm: 120, heightMm: 48, cornerRadiusMm: 4 };
    });
  };

  const applyAirportPreset = (preset: AirportStandPreset) => {
    setLocked(true);
    setConfig((prev) => ({
      ...prev,
      icaoCode: preset.icaoCode,
      standId: preset.standId,
      subLabel: preset.subLabel,
      latitude: preset.latitude,
      longitude: preset.longitude,
      headingDeg: preset.headingDeg,
      elevationMeters: preset.elevationMeters,
    }));
  };

  const applyGlobalAirport = (airport: GlobalAirportItem) => {
    setLocked(true);
    setConfig((prev) => ({
      ...prev,
      icaoCode: airport.icao.toUpperCase().slice(0, 6),
      latitude: airport.latitude,
      longitude: airport.longitude,
      elevationMeters: airport.elevationMeters,
      subLabel: airport.iata
        ? `IATA ${airport.iata}`
        : airport.elevationMeters !== null
        ? `ELEV ${airport.elevationMeters}M`
        : prev.subLabel,
    }));
  };

  const handleViewModeChange = (mode: ViewportMode) => {
    setViewMode(mode);
    if (mode === 'exploded') {
      setExploded(0.75);
    } else if (mode === '3d') {
      setExploded(0);
    }
  };

  const handleExplodedChange = (val: number) => {
    setExploded(val);
    if (val > 0.05 && viewMode === '3d') setViewMode('exploded');
    if (val <= 0.05 && viewMode === 'exploded') setViewMode('3d');
  };

  const handleDirectDownload3MF = async () => {
    setQuickDownloading(true);
    try {
      const res = await generateMultiColor3MF(config, {
        flipFaceDownForInlay: config.printMode === 'inlay',
      });
      const url = URL.createObjectURL(res.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setQuickDownloading(false);
    }
  };

  const openBambuExport = (action: 'bambu' | 'download') => {
    setExportAction(action);
    setExportModalOpen(true);
  };

  const breakdown = useMemo(() => calculateLayerBreakdown(config), [config]);
  const scheme = COLOR_SCHEMES[config.colorScheme];
  const displayHeading = getDisplayHeading(
    config.headingDeg,
    config.magneticDeclination,
    config.headingRef
  );
  const formattedLat = formatCoordinate(config.latitude, true, config.coordFormat);
  const formattedLon = formatCoordinate(config.longitude, false, config.coordFormat);
  const formattedHdg = formatHeadingCode(displayHeading, config.headingRef);

  const isSensorStreaming =
    telemetry.gpsStatus === 'active' || telemetry.gyroStatus === 'active';

  const scrollToSection = (tab?: RightTab, sectionId?: string) => {
    if (tab) setActiveTab(tab);
    if (sectionId) {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F4F7] text-[#111318] pb-20 lg:pb-0">
      {/* Top Bar: Strict 3-Zone Contract (Brand Wordmark — 4 Nav Links — 1 Primary CTA) */}
      <header className="lg:sticky lg:top-0 z-30 bg-white border-b border-slate-200/90">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
          <a
            href="#workbench"
            className="font-display text-xl font-bold tracking-tight text-[#111318] whitespace-nowrap shrink-0"
          >
            APRON3D
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => scrollToSection('sensors', 'workbench')}
              className="hover:text-[#111318] transition-colors whitespace-nowrap shrink-0"
            >
              实时传感
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('airports', 'workbench')}
              className="hover:text-[#111318] transition-colors whitespace-nowrap shrink-0"
            >
              全球机场
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('spec', 'workbench')}
              className="hover:text-[#111318] transition-colors whitespace-nowrap shrink-0"
            >
              标牌规范
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('print', 'workbench')}
              className="hover:text-[#111318] transition-colors whitespace-nowrap shrink-0"
            >
              分层打印
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => openBambuExport('bambu')}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#111318] bg-[#F7C600] hover:bg-[#e5b800] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              导出 3MF
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Workbench */}
      <main id="workbench" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        {/* Compact Studio Title & Live Readout Line */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111318] text-balance">
              ICAO 机场停机位标牌 3D 工坊
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              读取手机 GPS 坐标与陀螺仪航向，实时生成黄底黑字停机位标牌与 Bambu Studio 多色分层 3MF
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums text-slate-600">
            <span className="font-semibold text-[#111318]">
              {config.icaoCode || 'ICAO'} · STAND {config.standId || '204'}
            </span>
            <span aria-hidden="true">/</span>
            <span>{formattedLat}</span>
            <span>{formattedLon}</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#111318]">HDG {formattedHdg}</span>
          </div>
        </div>

        {/* 12-Column Responsive Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 7 COLS: 3D/2D Focal Preview Stage + Layer Spec + Primary Print Actions */}
          <section className="lg:col-span-7 flex flex-col gap-4">
            {/* Viewport Mode Switcher Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/80">
                {(
                  [
                    { id: '3d', label: '3D 实体预览' },
                    { id: 'exploded', label: 'AMS 分层拆解' },
                    { id: '2d', label: '2D 施工蓝图' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleViewModeChange(mode.id)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      viewMode === mode.id
                        ? 'bg-white text-[#111318] shadow-xs'
                        : 'text-slate-600 hover:text-[#111318]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="text-xs font-mono tabular-nums text-slate-500">
                {config.printMode === 'inlay' ? '平嵌双色 (PEI 朝下)' : '浮雕分层 (通用)'} · {config.widthMm}×{config.heightMm}mm
              </div>
            </div>

            {/* Unobstructed 3D / 2D Stage */}
            <div className="w-full h-[350px] sm:h-[440px] lg:h-[520px] rounded-2xl overflow-hidden border border-slate-300/80 bg-[#1B2028]">
              {viewMode === '2d' ? (
                <Blueprint2D config={config} />
              ) : (
                <SignViewport3D
                  config={config}
                  exploded={exploded}
                  onExplodedChange={handleExplodedChange}
                  showBuildPlate={showBuildPlate}
                  onToggleBuildPlate={() => setShowBuildPlate((v) => !v)}
                />
              )}
            </div>

            {/* Quantitative 4-Column Print & Layer Telemetry Strip (Clean hairline surface, zero pills) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 bg-white border border-slate-200 rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
              <div className="p-3.5">
                <div className="text-[11px] text-slate-500">成品外形尺寸</div>
                <div className="mt-1 font-mono tabular-nums text-sm font-bold text-[#111318]">
                  {config.widthMm}×{config.heightMm}×{breakdown.totalHeightMm} mm
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-slate-500">AMS 多色槽位</div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-[#111318]">
                  <span
                    className="w-3.5 h-3.5 rounded-xs border border-black/15 shrink-0"
                    style={{ backgroundColor: scheme.base.hex }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-xs border border-black/15 shrink-0"
                    style={{ backgroundColor: scheme.legend.hex }}
                  />
                  {scheme.accent && (
                    <span
                      className="w-3.5 h-3.5 rounded-xs border border-black/15 shrink-0"
                      style={{ backgroundColor: scheme.accent.hex }}
                    />
                  )}
                  <span className="font-mono tabular-nums">{breakdown.layers.length} 色配置</span>
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-slate-500">总切片层数 ({config.layerHeightMm}mm)</div>
                <div className="mt-1 font-mono tabular-nums text-sm font-bold text-[#111318]">
                  {breakdown.totalLayers} 层
                  {breakdown.pauseLayerForSingleExtruder
                    ? ` · L${breakdown.pauseLayerForSingleExtruder} 换色`
                    : ' · 同层平嵌'}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11px] text-slate-500">预计 PLA 耗材</div>
                <div className="mt-1 font-mono tabular-nums text-sm font-bold text-[#111318]">
                  ~{breakdown.totalGrams} g
                </div>
              </div>
            </div>

            {/* Primary Bambu Studio & 3MF Export Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => openBambuExport('bambu')}
                className="min-h-[52px] px-5 py-3 rounded-xl bg-[#F7C600] hover:bg-[#e5b800] active:scale-[0.99] text-[#111318] font-bold text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>一键导入 Bambu Studio 多色打印</span>
              </button>

              <button
                type="button"
                onClick={handleDirectDownload3MF}
                disabled={quickDownloading}
                className="min-h-[52px] px-5 py-3 rounded-xl bg-[#111318] hover:bg-slate-800 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all whitespace-nowrap disabled:opacity-60"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{quickDownloading ? '正在打包 3MF...' : '直接下载分层 .3MF 文件'}</span>
              </button>
            </div>
          </section>

          {/* RIGHT 5 COLS: Sensors, ICAO Sign Spec & Print Config Workbench */}
          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {/* Desktop Segmented Control Tabs */}
            <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50/80">
              {(
                [
                  { id: 'sensors', label: '传感器', icon: Compass },
                  { id: 'airports', label: '全球机场', icon: Globe },
                  { id: 'spec', label: '标牌规范', icon: SlidersHorizontal },
                  { id: 'print', label: '尺寸分层', icon: Layers },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[48px] px-1.5 py-3 text-xs font-semibold flex items-center justify-center gap-1 border-b-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#111318] text-[#111318] bg-white'
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-5 space-y-5">
              {/* TAB 1: MOBILE GPS & GYROSCOPE SENSORS */}
              {activeTab === 'sensors' && (
                <>
                  {/* Sensor Activation & Lock Controls */}
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={isSensorStreaming ? stopAllSensors : startAllSensors}
                      className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                        isSensorStreaming
                          ? 'bg-slate-900 text-white hover:bg-slate-800'
                          : 'bg-[#F7C600] text-[#111318] hover:bg-[#e5b800]'
                      }`}
                    >
                      <Navigation className="w-4 h-4 shrink-0" />
                      <span>
                        {isSensorStreaming ? '停止实时传感' : '开启 GPS 与陀螺仪'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleLock}
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        telemetry.locked
                          ? 'bg-[#111318] text-[#F7C600] border-[#111318]'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {telemetry.locked ? (
                        <>
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>已锁定读数</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-4 h-4 shrink-0" />
                          <span>锁定当前读数</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Sensor Status Line (Unboxed clean metadata, explicit text labels) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 border-y border-slate-100 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <Crosshair className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        GPS：
                        {telemetry.gpsStatus === 'active'
                          ? `已定位 (±${Math.round(telemetry.accuracy ?? 0)}m)`
                          : telemetry.gpsStatus === 'requesting'
                          ? '正在搜星...'
                          : telemetry.gpsStatus === 'denied'
                          ? '权限未开启'
                          : '待启动 / 手动'}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums">
                      陀螺仪：
                      {telemetry.gyroStatus === 'active'
                        ? telemetry.isAbsoluteHeading
                          ? '绝对磁航向'
                          : '相对航向'
                        : telemetry.gyroStatus === 'requesting'
                        ? '等待授权'
                        : '手动罗盘'}
                    </div>
                  </div>

                  {/* Permission / Desktop Notice if applicable */}
                  {(telemetry.gpsError || telemetry.gyroError) && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed space-y-1">
                      {telemetry.gpsError && <p>{telemetry.gpsError}</p>}
                      {telemetry.gyroError && <p>{telemetry.gyroError}</p>}
                    </div>
                  )}

                  {/* Interactive Aviation HSI Compass Instrument */}
                  <CompassInstrument
                    headingDeg={displayHeading}
                    pitchDeg={telemetry.pitch}
                    rollDeg={telemetry.roll}
                    isLiveGyro={telemetry.gyroStatus === 'active'}
                    isLocked={telemetry.locked}
                    onManualHeadingChange={(deg) => {
                      setLocked(true);
                      updateConfig('headingDeg', deg);
                    }}
                  />

                  {/* Precision Numeric Inputs (Latitude, Longitude, Heading, Elevation) */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        纬度 Latitude (°)
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min={-90}
                        max={90}
                        value={Number(config.latitude.toFixed(5))}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v)) {
                            setLocked(true);
                            updateConfig('latitude', Math.max(-90, Math.min(90, v)));
                          }
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums text-sm text-[#111318] focus:outline-none focus:ring-2 focus:ring-[#111318]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        经度 Longitude (°)
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min={-180}
                        max={180}
                        value={Number(config.longitude.toFixed(5))}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v)) {
                            setLocked(true);
                            updateConfig('longitude', Math.max(-180, Math.min(180, v)));
                          }
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums text-sm text-[#111318] focus:outline-none focus:ring-2 focus:ring-[#111318]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        机头朝向 Heading (0–359°)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={359}
                        value={normalizeHeading(config.headingDeg)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v)) {
                            setLocked(true);
                            updateConfig('headingDeg', normalizeHeading(v));
                          }
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums text-sm text-[#111318] focus:outline-none focus:ring-2 focus:ring-[#111318]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        标高 Elevation (m)
                      </label>
                      <input
                        type="number"
                        value={config.elevationMeters ?? ''}
                        placeholder="选填"
                        onChange={(e) => {
                          const v = e.target.value === '' ? null : parseFloat(e.target.value);
                          updateConfig('elevationMeters', v !== null && !Number.isNaN(v) ? v : null);
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 font-mono tabular-nums text-sm text-[#111318] focus:outline-none focus:ring-2 focus:ring-[#111318]"
                      />
                    </div>
                  </div>

                  {/* Real-World Airport Stand Quick Templates + Full Global Directory Trigger */}
                  <div className="pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-700">常用机场停机位模板</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('airports')}
                        className="text-xs font-semibold text-[#111318] underline underline-offset-4 hover:text-slate-700 whitespace-nowrap"
                      >
                        浏览全球 49,000+ 机场 →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {AIRPORT_PRESETS.map((preset) => {
                        const isSelected =
                          config.icaoCode === preset.icaoCode && config.standId === preset.standId;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyAirportPreset(preset)}
                            className={`min-h-[42px] px-2.5 py-2 rounded-lg border text-left transition-colors ${
                              isSelected
                                ? 'border-[#111318] bg-[#111318] text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400'
                            }`}
                          >
                            <div className="text-xs font-semibold truncate">{preset.airportName}</div>
                            <div
                              className={`text-[11px] font-mono tabular-nums ${
                                isSelected ? 'text-[#F7C600]' : 'text-slate-500'
                              }`}
                            >
                              {preset.icaoCode} · {preset.standId}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* TAB 2: GLOBAL AIRPORT DIRECTORY (Continent -> Country -> Region) */}
              {activeTab === 'airports' && (
                <GlobalAirportPicker
                  selectedIcao={config.icaoCode}
                  coordFormat={config.coordFormat}
                  gpsCoords={
                    telemetry.latitude !== null && telemetry.longitude !== null
                      ? { lat: telemetry.latitude, lon: telemetry.longitude }
                      : null
                  }
                  onSelectAirport={applyGlobalAirport}
                />
              )}

              {/* TAB 2: ICAO SIGN SPECIFICATION */}
              {activeTab === 'spec' && (
                <>
                  {/* Stand Identifier Inputs */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        停机位编号 (Stand ID)
                      </label>
                      <input
                        type="text"
                        maxLength={7}
                        value={config.standId}
                        onChange={(e) => updateConfig('standId', e.target.value.toUpperCase())}
                        placeholder="如 204 / A12"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 font-mono text-base font-bold uppercase text-[#111318] focus:outline-none focus:ring-2 focus:ring-[#111318]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        机场四字码 (ICAO)
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        value={config.icaoCode}
                        onChange={(e) => updateConfig('icaoCode', e.target.value.toUpperCase())}
                        placeholder="如 ZSPD / ZBAA"
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 font-mono text-base font-bold uppercase text-[#111318] focus:outline-none focus:ring-2 focus:ring-[#111318]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      机位备注 / 翼展等级 (英文与数字，用于 3D 雕刻)
                    </label>
                    <input
                      type="text"
                      maxLength={14}
                      value={config.subLabel}
                      onChange={(e) => updateConfig('subLabel', e.target.value.toUpperCase())}
                      placeholder="如 CODE E / MAX B77W / GATE 24"
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm uppercase text-[#111318] focus:outline-none focus:ring-2 focus:ring-[#111318]"
                    />
                  </div>

                  {/* Layout Style Selector */}
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">ICAO 标牌版式规范</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'standard-split', label: '标准双栏牌', dim: '180×80mm' },
                          { id: 'apron-square', label: '机坪坐标方牌', dim: '150×120mm' },
                          { id: 'compact-plate', label: '精简铭牌', dim: '120×48mm' },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => applyLayoutPreset(item.id)}
                          className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-left transition-colors ${
                            config.layout === item.id
                              ? 'border-[#111318] bg-[#111318] text-white'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400'
                          }`}
                        >
                          <div className="text-xs font-semibold whitespace-nowrap">{item.label}</div>
                          <div
                            className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                              config.layout === item.id ? 'text-[#F7C600]' : 'text-slate-500'
                            }`}
                          >
                            {item.dim}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Coordinate Format & Heading Reference */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-700 mb-1.5">经纬度格式</div>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100">
                        {(
                          [
                            { id: 'ddm', label: '度分' },
                            { id: 'dms', label: '度分秒' },
                            { id: 'dd', label: '十进制' },
                          ] as Array<{ id: CoordinateFormat; label: string }>
                        ).map((fmt) => (
                          <button
                            key={fmt.id}
                            type="button"
                            onClick={() => updateConfig('coordFormat', fmt.id)}
                            className={`min-h-[36px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                              config.coordFormat === fmt.id
                                ? 'bg-white text-[#111318] shadow-xs'
                                : 'text-slate-600 hover:text-[#111318]'
                            }`}
                          >
                            {fmt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-slate-700 mb-1.5">航向基准</div>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100">
                        <button
                          type="button"
                          onClick={() => updateConfig('headingRef', 'M')}
                          className={`min-h-[36px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            config.headingRef === 'M'
                              ? 'bg-white text-[#111318] shadow-xs'
                              : 'text-slate-600 hover:text-[#111318]'
                          }`}
                        >
                          磁航向 (°M)
                        </button>
                        <button
                          type="button"
                          onClick={() => updateConfig('headingRef', 'T')}
                          className={`min-h-[36px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                            config.headingRef === 'T'
                              ? 'bg-white text-[#111318] shadow-xs'
                              : 'text-slate-600 hover:text-[#111318]'
                          }`}
                        >
                          真航向 (°T)
                        </button>
                      </div>
                    </div>
                  </div>

                  {config.headingRef === 'T' && (
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-600 font-medium">本地磁偏角修正</span>
                        <span className="font-mono tabular-nums font-semibold text-[#111318]">
                          {config.magneticDeclination > 0 ? '+' : ''}
                          {config.magneticDeclination}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-25}
                        max={25}
                        step={0.5}
                        value={config.magneticDeclination}
                        onChange={(e) => updateConfig('magneticDeclination', parseFloat(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  )}

                  {/* Filament Color Scheme */}
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      ICAO 配色与 AMS 耗材方案
                    </div>
                    <div className="space-y-2">
                      {(Object.keys(COLOR_SCHEMES) as ColorSchemeId[]).map((id) => {
                        const cs = COLOR_SCHEMES[id];
                        const selected = config.colorScheme === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => updateConfig('colorScheme', id)}
                            className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors ${
                              selected
                                ? 'border-[#111318] bg-slate-50'
                                : 'border-slate-200 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#111318]">{cs.label}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{cs.subtitle}</div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className="w-5 h-5 rounded-sm border border-black/15"
                                style={{ backgroundColor: cs.base.hex }}
                              />
                              <span
                                className="w-5 h-5 rounded-sm border border-black/15"
                                style={{ backgroundColor: cs.legend.hex }}
                              />
                              {cs.accent && (
                                <span
                                  className="w-5 h-5 rounded-sm border border-black/15"
                                  style={{ backgroundColor: cs.accent.hex }}
                                />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Graphic Element Toggles */}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => updateConfig('showBorderFrame', !config.showBorderFrame)}
                      className={`min-h-[42px] px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        config.showBorderFrame
                          ? 'border-[#111318] bg-[#111318] text-white'
                          : 'border-slate-200 text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      黑色边框
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateConfig('showAircraftGlyph', true);
                        updateConfig('showHeadingArrow', true);
                      }}
                      className={`min-h-[42px] px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        config.showAircraftGlyph && config.showHeadingArrow
                          ? 'border-[#111318] bg-[#111318] text-white'
                          : 'border-slate-200 text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      机头轮廓
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!config.showAircraftGlyph && config.showHeadingArrow) {
                          updateConfig('showHeadingArrow', false);
                        } else {
                          updateConfig('showAircraftGlyph', false);
                          updateConfig('showHeadingArrow', true);
                        }
                      }}
                      className={`min-h-[42px] px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        !config.showAircraftGlyph && config.showHeadingArrow
                          ? 'border-[#111318] bg-[#111318] text-white'
                          : 'border-slate-200 text-slate-600 hover:border-slate-400'
                      }`}
                    >
                      方向箭头
                    </button>
                  </div>
                </>
              )}

              {/* TAB 3: DIMENSIONS & 3D MULTI-COLOR PRINT PARAMETERS */}
              {activeTab === 'print' && (
                <>
                  {/* Multi-Color Construction Mode */}
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      多色打印工艺结构
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(
                        [
                          {
                            id: 'relief',
                            title: '浮雕分层（通用）',
                            desc: '文字凸起于黄底，AMS 自动换色或单头暂停换料均可打印',
                          },
                          {
                            id: 'inlay',
                            title: '平嵌双色（AMS 专用）',
                            desc: '文字平嵌于顶层，正面朝下贴 PEI 板可获平整磨砂表面',
                          },
                        ] as Array<{ id: PrintConstructionMode; title: string; desc: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateConfig('printMode', m.id)}
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            config.printMode === m.id
                              ? 'border-[#111318] bg-[#111318] text-white'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400'
                          }`}
                        >
                          <div className="text-xs font-bold">{m.title}</div>
                          <div
                            className={`text-[11px] mt-1 leading-relaxed ${
                              config.printMode === m.id ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {m.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Physical Dimensions (mm) */}
                  <div className="space-y-3.5 pt-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Ruler className="w-3.5 h-3.5" />
                      <span>物理尺寸与层厚参数 (mm)</span>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-600">标牌宽度 (X)</span>
                        <span className="font-mono tabular-nums font-semibold">{config.widthMm} mm</span>
                      </div>
                      <input
                        type="range"
                        min={85}
                        max={240}
                        step={5}
                        value={config.widthMm}
                        onChange={(e) => updateConfig('widthMm', parseInt(e.target.value, 10))}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-600">标牌高度 (Y)</span>
                        <span className="font-mono tabular-nums font-semibold">{config.heightMm} mm</span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={180}
                        step={4}
                        value={config.heightMm}
                        onChange={(e) => updateConfig('heightMm', parseInt(e.target.value, 10))}
                        className="w-full"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-600">底板厚度</span>
                          <span className="font-mono tabular-nums font-semibold">
                            {config.baseThicknessMm.toFixed(1)} mm
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1.6}
                          max={5.0}
                          step={0.2}
                          value={config.baseThicknessMm}
                          onChange={(e) => updateConfig('baseThicknessMm', parseFloat(e.target.value))}
                          className="w-full"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-600">
                            {config.printMode === 'inlay' ? '平嵌深度' : '字体凸起高度'}
                          </span>
                          <span className="font-mono tabular-nums font-semibold">
                            {config.legendHeightMm.toFixed(1)} mm
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.4}
                          max={1.6}
                          step={0.2}
                          value={config.legendHeightMm}
                          onChange={(e) => updateConfig('legendHeightMm', parseFloat(e.target.value))}
                          className="w-full"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-600">外框圆角</span>
                          <span className="font-mono tabular-nums font-semibold">
                            R{config.cornerRadiusMm} mm
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={12}
                          step={1}
                          value={config.cornerRadiusMm}
                          onChange={(e) => updateConfig('cornerRadiusMm', parseInt(e.target.value, 10))}
                          className="w-full"
                        />
                      </div>

                      <div>
                        <div className="text-xs text-slate-600 mb-1">切片层高</div>
                        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100">
                          {[0.12, 0.16, 0.2].map((lh) => (
                            <button
                              key={lh}
                              type="button"
                              onClick={() => updateConfig('layerHeightMm', lh)}
                              className={`min-h-[32px] text-[11px] font-mono tabular-nums font-semibold rounded-md transition-colors ${
                                config.layerHeightMm === lh
                                  ? 'bg-white text-[#111318] shadow-xs'
                                  : 'text-slate-600 hover:text-[#111318]'
                              }`}
                            >
                              {lh.toFixed(2)}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mounting Holes */}
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">安装孔位设计</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { id: 'none', label: '无孔平面' },
                          { id: 'corners-4', label: '四角 M3 孔' },
                          { id: 'sides-2', label: '两侧挂孔' },
                          { id: 'keychain', label: '单侧挂绳孔' },
                        ] as Array<{ id: MountingStyle; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateConfig('mounting', m.id)}
                          className={`min-h-[40px] px-2 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                            config.mounting === m.id
                              ? 'border-[#111318] bg-[#111318] text-white'
                              : 'border-slate-200 text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Color Layer Breakdown Summary */}
                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      3MF 内置颜色分层清单
                    </div>
                    <div className="space-y-1.5">
                      {breakdown.layers.map((layer) => (
                        <div
                          key={`${layer.slot}-${layer.name}`}
                          className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-b-0"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3.5 h-3.5 rounded-xs border border-black/15 shrink-0"
                              style={{ backgroundColor: layer.hex }}
                            />
                            <span className="font-medium text-slate-800 truncate">
                              槽位 {layer.slot} · {layer.name}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums text-slate-500 shrink-0">
                            L{layer.layerStart}–L{layer.layerEnd} ({layer.zStartMm}–{layer.zEndMm}mm)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>

        {/* Clean Below-the-Fold 3-Step Print Workflow Guide */}
        <section
          id="print-guide"
          className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          <div>
            <h2 className="text-sm font-bold text-[#111318]">01. 手机现场采集定位与航向</h2>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              用手机浏览器打开本站，点击「开启 GPS 与陀螺仪」并平持手机对准停机位机头停泊方向。待定位精度稳定后点击「锁定当前读数」，即可把实时经纬度与磁航向固化到标牌。
            </p>
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#111318]">02. ICAO 黄底黑字实体建模</h2>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              参照国际民航组织 Annex 14 机位标识规范，采用无自交航空几何字库实时生成水密 3D 网格，支持「浮雕分层」与「AMS 正面朝下平嵌」两种多色结构。
            </p>
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#111318]">03. 一键导入 Bambu Studio 打印</h2>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              导出的 .3MF 文件内置分色部件、<span className="font-mono">model_settings.config</span> 与 AMS 颜色预设。电脑端可直接协议唤起切片，手机端支持扫码将 3MF 传至电脑立即打印。
            </p>
          </div>
        </section>

        {/* Quiet Footer with Optional One-Click Cloudflare Pages ZIP Download (Visible in Dev/Preview) */}
        <footer className="mt-8 pt-5 border-t border-slate-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <div>Apron3D · 纯静态 ICAO 停机位标牌与多色 3MF 生成器</div>
          {cfZipAvailable && (
            <div className="flex items-center gap-3">
              {cfZipStatus && (
                <span className="font-mono tabular-nums text-slate-600">{cfZipStatus}</span>
              )}
              <button
                type="button"
                onClick={handleDownloadCloudflareZip}
                className="inline-flex items-center gap-1.5 font-semibold text-[#111318] hover:text-slate-700 underline underline-offset-4 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>下载 Cloudflare Pages 直接上传部署包 (.zip)</span>
              </button>
            </div>
          )}
        </footer>
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (< 8% mobile viewport height) */}
      <nav
        aria-label="移动端主导航"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-14">
          <button
            type="button"
            onClick={() => scrollToSection('sensors', 'workbench')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'sensors' ? 'text-[#111318]' : 'text-slate-500'
            }`}
          >
            <Compass className="w-5 h-5" />
            <span className="text-[10px] font-semibold">传感器</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('airports', 'workbench')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'airports' ? 'text-[#111318]' : 'text-slate-500'
            }`}
          >
            <Globe className="w-5 h-5" />
            <span className="text-[10px] font-semibold">机场库</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('spec', 'workbench')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'spec' ? 'text-[#111318]' : 'text-slate-500'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
            <span className="text-[10px] font-semibold">规范</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('print', 'workbench')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
              activeTab === 'print' ? 'text-[#111318]' : 'text-slate-500'
            }`}
          >
            <Layers className="w-5 h-5" />
            <span className="text-[10px] font-semibold">分层</span>
          </button>
          <button
            type="button"
            onClick={() => openBambuExport('bambu')}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[#111318] bg-[#F7C600]/25"
          >
            <Printer className="w-5 h-5" />
            <span className="text-[10px] font-bold">导出</span>
          </button>
        </div>
      </nav>

      {/* Bambu Studio One-Click Import & Export Modal */}
      <ExportModal
        open={exportModalOpen}
        config={config}
        initialAction={exportAction}
        onClose={() => setExportModalOpen(false)}
      />
    </div>
  );
}
