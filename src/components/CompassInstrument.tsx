import React, { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCardinal, normalizeHeading } from '../lib/geoFormat';

interface CompassInstrumentProps {
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  isLiveGyro: boolean;
  isLocked: boolean;
  onManualHeadingChange: (heading: number) => void;
}

/**
 * Interactive Aviation Horizontal Situation Indicator (HSI) Compass & Artificial Level Bubble.
 * Shows live mobile gyroscope heading + tilt level, and allows direct touch/mouse drag to dial heading manually.
 */
export const CompassInstrument: React.FC<CompassInstrumentProps> = ({
  headingDeg,
  pitchDeg,
  rollDeg,
  isLiveGyro,
  isLocked,
  onManualHeadingChange,
}) => {
  const { t } = useTranslation();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const normHeading = normalizeHeading(headingDeg);
  const paddedHeading = String(normHeading).padStart(3, '0');
  const cardinal = formatCardinal(normHeading);

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      // 0° = up (-Y), clockwise positive
      const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      onManualHeadingChange(normalizeHeading(angle));
    },
    [onManualHeadingChange]
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  // Clamp artificial level bubble inside inner reticle (±14px)
  const bubbleX = Math.max(-14, Math.min(14, (rollDeg / 45) * 14));
  const bubbleY = Math.max(-14, Math.min(14, (pitchDeg / 45) * 14));
  const isLevel = Math.abs(pitchDeg) < 8 && Math.abs(rollDeg) < 8;

  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[230px] aspect-square select-none touch-none">
        <svg
          ref={svgRef}
          viewBox="0 0 240 240"
          className="w-full h-full cursor-grab active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="slider"
          aria-label={t('compass.ariaLabel')}
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={normHeading}
        >
          {/* Outer Instrument Bezel */}
          <circle cx="120" cy="120" r="114" fill="#14171F" stroke="#2A313E" strokeWidth="2" />
          <circle cx="120" cy="120" r="104" fill="#1A1F29" stroke="#2F3746" strokeWidth="1" />

          {/* Rotating Compass Card (rotates counter-clockwise by heading so current heading aligns with top lubber line) */}
          <g transform={`rotate(${-normHeading} 120 120)`}>
            {ticks.map((deg) => {
              const isMajor = deg % 30 === 0;
              const isMid = deg % 10 === 0 && !isMajor;
              const rOuter = 101;
              const rInner = isMajor ? 89 : isMid ? 93 : 96;
              const rad = ((deg - 90) * Math.PI) / 180;
              const x1 = 120 + Math.cos(rad) * rOuter;
              const y1 = 120 + Math.sin(rad) * rOuter;
              const x2 = 120 + Math.cos(rad) * rInner;
              const y2 = 120 + Math.sin(rad) * rInner;

              return (
                <line
                  key={deg}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={deg === 0 ? '#F7C600' : isMajor ? '#E5E9F0' : '#647084'}
                  strokeWidth={deg === 0 ? 2.4 : isMajor ? 1.6 : 0.9}
                />
              );
            })}

            {/* Cardinal & 30-degree Aviation Labels (N, 03, 06, E, 12, 15, S, 21, 24, W, 30, 33) */}
            {[
              { deg: 0, label: 'N', accent: true },
              { deg: 30, label: '03', accent: false },
              { deg: 60, label: '06', accent: false },
              { deg: 90, label: 'E', accent: true },
              { deg: 120, label: '12', accent: false },
              { deg: 150, label: '15', accent: false },
              { deg: 180, label: 'S', accent: true },
              { deg: 210, label: '21', accent: false },
              { deg: 240, label: '24', accent: false },
              { deg: 270, label: 'W', accent: true },
              { deg: 300, label: '30', accent: false },
              { deg: 330, label: '33', accent: false },
            ].map((item) => {
              const rad = ((item.deg - 90) * Math.PI) / 180;
              const rText = 77;
              const tx = 120 + Math.cos(rad) * rText;
              const ty = 120 + Math.sin(rad) * rText;
              return (
                <text
                  key={item.deg}
                  x={tx}
                  y={ty}
                  fill={item.deg === 0 ? '#F7C600' : item.accent ? '#FFFFFF' : '#9AA4B4'}
                  fontSize={item.accent ? '12.5' : '9.5'}
                  fontWeight={item.accent ? '700' : '600'}
                  fontFamily="JetBrains Mono, monospace"
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${item.deg} ${tx} ${ty})`}
                >
                  {item.label}
                </text>
              );
            })}
          </g>

          {/* Fixed Top Lubber Triangle */}
          <polygon points="120,12 114,22 126,22" fill="#F7C600" />
          <line x1="120" y1="22" x2="120" y2="34" stroke="#F7C600" strokeWidth="2" />

          {/* Center Level Reticle & Aircraft Nose-In Silhouette */}
          <circle cx="120" cy="120" r="46" fill="#12161E" stroke="#2D3645" strokeWidth="1.2" />
          <circle cx="120" cy="120" r="18" fill="none" stroke="#2D3645" strokeDasharray="2 3" strokeWidth="1" />

          {/* Gyro Pitch/Roll Bubble Indicator */}
          {isLiveGyro && (
            <circle
              cx={120 + bubbleX}
              cy={120 + bubbleY}
              r="5"
              fill={isLevel ? '#22C55E' : '#F7C600'}
              fillOpacity="0.35"
              stroke={isLevel ? '#4ADE80' : '#F7C600'}
              strokeWidth="1.2"
            />
          )}

          {/* Fixed Aircraft Nose Symbol (Points toward top lubber line) */}
          <path
            d="M120 96 L122.5 106 L136 115 L136 119 L122.5 114 L122 128 L128 133 L128 136 L120 133.5 L112 136 L112 133 L118 128 L117.5 114 L104 119 L104 115 L117.5 106 Z"
            fill="#F7C600"
          />

          {/* Digital Heading Box at Bottom */}
          <rect x="82" y="150" width="76" height="24" rx="4" fill="#0B0E14" stroke="#364052" strokeWidth="1" />
          <text
            x="120"
            y="163"
            fill="#FFFFFF"
            fontSize="13"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            textAnchor="middle"
            dominantBaseline="central"
          >
            {paddedHeading}° {cardinal}
          </text>
        </svg>
      </div>

      <div className="mt-2 flex items-center justify-center gap-2 text-xs text-slate-500">
        <span>
          {isLiveGyro
            ? isLocked
              ? t('compass.gyroLocked')
              : t('compass.gyroLiveTracking')
            : t('compass.manualHint')}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">
          {t('compass.tiltReadout', { pitch: Math.round(pitchDeg), roll: Math.round(rollDeg) })}
        </span>
      </div>
    </div>
  );
};
