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
        className="overflow-visible drop-shadow-[0_10px_22px_rgba(244,114,182,0.42)]"
      >
        <defs>
          <radialGradient id={`aura-${uid}`} cx="50%" cy="45%" r="50%">
            <stop offset="0%" stopColor="#FBCFE8" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#DDD6FE" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`body-${uid}`} x1="30" y1="26" x2="90" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FCE7F3" />
            <stop offset="52%" stopColor="#E9D5FF" />
            <stop offset="100%" stopColor="#F472B6" />
          </linearGradient>
          <linearGradient id={`tail-${uid}`} x1="55" y1="74" x2="72" y2="114" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E9D5FF" />
            <stop offset="55%" stopColor="#F9A8D4" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FDE68A" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id={`gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>

        {/* Soft lavender-pink glow aura */}
        <circle cx="60" cy="56" r="52" fill={`url(#aura-${uid})`} />

        {/* Swirling stardust tail */}
        <motion.path
          d="M52 76 C45 92, 74 96, 63 110 C55 117, 42 112, 46 104"
          stroke={`url(#tail-${uid})`}
          strokeWidth="12"
          strokeLinecap="round"
          fill="none"
          animate={
            reducedMotion
              ? undefined
              : {
                  d: [
                    'M52 76 C45 92, 74 96, 63 110 C55 117, 42 112, 46 104',
                    'M54 76 C66 90, 44 98, 56 111 C64 117, 74 110, 69 103',
                    'M52 76 C45 92, 74 96, 63 110 C55 117, 42 112, 46 104',
                  ],
                }
          }
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Tail stardust sparkles */}
        <circle cx="42" cy="96" r="2.2" fill="#FDE68A" />
        <circle cx="74" cy="102" r="1.8" fill="#F9A8D4" />
        <circle cx="60" cy="114" r="1.5" fill="#FFFFFF" />

        {/* Cute rounded body */}
        <ellipse cx="60" cy="70" rx="20" ry="18" fill={`url(#body-${uid})`} />
        <path
          d="M44 68 Q60 76 76 68"
          stroke="#FDE68A"
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />

        {/* Left Arm */}
        <motion.path
          d={
            isCheering
              ? 'M42 66 Q26 52 24 38'
              : isThinking
              ? 'M42 68 Q34 64 42 56'
              : 'M42 68 Q30 74 28 66'
          }
          stroke="#F9A8D4"
          strokeWidth="6.5"
          strokeLinecap="round"
          fill="none"
        />

        {/* Right Arm (waves or points) */}
        <motion.path
          d={
            isPointing
              ? 'M78 66 Q96 58 106 54'
              : mood === 'wave' || isCheering
              ? 'M78 65 Q94 50 96 36'
              : 'M78 68 Q90 74 92 66'
          }
          stroke="#F9A8D4"
          strokeWidth="6.5"
          strokeLinecap="round"
          fill="none"
          animate={
            !reducedMotion && mood === 'wave'
              ? { rotate: [0, -14, 10, -14, 0] }
              : undefined
          }
          style={{ originX: '78px', originY: '65px' }}
          transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Hand-shaped cursor when flying through warp */}
        {withCursor && (
          <g transform="translate(88, 22)">
            <path
              d="M4 16 L4 4 C4 2.5 6.5 2.5 6.5 4 L6.5 11 L8.5 10 C10 9.5 11.5 10.8 11.5 12.2 L11.5 13 L13.5 12.5 C15 12 16 13.3 16 14.8 L16 20 C16 24 12.5 26 9 26 C5.5 26 4 22.5 4 16 Z"
              fill="#FFFFFF"
              stroke="#F472B6"
              strokeWidth="1.6"
            />
          </g>
        )}

        {/* Head */}
        <circle cx="60" cy="44" r="22" fill={`url(#body-${uid})`} />

        {/* Cute hair puff / tuft */}
        <path
          d="M44 31 Q54 18 66 24 Q74 28 77 35 Q64 28 44 31 Z"
          fill="#C084FC"
        />

        {/* Tiny gold crescent on the head */}
        <path
          d="M60 13 A6.5 6.5 0 1 0 66 22 A5 5 0 1 1 60 13 Z"
          fill={`url(#gold-${uid})`}
        />

        {/* Rosy cheeks */}
        <ellipse cx="45" cy="49" rx="4.2" ry="2.5" fill="#F472B6" fillOpacity="0.45" />
        <ellipse cx="75" cy="49" rx="4.2" ry="2.5" fill="#F472B6" fillOpacity="0.45" />

        {/* Big sparkly eyes */}
        {isSleepy ? (
          <>
            <path d="M46 44 Q50 47 54 44" stroke="#3B0F38" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M66 44 Q70 47 74 44" stroke="#3B0F38" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            {/* Left eye */}
            <circle cx="50" cy="43" r="5" fill="#2D1635" />
            <circle cx="48.5" cy="41.2" r="1.8" fill="#FFFFFF" />
            <circle cx="51.8" cy="44.8" r="0.9" fill="#FBCFE8" />

            {/* Right eye (winks in wave/cheering) */}
            {isWinking ? (
              <path
                d="M65.5 43.5 Q70 39.5 74.5 43.5"
                stroke="#2D1635"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <>
                <circle cx="70" cy="43" r="5" fill="#2D1635" />
                <circle cx="68.5" cy="41.2" r="1.8" fill="#FFFFFF" />
                <circle cx="71.8" cy="44.8" r="0.9" fill="#FBCFE8" />
              </>
            )}
          </>
        )}

        {/* Cute smile */}
        {isCheering ? (
          <path
            d="M54 51 Q60 58 66 51 Z"
            fill="#9D174D"
          />
        ) : isThinking ? (
          <circle cx="62" cy="52" r="2.1" fill="#4A1942" />
        ) : (
          <path
            d="M55 51.5 Q60 55.5 65 51.5"
            stroke="#3B0F38"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
          />
        )}

        {/* Mood extras */}
        {isThinking && (
          <g fill="#FDE68A">
            <circle cx="88" cy="24" r="2.2" />
            <circle cx="94" cy="17" r="3" />
          </g>
        )}
        {isSleepy && (
          <text
            x="84"
            y="24"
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
            <path d="M22 26 L24 21 L26 26 L31 28 L26 30 L24 35 L22 30 L17 28 Z" />
            <path d="M96 22 L97.5 18 L99 22 L103 23.5 L99 25 L97.5 29 L96 25 L92 23.5 Z" />
          </g>
        )}
      </svg>
    </motion.div>
  );
};
