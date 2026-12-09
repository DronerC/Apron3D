export type CoordinateFormat = 'ddm' | 'dms' | 'dd';

export type SignLayoutStyle = 'standard-split' | 'apron-square' | 'compact-plate';

export type PrintConstructionMode = 'relief' | 'inlay';

export type MountingStyle = 'none' | 'corners-4' | 'sides-2' | 'keychain';

export type ColorSchemeId = 'icao-yellow-black' | 'amber-carbon' | 'icao-tricolor';

export type HeadingReference = 'M' | 'T';

export interface FilamentSlotSpec {
  slot: number;
  /** 写入导出 .3mf 的稳定名称，不随界面语言变化 / Stable name written into exported .3mf */
  name: string;
  /** 界面展示用 i18n 键 / i18n key for UI display */
  nameKey: string;
  /** 平嵌模式下该槽位分层名称的 i18n 键 / i18n key for the inlay layer name */
  inlayLayerNameKey: string;
  bambuMaterial: string;
  hex: string;
  role: 'base' | 'legend' | 'accent';
}

export interface ColorScheme {
  id: ColorSchemeId;
  label: string;
  subtitle: string;
  /** 界面展示用 i18n 键 / i18n key for UI display */
  labelKey: string;
  subtitleKey: string;
  base: FilamentSlotSpec;
  legend: FilamentSlotSpec;
  accent?: FilamentSlotSpec;
}

export interface SignConfig {
  standId: string;
  icaoCode: string;
  subLabel: string;
  latitude: number;
  longitude: number;
  headingDeg: number;
  headingRef: HeadingReference;
  magneticDeclination: number;
  elevationMeters: number | null;
  coordFormat: CoordinateFormat;
  layout: SignLayoutStyle;
  printMode: PrintConstructionMode;
  colorScheme: ColorSchemeId;
  widthMm: number;
  heightMm: number;
  baseThicknessMm: number;
  legendHeightMm: number;
  cornerRadiusMm: number;
  layerHeightMm: number;
  mounting: MountingStyle;
  showHeadingArrow: boolean;
  showAircraftGlyph: boolean;
  showBorderFrame: boolean;
}

export type SensorPermissionStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unsupported'
  | 'error';

export interface TelemetryState {
  gpsStatus: SensorPermissionStatus;
  gpsError: string | null;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  accuracy: number | null;
  gpsUpdatedAt: number | null;

  gyroStatus: SensorPermissionStatus;
  gyroError: string | null;
  heading: number | null;
  isAbsoluteHeading: boolean;
  pitch: number; // beta (-180..180)
  roll: number; // gamma (-90..90)

  locked: boolean;
}

export interface LayerSliceInfo {
  slot: number;
  name: string;
  /** 界面展示用 i18n 键 / i18n key for UI display */
  nameKey: string;
  hex: string;
  zStartMm: number;
  zEndMm: number;
  layerStart: number;
  layerEnd: number;
  estimatedGrams: number;
}

export interface AirportStandPreset {
  id: string;
  airportName: string;
  /** 界面展示用 i18n 键 / i18n key for UI display */
  airportNameKey: string;
  icaoCode: string;
  standId: string;
  subLabel: string;
  latitude: number;
  longitude: number;
  headingDeg: number;
  elevationMeters: number;
}
