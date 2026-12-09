import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { SignConfig } from '../types/sign';
import { shapeToSvgPath } from '../lib/aviationFont';
import { calculateLayerBreakdown, COLOR_SCHEMES } from '../lib/geoFormat';
import { buildSign2DPlan } from '../lib/signGeometry';

interface Blueprint2DProps {
  config: SignConfig;
}

/**
 * Precision 2D ICAO Technical Engineering Drawing & Layer Cross-Section View.
 * Renders the exact vector contours that are extruded into the 3D WebGL model and 3MF file.
 */
export const Blueprint2D: React.FC<Blueprint2DProps> = ({ config }) => {
  const { t } = useTranslation();
  const plan = useMemo(() => buildSign2DPlan(config), [config]);
  const scheme = COLOR_SCHEMES[config.colorScheme];
  const breakdown = useMemo(() => calculateLayerBreakdown(config), [config]);

  const W = config.widthMm;
  const H = config.heightMm;
  const padX = Math.max(26, W * 0.16);
  const padY = Math.max(24, H * 0.28);
  const viewW = W + padX * 2;
  const viewH = H + padY * 2;
  const originX = -viewW * 0.5;
  const originY = -viewH * 0.5;

  const platePath = useMemo(() => shapeToSvgPath(plan.plateShape, 0), [plan.plateShape]);
  const borderPath = useMemo(
    () => (plan.borderShape ? shapeToSvgPath(plan.borderShape, 0) : null),
    [plan.borderShape]
  );
  const legendPaths = useMemo(
    () => plan.legendShapes.map((s) => shapeToSvgPath(s, 0)),
    [plan.legendShapes]
  );
  const accentPaths = useMemo(
    () => plan.accentShapes.map((s) => shapeToSvgPath(s, 0)),
    [plan.accentShapes]
  );

  return (
    <div className="w-full h-full flex flex-col justify-between bg-[#151921] text-slate-200 p-4 sm:p-6 overflow-y-auto">
      {/* Top Blueprint Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-b border-slate-700/70 pb-3">
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span className="text-slate-200 font-semibold">{t('blueprint.drawingTitle')}</span>
          <span aria-hidden="true">·</span>
          <span>{t('blueprint.scaleLabel')}</span>
        </div>
        <div className="font-mono tabular-nums text-slate-300">
          {W} × {H} × {breakdown.totalHeightMm} mm ({config.printMode === 'inlay' ? t('blueprint.modeInlay') : t('blueprint.modeRelief')})
        </div>
      </div>

      {/* Main 2D Vector Sign with CAD Dimension Callouts */}
      <div className="flex-1 flex items-center justify-center py-4 min-h-[220px]">
        <svg
          viewBox={`${originX} ${originY} ${viewW} ${viewH}`}
          className="w-full h-full max-h-[340px]"
          role="img"
          aria-label={t('blueprint.drawingAria')}
        >
          <defs>
            <pattern id="bpGrid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#222834" strokeWidth="0.35" />
            </pattern>
          </defs>

          <rect x={originX} y={originY} width={viewW} height={viewH} fill="url(#bpGrid)" />

          {/* Plate Base (Yellow) */}
          <path
            d={platePath}
            fill={scheme.base.hex}
            fillRule="evenodd"
            stroke="#0A0C10"
            strokeWidth="0.6"
          />

          {/* Border Frame */}
          {borderPath && (
            <path d={borderPath} fill={scheme.legend.hex} fillRule="evenodd" />
          )}

          {/* Legend Text & Dividers */}
          {legendPaths.map((d, idx) => (
            <path key={`leg-${idx}`} d={d} fill={scheme.legend.hex} fillRule="evenodd" />
          ))}

          {/* Optional Accent Layer */}
          {scheme.accent &&
            accentPaths.map((d, idx) => (
              <path key={`acc-${idx}`} d={d} fill={scheme.accent!.hex} fillRule="evenodd" />
            ))}

          {/* Mounting Hole Crosshairs */}
          {plan.mountingHoles.map((h, i) => (
            <g key={`hole-${i}`} stroke="#94A3B8" strokeWidth="0.45">
              <line x1={h.x - h.r - 2} y1={-h.y} x2={h.x + h.r + 2} y2={-h.y} />
              <line x1={h.x} y1={-h.y - h.r - 2} x2={h.x} y2={-h.y + h.r + 2} />
            </g>
          ))}

          {/* Width Dimension Line (Top) */}
          <g stroke="#94A3B8" strokeWidth="0.55" fill="#CBD5E1">
            <line x1={-W * 0.5} y1={-H * 0.5 - 3} x2={-W * 0.5} y2={-H * 0.5 - 14} />
            <line x1={W * 0.5} y1={-H * 0.5 - 3} x2={W * 0.5} y2={-H * 0.5 - 14} />
            <line x1={-W * 0.5} y1={-H * 0.5 - 10} x2={W * 0.5} y2={-H * 0.5 - 10} />
            <text
              x={0}
              y={-H * 0.5 - 13}
              fontSize={Math.max(5.5, Math.min(8, W * 0.042))}
              fontFamily="JetBrains Mono, monospace"
              textAnchor="middle"
              stroke="none"
            >
              {W.toFixed(1)} mm
            </text>
          </g>

          {/* Height Dimension Line (Right) */}
          <g stroke="#94A3B8" strokeWidth="0.55" fill="#CBD5E1">
            <line x1={W * 0.5 + 3} y1={-H * 0.5} x2={W * 0.5 + 14} y2={-H * 0.5} />
            <line x1={W * 0.5 + 3} y1={H * 0.5} x2={W * 0.5 + 14} y2={H * 0.5} />
            <line x1={W * 0.5 + 10} y1={-H * 0.5} x2={W * 0.5 + 10} y2={H * 0.5} />
            <text
              x={W * 0.5 + 13}
              y={0}
              fontSize={Math.max(5.5, Math.min(8, W * 0.042))}
              fontFamily="JetBrains Mono, monospace"
              textAnchor="middle"
              dominantBaseline="central"
              transform={`rotate(90 ${W * 0.5 + 13} 0)`}
              stroke="none"
            >
              {H.toFixed(1)} mm
            </text>
          </g>
        </svg>
      </div>

      {/* Z-Axis Layer Cross-Section Schematic */}
      <div className="border-t border-slate-700/70 pt-3">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span>{t('blueprint.layerSectionTitle', { layerHeight: config.layerHeightMm })}</span>
          <span className="font-mono tabular-nums text-slate-300">
            {t('blueprint.totalLayersSummary', {
              layers: breakdown.totalLayers,
              height: breakdown.totalHeightMm,
            })}
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          {config.printMode === 'relief' ? (
            <>
              <div className="flex items-center gap-3">
                <div className="w-28 text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                  Z {config.baseThicknessMm.toFixed(1)}–{breakdown.totalHeightMm.toFixed(1)}mm
                </div>
                <div className="flex-1 h-4 flex items-center gap-1.5 px-4">
                  <div
                    className="h-full w-6 rounded-t-xs border border-slate-500/40"
                    style={{ backgroundColor: scheme.legend.hex }}
                  />
                  <div
                    className="h-full flex-1 rounded-t-xs border border-slate-500/40"
                    style={{ backgroundColor: scheme.legend.hex }}
                  />
                  {scheme.accent && (
                    <div
                      className="h-full w-10 rounded-t-xs"
                      style={{ backgroundColor: scheme.accent.hex }}
                    />
                  )}
                  <div
                    className="h-full w-6 rounded-t-xs border border-slate-500/40"
                    style={{ backgroundColor: scheme.legend.hex }}
                  />
                </div>
                <div className="text-[11px] text-slate-300 shrink-0">
                  {t('blueprint.reliefLegendLayer', { slots: scheme.accent ? '2/3' : '2' })}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-28 text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                  Z 0.0–{config.baseThicknessMm.toFixed(1)}mm
                </div>
                <div
                  className="flex-1 h-5 rounded-xs"
                  style={{ backgroundColor: scheme.base.hex }}
                />
                <div className="text-[11px] text-slate-300 shrink-0">
                  {t('blueprint.reliefBaseLayer')}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <div className="w-28 text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                  {t('blueprint.inlayTopLayer')}
                </div>
                <div className="flex-1 h-4 flex overflow-hidden rounded-t-xs">
                  <div className="w-6 h-full" style={{ backgroundColor: scheme.base.hex }} />
                  <div className="w-4 h-full" style={{ backgroundColor: scheme.legend.hex }} />
                  <div className="flex-1 h-full" style={{ backgroundColor: scheme.base.hex }} />
                  <div className="w-16 h-full" style={{ backgroundColor: scheme.legend.hex }} />
                  <div className="flex-1 h-full" style={{ backgroundColor: scheme.base.hex }} />
                  {scheme.accent && (
                    <div className="w-8 h-full" style={{ backgroundColor: scheme.accent.hex }} />
                  )}
                  <div className="w-4 h-full" style={{ backgroundColor: scheme.legend.hex }} />
                  <div className="w-6 h-full" style={{ backgroundColor: scheme.base.hex }} />
                </div>
                <div className="text-[11px] text-slate-300 shrink-0">
                  {t('blueprint.inlaySameLayerLegend')}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-28 text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                  {t('blueprint.inlayBaseLayer')}
                </div>
                <div
                  className="flex-1 h-5 rounded-b-xs"
                  style={{ backgroundColor: scheme.base.hex }}
                />
                <div className="text-[11px] text-slate-300 shrink-0">
                  {t('blueprint.inlayBackplate')}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
