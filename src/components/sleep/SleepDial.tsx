import React, { useCallback, useId, useRef } from 'react';
import type { SleepQuality } from '../../types/planner';
import { DotMatrixNumber } from '../ui/DotMatrixNumber';

export const MIN_SLEEP_HOURS = 4;
export const MAX_SLEEP_HOURS = 12;
const START_ANGLE_DEG = -195;
const SWEEP_ANGLE_DEG = 210;
const TICK_COUNT = 45;

const CX = 180;
const CY = 178;
const TICK_INNER_R = 98;
const TICK_OUTER_R = 116;
const TICK_MAJOR_OUTER_R = 121;
const HANDLE_R = 107;
const WEDGE_R = 116;

export function deriveSleepQuality(hours: number): SleepQuality {
  if (hours < 6) return 'poor';
  if (hours < 7) return 'fair';
  if (hours < 8) return 'good';
  return 'great';
}

export function formatSleepQualityLabel(quality: SleepQuality): string {
  switch (quality) {
    case 'poor':
      return 'Poor';
    case 'fair':
      return 'Fair';
    case 'good':
      return 'Good';
    case 'great':
      return 'Great';
  }
}

export function formatHoursDisplay(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export interface SleepDialProps {
  hours: number;
  onChange: (nextHours: number) => void;
}

const QUALITY_ARC_LABELS: Array<{
  quality: SleepQuality;
  label: string;
  angleDeg: number;
}> = [
  { quality: 'poor', label: 'Poor', angleDeg: -183 },
  { quality: 'fair', label: 'Fair', angleDeg: -130 },
  { quality: 'good', label: 'Good', angleDeg: -50 },
  { quality: 'great', label: 'Great', angleDeg: 3 },
];

export const SleepDial: React.FC<SleepDialProps> = ({ hours, onChange }) => {
  const uid = useId().replace(/:/g, '');
  const wedgeGradId = `sleep-wedge-${uid}`;
  const handleGlowId = `sleep-handle-${uid}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const clampedHours = Math.min(
    MAX_SLEEP_HOURS,
    Math.max(MIN_SLEEP_HOURS, hours)
  );
  const displayHours = formatHoursDisplay(hours);
  const activeQuality = deriveSleepQuality(hours);
  const qualityLabel = formatSleepQualityLabel(activeQuality);

  const ratio =
    (clampedHours - MIN_SLEEP_HOURS) / (MAX_SLEEP_HOURS - MIN_SLEEP_HOURS);
  const activeAngleDeg = START_ANGLE_DEG + ratio * SWEEP_ANGLE_DEG;
  const activeAngleRad = (activeAngleDeg * Math.PI) / 180;
  const startAngleRad = (START_ANGLE_DEG * Math.PI) / 180;

  const handleX = CX + HANDLE_R * Math.cos(activeAngleRad);
  const handleY = CY + HANDLE_R * Math.sin(activeAngleRad);

  const wedgeStartX = CX + WEDGE_R * Math.cos(startAngleRad);
  const wedgeStartY = CY + WEDGE_R * Math.sin(startAngleRad);
  const wedgeEndX = CX + WEDGE_R * Math.cos(activeAngleRad);
  const wedgeEndY = CY + WEDGE_R * Math.sin(activeAngleRad);
  const sweepDeg = activeAngleDeg - START_ANGLE_DEG;
  const largeArcFlag = sweepDeg > 180 ? 1 : 0;

  const wedgePath =
    sweepDeg > 0.5
      ? `M ${CX} ${CY} L ${wedgeStartX} ${wedgeStartY} A ${WEDGE_R} ${WEDGE_R} 0 ${largeArcFlag} 1 ${wedgeEndX} ${wedgeEndY} Z`
      : '';

  const updateFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const sx = ((clientX - rect.left) / rect.width) * 360;
      const sy = ((clientY - rect.top) / rect.height) * 245;

      let deg = (Math.atan2(sy - CY, sx - CX) * 180) / Math.PI;
      if (deg > 90) {
        deg -= 360;
      }
      const clampedDeg = Math.min(
        START_ANGLE_DEG + SWEEP_ANGLE_DEG,
        Math.max(START_ANGLE_DEG, deg)
      );
      const nextRatio = (clampedDeg - START_ANGLE_DEG) / SWEEP_ANGLE_DEG;
      const rawHours =
        MIN_SLEEP_HOURS + nextRatio * (MAX_SLEEP_HOURS - MIN_SLEEP_HOURS);
      const snapped = Math.round(rawHours * 4) / 4;
      const next = Math.min(
        MAX_SLEEP_HOURS,
        Math.max(MIN_SLEEP_HOURS, snapped)
      );
      onChange(next);
    },
    [onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    draggingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported in synthetic events
    }
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    draggingRef.current = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let nextHours: number | null = null;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        nextHours = clampedHours + 0.25;
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        nextHours = clampedHours - 0.25;
        break;
      case 'PageUp':
        nextHours = clampedHours + 1;
        break;
      case 'PageDown':
        nextHours = clampedHours - 1;
        break;
      case 'Home':
        nextHours = MIN_SLEEP_HOURS;
        break;
      case 'End':
        nextHours = MAX_SLEEP_HOURS;
        break;
      default:
        return;
    }
    e.preventDefault();
    const clamped = Math.min(
      MAX_SLEEP_HOURS,
      Math.max(MIN_SLEEP_HOURS, Math.round(nextHours * 4) / 4)
    );
    onChange(clamped);
  };

  return (
    <div className="relative mx-auto w-full max-w-[360px] flex flex-col items-center">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Sleep duration"
        aria-valuemin={MIN_SLEEP_HOURS}
        aria-valuemax={MAX_SLEEP_HOURS}
        aria-valuenow={clampedHours}
        aria-valuetext={`${displayHours} hours, ${qualityLabel}`}
        onKeyDown={handleKeyDown}
        className="relative w-full rounded-3xl p-1 focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 focus-visible:shadow-[0_0_0_5px_var(--focus-ring-glow)] cursor-grab active:cursor-grabbing"
      >
        <svg
          ref={svgRef}
          viewBox="0 0 360 245"
          className="w-full h-auto select-none touch-none overflow-visible"
          aria-hidden="true"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <defs>
            <radialGradient
              id={wedgeGradId}
              cx={CX}
              cy={CY}
              r={WEDGE_R}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="rgba(196, 181, 253, 0.08)" />
              <stop offset="55%" stopColor="rgba(196, 181, 253, 0.34)" />
              <stop offset="100%" stopColor="rgba(255, 179, 217, 0.56)" />
            </radialGradient>
            <filter
              id={handleGlowId}
              x="-50%"
              y="-50%"
              width="200%"
              height="200%"
            >
              <feDropShadow
                dx="0"
                dy="0"
                stdDeviation="5"
                floodColor="#FFFFFF"
                floodOpacity="0.85"
              />
            </filter>
          </defs>

          {/* Translucent glowing wedge up to current handle */}
          {wedgePath && <path d={wedgePath} fill={`url(#${wedgeGradId})`} />}

          {/* Glowing radius beam to handle */}
          <line
            x1={CX}
            y1={CY}
            x2={handleX}
            y2={handleY}
            stroke="rgba(255, 255, 255, 0.65)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {/* 45 Radial Ticks */}
          {Array.from({ length: TICK_COUNT }, (_, idx) => {
            const t = idx / (TICK_COUNT - 1);
            const deg = START_ANGLE_DEG + t * SWEEP_ANGLE_DEG;
            const rad = (deg * Math.PI) / 180;
            const isMajor = idx % 11 === 0;
            const outerR = isMajor ? TICK_MAJOR_OUTER_R : TICK_OUTER_R;
            const x1 = CX + TICK_INNER_R * Math.cos(rad);
            const y1 = CY + TICK_INNER_R * Math.sin(rad);
            const x2 = CX + outerR * Math.cos(rad);
            const y2 = CY + outerR * Math.sin(rad);
            const isFilled = t <= ratio + 0.004;

            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={
                  isFilled
                    ? 'rgba(255, 255, 255, 0.96)'
                    : 'rgba(255, 255, 255, 0.28)'
                }
                strokeWidth={isFilled ? 2.4 : 1.7}
                strokeLinecap="round"
              />
            );
          })}

          {/* Drag Thumb Handle */}
          <circle
            cx={handleX}
            cy={handleY}
            r={14}
            fill="rgba(255, 255, 255, 0.25)"
            stroke="rgba(255, 255, 255, 0.7)"
            strokeWidth="1.5"
          />
          <circle
            cx={handleX}
            cy={handleY}
            r={8.5}
            fill="#FFFFFF"
            filter={`url(#${handleGlowId})`}
          />
          <circle cx={handleX} cy={handleY} r={3} fill="#7B1345" />
        </svg>

        {/* Quality labels positioned around the arc */}
        {QUALITY_ARC_LABELS.map((item) => {
          const rad = (item.angleDeg * Math.PI) / 180;
          const labelR = 148;
          const lx = CX + labelR * Math.cos(rad);
          const ly = CY + labelR * Math.sin(rad);
          const isActive = activeQuality === item.quality;
          return (
            <span
              key={item.quality}
              aria-current={isActive ? 'true' : undefined}
              style={{
                left: `${(lx / 360) * 100}%`,
                top: `${(ly / 245) * 100}%`,
              }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-[11px] sm:text-xs transition-all rounded-full px-2 py-0.5 ${
                isActive
                  ? 'bg-white/22 border border-white/45 text-white font-bold shadow-[0_0_12px_rgba(255,255,255,0.35)]'
                  : 'text-white/65 font-medium'
              }`}
            >
              {item.label}
            </span>
          );
        })}

        {/* Center Dot-Matrix Hours Readout */}
        <div
          style={{
            left: '50%',
            top: `${(CY / 245) * 100}%`,
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-[58%] flex flex-col items-center"
        >
          <DotMatrixNumber
            value={displayHours}
            unit="h"
            size="xl"
            ariaLabel={`${displayHours} hours`}
          />
        </div>
      </div>
    </div>
  );
};
