import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export interface GlassCardProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  variant?: 'default' | 'elevated' | 'subtle';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tilt?: boolean;
  delay?: number;
  as?: 'div' | 'section' | 'article';
  className?: string;
}

const VARIANT_CLASSES: Record<NonNullable<GlassCardProps['variant']>, string> = {
  default: 'bloom-glass',
  elevated: 'bloom-glass-elevated',
  subtle: 'bloom-glass-subtle',
};

const PADDING_CLASSES: Record<NonNullable<GlassCardProps['padding']>, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-7',
};

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  variant = 'default',
  padding = 'md',
  tilt = false,
  delay = 0,
  as = 'div',
  className = '',
  onMouseMove,
  onMouseLeave,
  style,
  ...rest
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const [tiltRotate, setTiltRotate] = useState({ x: 0, y: 0 });

  const isTouchDevice =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(pointer: coarse)').matches;

  const enableTilt = tilt && !reducedMotion && !isTouchDevice;

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (enableTilt) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        setTiltRotate({
          x: Math.max(-3, Math.min(3, -ny * 6)),
          y: Math.max(-3, Math.min(3, nx * 6)),
        });
      }
    }
    onMouseMove?.(e);
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLElement>) => {
    if (enableTilt) {
      setTiltRotate({ x: 0, y: 0 });
    }
    onMouseLeave?.(e);
  };

  const MotionTag =
    as === 'section'
      ? motion.section
      : as === 'article'
      ? motion.article
      : motion.div;

  return (
    <MotionTag
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={
        reducedMotion
          ? undefined
          : {
              opacity: 1,
              y: 0,
              rotateX: enableTilt ? tiltRotate.x : 0,
              rotateY: enableTilt ? tiltRotate.y : 0,
            }
      }
      transition={{ duration: 0.28, delay: reducedMotion ? 0 : delay, ease: 'easeOut' }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transformPerspective: enableTilt ? 900 : undefined,
        ...style,
      }}
      className={`${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </MotionTag>
  );
};
