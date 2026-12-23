import React from 'react';
import { motion } from 'framer-motion';
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion';

export type GenieMood =
  | 'idle'
  | 'wave'
  | 'point'
  | 'thinking'
  | 'cheering'
  | 'sleepy';

export interface GeniePachuuProps {
  mood?: GenieMood;
  size?: number;
  withCursor?: boolean;
  className?: string;
}

export const GeniePachuu: React.FC<GeniePachuuProps> = ({
  mood = 'idle',
  size = 84,
  withCursor = false,
  className = '',
}) => {
  const reducedMotion = usePrefersReducedMotion();

  const floatAnimate = reducedMotion
    ? undefined
    : mood === 'cheering'
    ? { y: [0, -9, 0], rotate: [0, -6, 6, 0], scale: [1, 1.05, 1] }
    : mood === 'wave'
    ? { y: [0, -6, 0], rotate: [0, -5, 5, 0] }
    : mood === 'point'
    ? { y: [0, -4, 0], x: [0, -4, 0], rotate: -6 }
    : mood === 'thinking'
    ? { y: [0, -3, 0], rotate: [0, 4, 0] }
    : mood === 'sleepy'
    ? { y: [0, -2, 0], opacity: [0.92, 0.84, 0.92] }
    : { y: [0, -5, 0] };

  const floatTransition = reducedMotion
    ? undefined
    : {
        duration:
          mood === 'cheering'
            ? 1.0
            : mood === 'wave'
            ? 1.5
            : mood === 'sleepy'
            ? 3.8
            : 2.6,
        repeat: Infinity,
        ease: 'easeInOut' as const,
      };

  return (
    <motion.div
      data-genie-mood={mood}
      animate={floatAnimate}
      transition={floatTransition}
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      aria-hidden="true"
    >
      {/* Soft lavender-pink glow aura behind the genie */}
      <div
        className="absolute inset-0 rounded-full blur-md pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, rgba(244,114,182,0.42) 0%, rgba(167,139,250,0.22) 55%, rgba(0,0,0,0) 75%)',
        }}
      />

      <img
        src={`${import.meta.env.BASE_URL}genie-pachuu.png`}
        alt=""
        draggable={false}
        className="relative w-full h-full object-contain drop-shadow-[0_8px_18px_rgba(124,58,237,0.38)] pointer-events-none"
      />

      {/* Mood overlays */}
      {mood === 'cheering' && (
        <span className="absolute -top-1 -right-1 text-xs pointer-events-none">
          ✨
        </span>
      )}
      {mood === 'thinking' && (
        <span className="absolute -top-1 -right-1 text-xs font-extrabold text-[#FDE68A] drop-shadow pointer-events-none">
          💭
        </span>
      )}
      {mood === 'sleepy' && (
        <span className="absolute -top-1 right-0 text-[11px] font-extrabold text-[#FDE68A] drop-shadow pointer-events-none">
          zZ
        </span>
      )}
      {withCursor && (
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          className="absolute -right-2 -top-1 drop-shadow-md pointer-events-none"
        >
          <path
            d="M7 16 L7 4 C7 2.5 9.5 2.5 9.5 4 L9.5 11 L11.5 10 C13 9.5 14.5 10.8 14.5 12.2 L14.5 13 L16.5 12.5 C18 12 19 13.3 19 14.8 L19 20 C19 24 15.5 26 12 26 C8.5 26 7 22.5 7 16 Z"
            fill="#FFFFFF"
            stroke="#F472B6"
            strokeWidth="1.6"
          />
        </svg>
      )}
    </motion.div>
  );
};
