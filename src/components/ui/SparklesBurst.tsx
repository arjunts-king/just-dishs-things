import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export interface SparklesBurstProps {
  triggerKey: number | string | boolean;
  color?: string;
  size?: 'sm' | 'md';
  className?: string;
}

const SPARKLE_RAYS = [
  { x: -24, y: -20, delay: 0 },
  { x: 24, y: -18, delay: 0.03 },
  { x: -28, y: 12, delay: 0.05 },
  { x: 26, y: 16, delay: 0.04 },
  { x: 0, y: -30, delay: 0.02 },
  { x: 4, y: 26, delay: 0.06 },
];

export const SparklesBurst: React.FC<SparklesBurstProps> = ({
  triggerKey,
  color = '#FDE047',
  size = 'md',
  className = '',
}) => {
  const reducedMotion = usePrefersReducedMotion();

  if (reducedMotion || !triggerKey) {
    return null;
  }

  const iconSize = size === 'sm' ? 10 : 14;

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible ${className}`}
    >
      <AnimatePresence mode="wait">
        <span key={String(triggerKey)} className="relative inline-flex items-center justify-center">
          {SPARKLE_RAYS.map((ray, idx) => (
            <motion.svg
              key={idx}
              width={iconSize}
              height={iconSize}
              viewBox="0 0 16 16"
              fill="none"
              className="absolute"
              initial={{ opacity: 0, scale: 0.2, x: 0, y: 0 }}
              animate={{
                opacity: [0, 1, 0],
                scale: [0.3, 1.15, 0.2],
                x: ray.x,
                y: ray.y,
                rotate: 90,
              }}
              transition={{ duration: 0.55, delay: ray.delay, ease: 'easeOut' }}
            >
              <path
                d="M8 0L9.8 6.2L16 8L9.8 9.8L8 16L6.2 9.8L0 8L6.2 6.2L8 0Z"
                fill={color}
              />
            </motion.svg>
          ))}
        </span>
      </AnimatePresence>
    </span>
  );
};
