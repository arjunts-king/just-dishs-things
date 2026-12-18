import React, { useId } from 'react';
import { motion } from 'framer-motion';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export interface LiquidWaveGlassProps {
  value: number;
  ariaLabel?: string;
  label?: React.ReactNode;
  height?: number;
  className?: string;
}

export const LiquidWaveGlass: React.FC<LiquidWaveGlassProps> = ({
  value,
  ariaLabel,
  label,
  height = 132,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const backGradId = `liquid-back-${uid}`;
  const frontGradId = `liquid-front-${uid}`;
  const reducedMotion = usePrefersReducedMotion();

  const clamped = Math.min(100, Math.max(0, Math.round(value)));
  const fillPercent = clamped;

  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel ?? `Hydration ${clamped}%`}
      className={`bloom-glass relative w-full overflow-hidden rounded-[22px] border border-white/25 ${className}`}
      style={{ height }}
    >
      {/* Glass interior reflection */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-2 left-2.5 w-2 rounded-full bg-gradient-to-b from-white/35 via-white/10 to-transparent z-20"
      />

      {/* Rising liquid container */}
      <motion.div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 overflow-hidden"
        initial={reducedMotion ? { height: `${fillPercent}%` } : { height: '0%' }}
        animate={{ height: `${fillPercent}%` }}
        transition={{
          duration: reducedMotion ? 0 : 0.65,
          ease: 'easeOut',
        }}
      >
        {fillPercent > 0 && (
          <>
            {/* Back wave */}
            <motion.svg
              viewBox="0 0 240 24"
              preserveAspectRatio="none"
              className="absolute -top-3 left-0 w-[200%] h-5 pointer-events-none"
              animate={reducedMotion ? undefined : { x: ['0%', '-50%'] }}
              transition={
                reducedMotion
                  ? undefined
                  : { duration: 6.5, repeat: Infinity, ease: 'linear' }
              }
            >
              <defs>
                <linearGradient id={backGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.45" />
                </linearGradient>
              </defs>
              <path
                d="M0 12 Q 30 2, 60 12 T 120 12 T 180 12 T 240 12 L 240 24 L 0 24 Z"
                fill={`url(#${backGradId})`}
              />
            </motion.svg>

            {/* Front wave */}
            <motion.svg
              viewBox="0 0 240 24"
              preserveAspectRatio="none"
              className="absolute -top-2.5 left-0 w-[200%] h-5 pointer-events-none"
              animate={reducedMotion ? undefined : { x: ['-50%', '0%'] }}
              transition={
                reducedMotion
                  ? undefined
                  : { duration: 4.5, repeat: Infinity, ease: 'linear' }
              }
            >
              <defs>
                <linearGradient id={frontGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.82" />
                  <stop offset="100%" stopColor="#EC4899" stopOpacity="0.55" />
                </linearGradient>
              </defs>
              <path
                d="M0 10 Q 30 20, 60 10 T 120 10 T 180 10 T 240 10 L 240 24 L 0 24 Z"
                fill={`url(#${frontGradId})`}
              />
            </motion.svg>

            {/* Liquid body */}
            <div
              className="absolute inset-x-0 top-2 bottom-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(125,211,252,0.72) 0%, rgba(56,189,248,0.68) 45%, rgba(236,72,153,0.62) 100%)',
              }}
            />
          </>
        )}
      </motion.div>

      {label !== undefined && (
        <div className="relative z-10 h-full w-full flex flex-col items-center justify-center px-3 text-center">
          {label}
        </div>
      )}
    </div>
  );
};
