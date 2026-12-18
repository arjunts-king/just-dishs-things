import React, { useId } from 'react';
import { motion } from 'framer-motion';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export interface ProgressRingSegment {
  label: string;
  value: number;
  color: string;
}

export interface ProgressRingProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  gradient?: [string, string];
  trackColor?: string;
  segments?: ProgressRingSegment[];
  label?: React.ReactNode;
  ariaLabel?: string;
  className?: string;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  value,
  size = 112,
  strokeWidth = 10,
  color = '#FF7AB8',
  gradient,
  trackColor = 'rgba(255, 255, 255, 0.14)',
  segments,
  label,
  ariaLabel,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `ring-grad-${uid}`;
  const reducedMotion = usePrefersReducedMotion();

  const clamped = Math.min(100, Math.max(0, value));
  const center = size / 2;
  const radius = Math.max(4, (size - strokeWidth) / 2);
  const circumference = 2 * Math.PI * radius;

  const hasSegments = segments && segments.length > 0;
  const segmentTotal = hasSegments
    ? segments.reduce((acc, s) => acc + Math.max(0, s.value), 0)
    : 0;

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel ?? `${Math.round(clamped)}% progress`}
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        {gradient && (
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradient[0]} />
              <stop offset="100%" stopColor={gradient[1]} />
            </linearGradient>
          </defs>
        )}

        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />

        {hasSegments && segmentTotal > 0 ? (
          (() => {
            let offsetAcc = 0;
            return segments.map((seg) => {
              const frac = Math.max(0, seg.value) / Math.max(100, segmentTotal);
              const segLen = frac * circumference;
              const dashOffset = -offsetAcc;
              offsetAcc += segLen;
              return (
                <motion.circle
                  key={seg.label}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={`${segLen} ${circumference}`}
                  initial={
                    reducedMotion
                      ? { strokeDashoffset: dashOffset }
                      : { strokeDashoffset: dashOffset + segLen }
                  }
                  animate={{ strokeDashoffset: dashOffset }}
                  transition={{
                    duration: reducedMotion ? 0 : 0.6,
                    ease: 'easeOut',
                  }}
                />
              );
            });
          })()
        ) : (
          <motion.circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={gradient ? `url(#${gradId})` : color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={
              reducedMotion
                ? { strokeDashoffset: circumference * (1 - clamped / 100) }
                : { strokeDashoffset: circumference }
            }
            animate={{
              strokeDashoffset: circumference * (1 - clamped / 100),
            }}
            transition={{
              duration: reducedMotion ? 0 : 0.65,
              ease: 'easeOut',
            }}
          />
        )}
      </svg>

      {label !== undefined && (
        <div className="absolute inset-0 flex items-center justify-center text-center pointer-events-none">
          {label}
        </div>
      )}
    </div>
  );
};
