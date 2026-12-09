import type { AirportStandPreset, ColorScheme, ColorSchemeId, CoordinateFormat, HeadingReference, LayerSliceInfo, SignConfig } from '../types/sign';

export const COLOR_SCHEMES: Record<ColorSchemeId, ColorScheme> = {
  'icao-yellow-black': {
    id: 'icao-yellow-black',
    label: 'ICAO 标准黄底黑字',
    subtitle: 'Annex 14 航空黄 + 哑光炭黑（2色 AMS）',
    labelKey: 'schemes.icaoYellowBlack.label',
    subtitleKey: 'schemes.icaoYellowBlack.subtitle',
    base: {
      slot: 1,
      name: '航空警示黄',
      nameKey: 'schemes.filament.aviationYellow',
      inlayLayerNameKey: 'schemes.layers.aviationYellowInlay',
      bambuMaterial: 'Bambu PLA Basic Sunflower Yellow',
      hex: '#F7C600',
      role: 'base',
    },
    legend: {
      slot: 2,
      name: '哑光炭黑',
      nameKey: 'schemes.filament.matteCharcoal',
      inlayLayerNameKey: 'schemes.layers.matteCharcoalInlay',
      bambuMaterial: 'Bambu PLA Matte Charcoal',
      hex: '#18181B',
      role: 'legend',
    },
  },
  'amber-carbon': {
    id: 'amber-carbon',
    label: '机坪琥珀黄 / 碳纤黑',
    subtitle: '高对比工程暖黄 + 哑光黑（2色 AMS）',
    labelKey: 'schemes.amberCarbon.label',
    subtitleKey: 'schemes.amberCarbon.subtitle',
    base: {
      slot: 1,
      name: '工程琥珀黄',
      nameKey: 'schemes.filament.engineeringAmber',
      inlayLayerNameKey: 'schemes.layers.engineeringAmberInlay',
      bambuMaterial: 'Bambu PLA Basic Gold/Amber',
      hex: '#F2A900',
      role: 'base',
    },
    legend: {
      slot: 2,
      name: '碳纤哑黑',
      nameKey: 'schemes.filament.carbonMatteBlack',
      inlayLayerNameKey: 'schemes.layers.carbonMatteBlackInlay',
      bambuMaterial: 'Bambu PLA-CF Black',
      hex: '#141518',
      role: 'legend',
    },
  },
  'icao-tricolor': {
    id: 'icao-tricolor',
    label: '三色航向高亮版',
    subtitle: '航空黄底 + 黑字 + 安全红航向标识（3色 AMS）',
    labelKey: 'schemes.icaoTricolor.label',
    subtitleKey: 'schemes.icaoTricolor.subtitle',
    base: {
      slot: 1,
      name: '航空警示黄',
      nameKey: 'schemes.filament.aviationYellow',
      inlayLayerNameKey: 'schemes.layers.aviationYellowInlay',
      bambuMaterial: 'Bambu PLA Basic Sunflower Yellow',
      hex: '#F7C600',
      role: 'base',
    },
    legend: {
      slot: 2,
      name: '哑光炭黑',
      nameKey: 'schemes.filament.matteCharcoal',
      inlayLayerNameKey: 'schemes.layers.matteCharcoalInlay',
      bambuMaterial: 'Bambu PLA Matte Charcoal',
      hex: '#18181B',
      role: 'legend',
    },
    accent: {
      slot: 3,
      name: '航空安全红',
      nameKey: 'schemes.filament.aviationSafetyRed',
      inlayLayerNameKey: 'schemes.layers.aviationSafetyRedInlay',
      bambuMaterial: 'Bambu PLA Basic Red',
      hex: '#D62828',
      role: 'accent',
    },
  },
};

export const AIRPORT_PRESETS: AirportStandPreset[] = [
  {
    id: 'zspd-204',
    airportName: '上海浦东 T2',
    airportNameKey: 'presets.zspd',
    icaoCode: 'ZSPD',
    standId: '204',
    subLabel: 'CODE E',
    latitude: 31.14431,
    longitude: 121.80828,
    headingDeg: 172,
    elevationMeters: 4,
  },
  {
    id: 'zbaa-512',
    airportName: '北京首都 T3',
    airportNameKey: 'presets.zbaa',
    icaoCode: 'ZBAA',
    standId: '512',
    subLabel: 'CODE E',
    latitude: 40.07246,
    longitude: 116.60312,
    headingDeg: 358,
    elevationMeters: 35,
  },
  {
    id: 'vhhh-n28',
    airportName: '香港赤鱲角',
    airportNameKey: 'presets.vhhh',
    icaoCode: 'VHHH',
    standId: 'N28',
    subLabel: 'MAX B77W',
    latitude: 22.31348,
    longitude: 113.93645,
    headingDeg: 74,
    elevationMeters: 9,
  },
  {
    id: 'zggg-122',
    airportName: '广州白云 T2',
    airportNameKey: 'presets.zggg',
    icaoCode: 'ZGGG',
    standId: '122',
    subLabel: 'CODE C',
    latitude: 23.39586,
    longitude: 113.29879,
    headingDeg: 19,
    elevationMeters: 15,
  },
  {
    id: 'rjtt-108',
    airportName: '东京羽田 T3',
    airportNameKey: 'presets.rjtt',
    icaoCode: 'RJTT',
    standId: '108',
    subLabel: 'CODE E',
    latitude: 35.54463,
    longitude: 139.76792,
    headingDeg: 336,
    elevationMeters: 6,
  },
];

