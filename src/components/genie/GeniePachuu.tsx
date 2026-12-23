import React, { useId } from 'react';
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
  const uid = useId().replace(/:/g, '');
  const reducedMotion = usePrefersReducedMotion();

  const isWinking = mood === 'wave' || mood === 'cheering';
  const isSleepy = mood === 'sleepy';
  const isCheering = mood === 'cheering';
  const isPointing = mood === 'point';
  const isThinking = mood === 'thinking';

  const floatAnimate = reducedMotion
    ? undefined
    : mood === 'cheering'
    ? { y: [0, -8, 0], rotate: [0, -4, 4, 0] }
    : mood === 'sleepy'
    ? { y: [0, -2, 0] }
    : { y: [0, -5, 0] };

  const floatTransition = reducedMotion
    ? undefined
    : {
        duration: mood === 'cheering' ? 1.1 : mood === 'sleepy' ? 3.8 : 2.6,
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
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible drop-shadow-[0_10px_22px_rgba(244,114,182,0.45)]"
      >
        <defs>
          <radialGradient id={`aura-${uid}`} cx="50%" cy="45%" r="50%">
            <stop offset="0%" stopColor="#FBCFE8" stopOpacity="0.7" />
            <stop offset="55%" stopColor="#C4B5FD" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#A78BFA" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`skin-${uid}`} x1="36" y1="22" x2="86" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0E7FF" />
            <stop offset="48%" stopColor="#C4B5FD" />
            <stop offset="100%" stopColor="#F472B6" />
          </linearGradient>
          <linearGradient id={`vest-${uid}`} x1="40" y1="56" x2="80" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#DB2777" />
          </linearGradient>
          <linearGradient id={`tail-${uid}`} x1="56" y1="78" x2="64" y2="118" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A78BFA" />
            <stop offset="55%" stopColor="#F472B6" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#FDE68A" stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id={`gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>

        {/* Soft lavender-pink glow aura */}
        <circle cx="60" cy="54" r="52" fill={`url(#aura-${uid})`} />

        {/* Billowing genie smoke / stardust tail */}
        <motion.path
          d="M47 78 C42 92, 76 94, 66 108 C60 116, 44 114, 48 106 C51 101, 61 104, 57 112"
          stroke={`url(#tail-${uid})`}
          strokeWidth="15"
          strokeLinecap="round"
          fill="none"
          animate={
            reducedMotion
              ? undefined
              : {
                  d: [
                    'M47 78 C42 92, 76 94, 66 108 C60 116, 44 114, 48 106 C51 101, 61 104, 57 112',
                    'M52 78 C66 90, 44 96, 56 110 C63 116, 74 111, 68 104 C64 100, 56 104, 60 112',
                    'M47 78 C42 92, 76 94, 66 108 C60 116, 44 114, 48 106 C51 101, 61 104, 57 112',
                  ],
                }
          }
          transition={{ duration: 3.0, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Tail stardust sparkles */}
        <circle cx="38" cy="94" r="2.2" fill="#FDE68A" />
        <circle cx="78" cy="100" r="2" fill="#F9A8D4" />
        <circle cx="60" cy="115" r="1.6" fill="#FFFFFF" />

        {/* Iconic Genie Tapered Torso & Vest */}
        <path
          d="M37 58 C37 52, 83 52, 83 58 L71 80 L49 80 Z"
          fill={`url(#skin-${uid})`}
        />
        <path
          d="M41 56 L51 78 L69 78 L79 56 L72 56 L60 71 L48 56 Z"
          fill={`url(#vest-${uid})`}
        />

        {/* Golden Waist Sash */}
        <rect
          x="47"
          y="76"
          width="26"
          height="6.5"
          rx="3.2"
          fill={`url(#gold-${uid})`}
        />
        <circle cx="60" cy="79.2" r="2.5" fill="#F472B6" />

        {/* Left Arm (folded or raised) */}
        <motion.path
          d={
            isCheering
              ? 'M39 59 Q22 46 21 31'
              : isThinking
              ? 'M39 60 Q28 64 42 54'
              : mood === 'idle'
              ? 'M39 60 Q32 72 57 69'
              : 'M39 60 Q28 70 36 74'
          }
          stroke={`url(#skin-${uid})`}
          strokeWidth="7.5"
          strokeLinecap="round"
          fill="none"
        />
        {/* Gold wrist cuff left */}
        {!isCheering && mood === 'idle' && (
          <circle cx="55" cy="69" r="3" fill={`url(#gold-${uid})`} />
        )}

        {/* Right Arm (folded in idle, waving, or pointing) */}
        <motion.path
          d={
            isPointing
              ? 'M81 59 Q98 52 108 46'
              : mood === 'wave' || isCheering
              ? 'M81 59 Q98 44 99 30'
              : mood === 'idle'
              ? 'M81 60 Q88 72 63 69'
              : 'M81 60 Q92 70 84 74'
          }
          stroke={`url(#skin-${uid})`}
          strokeWidth="7.5"
          strokeLinecap="round"
          fill="none"
          animate={
            !reducedMotion && mood === 'wave'
              ? { rotate: [0, -14, 10, -14, 0] }
              : undefined
          }
          style={{ originX: '81px', originY: '59px' }}
          transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Hand-shaped cursor when flying through warp */}
        {withCursor && (
          <g transform="translate(90, 18)">
            <path
              d="M4 16 L4 4 C4 2.5 6.5 2.5 6.5 4 L6.5 11 L8.5 10 C10 9.5 11.5 10.8 11.5 12.2 L11.5 13 L13.5 12.5 C15 12 16 13.3 16 14.8 L16 20 C16 24 12.5 26 9 26 C5.5 26 4 22.5 4 16 Z"
              fill="#FFFFFF"
              stroke="#F472B6"
              strokeWidth="1.6"
            />
          </g>
        )}

        {/* Pointed Genie Ears */}
        <path d="M39 40 L31 35 L38 46 Z" fill="#C4B5FD" />
        <path d="M81 40 L89 35 L82 46 Z" fill="#C4B5FD" />
        {/* Tiny gold earring */}
        <circle cx="34" cy="45" r="2.2" fill={`url(#gold-${uid})`} />

        {/* Head */}
        <circle cx="60" cy="40" r="19" fill={`url(#skin-${uid})`} />

        {/* Top-knot ponytail / hair puff */}
        <path
          d="M54 22 Q58 8 67 12 Q73 16 64 23 Z"
          fill="#6D28D9"
        />
        <rect x="55.5" y="20" width="9" height="3.2" rx="1.6" fill={`url(#gold-${uid})`} />

        {/* Tiny gold crescent on the head */}
        <path
          d="M68 12 A5.5 5.5 0 1 0 73 19.5 A4.2 4.2 0 1 1 68 12 Z"
          fill={`url(#gold-${uid})`}
        />

        {/* Rosy cheeks */}
        <ellipse cx="47" cy="44.5" rx="3.8" ry="2.2" fill="#F472B6" fillOpacity="0.45" />
        <ellipse cx="73" cy="44.5" rx="3.8" ry="2.2" fill="#F472B6" fillOpacity="0.45" />

        {/* Expressive eyebrows */}
        <path d="M46 33 Q50 30.5 54 33" stroke="#3B0764" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <path d="M66 33 Q70 30.5 74 33" stroke="#3B0764" strokeWidth="1.8" strokeLinecap="round" fill="none" />

        {/* Big sparkly eyes */}
        {isSleepy ? (
          <>
            <path d="M47 39 Q50.5 42 54 39" stroke="#2E1065" strokeWidth="2.3" strokeLinecap="round" fill="none" />
            <path d="M66 39 Q69.5 42 73 39" stroke="#2E1065" strokeWidth="2.3" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <circle cx="51" cy="39" r="4.3" fill="#1E1B4B" />
            <circle cx="49.7" cy="37.4" r="1.6" fill="#FFFFFF" />
            <circle cx="52.5" cy="40.5" r="0.8" fill="#FBCFE8" />

            {isWinking ? (
              <path
                d="M65.5 39.5 Q69.5 35.5 73.5 39.5"
                stroke="#1E1B4B"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <>
                <circle cx="69" cy="39" r="4.3" fill="#1E1B4B" />
                <circle cx="67.7" cy="37.4" r="1.6" fill="#FFFFFF" />
                <circle cx="70.5" cy="40.5" r="0.8" fill="#FBCFE8" />
              </>
            )}
          </>
        )}

        {/* Cute smile */}
        {isCheering ? (
          <path d="M54 46.5 Q60 53 66 46.5 Z" fill="#9D174D" />
        ) : isThinking ? (
          <circle cx="62" cy="47.5" r="2" fill="#4A1942" />
        ) : (
          <path
            d="M55 47 Q60 50.5 65 47"
            stroke="#2E1065"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        )}

        {/* Mood extras */}
        {isThinking && (
          <g fill="#FDE68A">
            <circle cx="88" cy="22" r="2.2" />
            <circle cx="94" cy="15" r="3" />
          </g>
        )}
        {isSleepy && (
          <text
            x="84"
            y="22"
            fill="#FDE68A"
            fontSize="11"
            fontWeight="800"
            fontFamily="sans-serif"
          >
            zZ
          </text>
        )}
        {isCheering && (
          <g fill="#FDE68A">
            <path d="M20 24 L22 19 L24 24 L29 26 L24 28 L22 33 L20 28 L15 26 Z" />
            <path d="M98 20 L99.5 16 L101 20 L105 21.5 L101 23 L99.5 27 L98 23 L94 21.5 Z" />
          </g>
        )}
      </svg>
    </motion.div>
  );
};