export const DEFAULT_SIGN_CONFIG: SignConfig = {
  standId: '204',
  icaoCode: 'ZSPD',
  subLabel: 'CODE E',
  latitude: 31.14431,
  longitude: 121.80828,
  headingDeg: 172,
  headingRef: 'M',
  magneticDeclination: 0,
  elevationMeters: 4,
  coordFormat: 'ddm',
  layout: 'standard-split',
  printMode: 'relief',
  colorScheme: 'icao-yellow-black',
  widthMm: 180,
  heightMm: 80,
  baseThicknessMm: 2.4,
  legendHeightMm: 0.8,
  cornerRadiusMm: 5,
  layerHeightMm: 0.2,
  mounting: 'corners-4',
  showHeadingArrow: true,
  showAircraftGlyph: true,
  showBorderFrame: true,
};

export function normalizeHeading(deg: number): number {
  const mod = ((deg % 360) + 360) % 360;
  return Math.round(mod) % 360;
}

export function getDisplayHeading(deg: number, declination: number, ref: HeadingReference): number {
  // If user wants True heading from magnetic compass, add declination
  const adjusted = ref === 'T' ? deg + declination : deg;
  return normalizeHeading(adjusted);
}

export function formatHeadingCode(deg: number, ref: HeadingReference): string {
  const norm = normalizeHeading(deg);
  const padded = String(norm).padStart(3, '0');
  return `${padded}°${ref}`;
}

export function formatCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(normalizeHeading(deg) / 45) % 8;
  return dirs[idx];
}

export function formatCoordinate(
  value: number,
  isLat: boolean,
  format: CoordinateFormat
): string {
  const clamped = isLat
    ? Math.max(-90, Math.min(90, value))
    : Math.max(-180, Math.min(180, value));
  const hemi = isLat ? (clamped >= 0 ? 'N' : 'S') : clamped >= 0 ? 'E' : 'W';
  const absVal = Math.abs(clamped);
  const degPad = isLat ? 2 : 3;

  if (format === 'dd') {
    return `${hemi}${absVal.toFixed(4)}°`;
  }

  const deg = Math.floor(absVal);
  const minFloat = (absVal - deg) * 60;

  if (format === 'ddm') {
    const degStr = String(deg).padStart(degPad, '0');
    const minInt = Math.floor(minFloat);
    const minFrac = (minFloat - minInt).toFixed(2).slice(1); // .XX
    const minStr = `${String(minInt).padStart(2, '0')}${minFrac}`;
    return `${hemi}${degStr}°${minStr}'`;
  }

  // DMS
  const min = Math.floor(minFloat);
  const sec = (minFloat - min) * 60;
  const degStr = String(deg).padStart(degPad, '0');
  const minStr = String(min).padStart(2, '0');
  const secInt = Math.floor(sec);
  const secFrac = (sec - secInt).toFixed(1).slice(1);
  const secStr = `${String(secInt).padStart(2, '0')}${secFrac}`;
  return `${hemi}${degStr}°${minStr}'${secStr}"`;
}

export function sanitizeAviationText(input: string, maxLen = 14): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9\s\-./:°'"+]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function calculateLayerBreakdown(config: SignConfig): {
  layers: LayerSliceInfo[];
  totalHeightMm: number;
  totalLayers: number;
  totalGrams: number;
  pauseLayerForSingleExtruder: number | null;
} {
  const scheme = COLOR_SCHEMES[config.colorScheme];
  const lh = Math.max(0.08, config.layerHeightMm);
  const areaCm2 = (config.widthMm * config.heightMm) / 100;
  // PLA density ~1.24 g/cm³, effective fill factor ~0.68 with walls + 20% infill
  const effectiveDensity = 1.24 * 0.68;

  if (config.printMode === 'relief') {
    const baseLayers = Math.max(1, Math.round(config.baseThicknessMm / lh));
    const legendLayers = Math.max(1, Math.round(config.legendHeightMm / lh));
    const totalHeightMm = Number((config.baseThicknessMm + config.legendHeightMm).toFixed(2));
    const baseGrams = Number((areaCm2 * (config.baseThicknessMm / 10) * effectiveDensity).toFixed(1));
    const legendCoverage = scheme.accent ? 0.22 : 0.26;
    const legendGrams = Number(
      (areaCm2 * (config.legendHeightMm / 10) * effectiveDensity * legendCoverage).toFixed(1)
    );

    const layers: LayerSliceInfo[] = [
      {
        slot: scheme.base.slot,
        name: scheme.base.name,
        nameKey: scheme.base.nameKey,
        hex: scheme.base.hex,
        zStartMm: 0,
        zEndMm: Number(config.baseThicknessMm.toFixed(2)),
        layerStart: 1,
        layerEnd: baseLayers,
        estimatedGrams: Math.max(1.0, baseGrams),
      },
      {
        slot: scheme.legend.slot,
        name: scheme.legend.name,
        nameKey: scheme.legend.nameKey,
        hex: scheme.legend.hex,
        zStartMm: Number(config.baseThicknessMm.toFixed(2)),
        zEndMm: totalHeightMm,
        layerStart: baseLayers + 1,
        layerEnd: baseLayers + legendLayers,
        estimatedGrams: Math.max(0.5, legendGrams),
      },
    ];

    if (scheme.accent) {
      const accentGrams = Number(
        (areaCm2 * (config.legendHeightMm / 10) * effectiveDensity * 0.05).toFixed(1)
      );
      layers.push({
        slot: scheme.accent.slot,
        name: scheme.accent.name,
        nameKey: scheme.accent.nameKey,
        hex: scheme.accent.hex,
        zStartMm: Number(config.baseThicknessMm.toFixed(2)),
        zEndMm: totalHeightMm,
        layerStart: baseLayers + 1,
        layerEnd: baseLayers + legendLayers,
        estimatedGrams: Math.max(0.3, accentGrams),
      });
    }

    const totalGrams = Number(layers.reduce((sum, l) => sum + l.estimatedGrams, 0).toFixed(1));
    return {
      layers,
      totalHeightMm,
      totalLayers: baseLayers + legendLayers,
      totalGrams,
      pauseLayerForSingleExtruder: baseLayers + 1,
    };
  }

  // Flush inlay mode: total thickness = baseThicknessMm; top legendHeightMm is inlaid
  const inlayDepth = Math.min(config.legendHeightMm, Math.max(0.4, config.baseThicknessMm - 0.8));
  const backingThickness = Number((config.baseThicknessMm - inlayDepth).toFixed(2));
  const backingLayers = Math.max(1, Math.round(backingThickness / lh));
  const inlayLayers = Math.max(1, Math.round(inlayDepth / lh));
  const totalLayers = backingLayers + inlayLayers;

  const baseGrams = Number(
    (areaCm2 * ((backingThickness + inlayDepth * 0.74) / 10) * effectiveDensity).toFixed(1)
  );
  const legendGrams = Number(
    (areaCm2 * ((inlayDepth * 0.24) / 10) * effectiveDensity).toFixed(1)
  );

  const layers: LayerSliceInfo[] = [
    {
      slot: scheme.base.slot,
      name: `${scheme.base.name}（主体+平嵌底）`,
      nameKey: scheme.base.inlayLayerNameKey,
      hex: scheme.base.hex,
      zStartMm: 0,
      zEndMm: Number(config.baseThicknessMm.toFixed(2)),
      layerStart: 1,
      layerEnd: totalLayers,
      estimatedGrams: Math.max(1.0, baseGrams),
    },
    {
      slot: scheme.legend.slot,
      name: `${scheme.legend.name}（顶面平嵌）`,
      nameKey: scheme.legend.inlayLayerNameKey,
      hex: scheme.legend.hex,
      zStartMm: backingThickness,
      zEndMm: Number(config.baseThicknessMm.toFixed(2)),
      layerStart: backingLayers + 1,
      layerEnd: totalLayers,
      estimatedGrams: Math.max(0.4, legendGrams),
    },
  ];

  if (scheme.accent) {
    layers.push({
      slot: scheme.accent.slot,
      name: `${scheme.accent.name}（航向平嵌）`,
      nameKey: scheme.accent.inlayLayerNameKey,
      hex: scheme.accent.hex,
      zStartMm: backingThickness,
      zEndMm: Number(config.baseThicknessMm.toFixed(2)),
      layerStart: backingLayers + 1,
      layerEnd: totalLayers,
      estimatedGrams: 0.4,
    });
  }

  const totalGrams = Number(layers.reduce((sum, l) => sum + l.estimatedGrams, 0).toFixed(1));
  return {
    layers,
    totalHeightMm: Number(config.baseThicknessMm.toFixed(2)),
    totalLayers,
    totalGrams,
    pauseLayerForSingleExtruder: null, // Inlay requires AMS multi-material on same Z layers
  };
}
