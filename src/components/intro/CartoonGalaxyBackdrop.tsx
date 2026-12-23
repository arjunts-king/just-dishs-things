import React from 'react';
import { motion } from 'framer-motion';

interface CartoonGalaxyBackdropProps {
  warping: boolean;
  reducedMotion: boolean;
}

/**
 * Stylized, dreamy cartoonish galaxy backdrop with painterly nebula clouds,
 * a pastel ringed planet, a glowing crescent moon, and stardust swirls.
 */
export const CartoonGalaxyBackdrop: React.FC<CartoonGalaxyBackdropProps> = ({
  warping,
  reducedMotion,
}) => {
  return (
    <motion.div
      aria-hidden="true"
      initial={reducedMotion ? { scale: 1 } : { scale: 1.02, opacity: 0.85 }}
      animate={
        warping && !reducedMotion
          ? { scale: 1.85, opacity: 1 }
          : reducedMotion
          ? { scale: 1, opacity: 1 }
          : { scale: [1, 1.05], opacity: 1 }
      }
      transition={
        warping && !reducedMotion
          ? { duration: 1.1, ease: [0.22, 1, 0.36, 1] }
          : reducedMotion
          ? { duration: 0.25 }
          : {
              scale: { duration: 16, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' },
              opacity: { duration: 0.7 },
            }
      }
      className="absolute inset-0 pointer-events-none overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse at 50% 42%, #3b1768 0%, #230f48 45%, #12082b 80%, #0a051d 100%)',
      }}
    >
      {/* Painterly cartoon nebula & cosmic illustration */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="nebula-pink" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F472B6" stopOpacity="0.48" />
            <stop offset="55%" stopColor="#C084FC" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#C084FC" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="nebula-sky" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#818CF8" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="nebula-gold" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.26" />
            <stop offset="60%" stopColor="#F472B6" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#F472B6" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="planet-saturn" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="45%" stopColor="#F9A8D4" />
            <stop offset="100%" stopColor="#9333EA" />
          </radialGradient>

          <linearGradient id="saturn-ring" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.92" />
            <stop offset="50%" stopColor="#FBCFE8" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#C084FC" stopOpacity="0.7" />
          </linearGradient>

          <radialGradient id="planet-mint" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#BAE6FD" />
            <stop offset="55%" stopColor="#60A5FA" />
            <stop offset="100%" stopColor="#4338CA" />
          </radialGradient>

          <radialGradient id="moon-glow" cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="65%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </radialGradient>

          <linearGradient id="stardust-ribbon" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#F472B6" stopOpacity="0" />
            <stop offset="30%" stopColor="#F9A8D4" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#BAE6FD" stopOpacity="0.3" />
            <stop offset="80%" stopColor="#C084FC" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#C084FC" stopOpacity="0" />
          </linearGradient>

          <filter id="soft-cloud" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="24" />
          </filter>
        </defs>

        {/* Soft puffy cartoon nebula clouds */}
        <ellipse cx="260" cy="210" rx="340" ry="200" fill="url(#nebula-pink)" />
        <ellipse cx="1180" cy="240" rx="350" ry="220" fill="url(#nebula-sky)" />
        <ellipse cx="740" cy="480" rx="460" ry="250" fill="url(#nebula-pink)" opacity="0.6" />
        <ellipse cx="320" cy="740" rx="360" ry="210" fill="url(#nebula-sky)" opacity="0.7" />
        <ellipse cx="1130" cy="720" rx="330" ry="200" fill="url(#nebula-gold)" />

        {/* Swirling storybook Milky Way ribbon */}
        <path
          d="M -80 680 C 260 540, 480 620, 740 440 C 980 275, 1180 340, 1520 170"
          stroke="url(#stardust-ribbon)"
          strokeWidth="120"
          strokeLinecap="round"
          fill="none"
          filter="url(#soft-cloud)"
        />
        <path
          d="M -60 720 C 280 590, 500 640, 760 470 C 1020 300, 1210 360, 1500 210"
          stroke="url(#stardust-ribbon)"
          strokeWidth="26"
          strokeLinecap="round"
          fill="none"
          opacity="0.55"
        />

        {/* Puffy cartoon cosmic cloud puffs in corners */}
        <g opacity="0.22" filter="url(#soft-cloud)">
          <circle cx="150" cy="790" r="95" fill="#F9A8D4" />
          <circle cx="240" cy="820" r="110" fill="#C084FC" />
          <circle cx="340" cy="840" r="85" fill="#93C5FD" />
          <circle cx="1290" cy="140" r="90" fill="#A5B4FC" />
          <circle cx="1190" cy="110" r="75" fill="#F472B6" />
        </g>

        {/* Cute cartoon ringed planet (top-left) */}
        <g transform="translate(195, 175) rotate(-16)">
          {/* Planet soft outer glow */}
          <circle cx="0" cy="0" r="74" fill="#F472B6" opacity="0.18" />
          {/* Back half of ring */}
          <path
            d="M -92 0 A 92 24 0 0 1 92 0"
            stroke="url(#saturn-ring)"
            strokeWidth="13"
            strokeLinecap="round"
            fill="none"
            opacity="0.7"
          />
          {/* Planet body */}
          <circle cx="0" cy="0" r="46" fill="url(#planet-saturn)" />
          {/* Cartoon stripe */}
          <path
            d="M -43 6 Q 0 18 43 4"
            stroke="#FEF3C7"
            strokeWidth="7"
            strokeLinecap="round"
            fill="none"
            opacity="0.45"
          />
          {/* Glossy highlight */}
          <ellipse cx="-16" cy="-18" rx="14" ry="8" transform="rotate(-25 -16 -18)" fill="#FFFFFF" opacity="0.55" />
          {/* Front half of ring */}
          <path
            d="M -92 0 A 92 24 0 0 0 92 0"
            stroke="url(#saturn-ring)"
            strokeWidth="13"
            strokeLinecap="round"
            fill="none"
          />
          {/* Tiny orbiting moon */}
          <circle cx="88" cy="-32" r="9" fill="#BAE6FD" />
          <circle cx="85" cy="-35" r="3" fill="#FFFFFF" opacity="0.75" />
        </g>

        {/* Cute glowing crescent moon (top-right) */}
        <g transform="translate(1245, 165)">
          <circle cx="0" cy="0" r="64" fill="#FDE68A" opacity="0.16" />
          <path
            d="M 10 -40 A 42 42 0 1 0 42 20 A 32 32 0 1 1 10 -40 Z"
            fill="url(#moon-glow)"
          />
          {/* Tiny sparkle next to moon */}
          <path
            d="M 28 -18 L 31 -9 L 40 -6 L 31 -3 L 28 6 L 25 -3 L 16 -6 L 25 -9 Z"
            fill="#FFFBEB"
          />
        </g>

        {/* Cute pastel blue-indigo planet (bottom-right) */}
        <g transform="translate(1265, 735)">
          <circle cx="0" cy="0" r="56" fill="#38BDF8" opacity="0.16" />
          <circle cx="0" cy="0" r="34" fill="url(#planet-mint)" />
          <ellipse cx="-12" cy="-12" rx="10" ry="6" transform="rotate(-25 -12 -12)" fill="#FFFFFF" opacity="0.45" />
          <circle cx="12" cy="10" r="6" fill="#312E81" opacity="0.24" />
          <circle cx="-6" cy="16" r="4" fill="#312E81" opacity="0.2" />
        </g>

        {/* Stylized 4-point cartoon sparkles scattered around edges */}
        {[
          { x: 110, y: 420, s: 1.1, c: '#FDE68A' },
          { x: 340, y: 120, s: 0.85, c: '#FBCFE8' },
          { x: 1050, y: 120, s: 0.95, c: '#BAE6FD' },
          { x: 1330, y: 430, s: 1.15, c: '#FDE68A' },
          { x: 220, y: 690, s: 1.0, c: '#FDE68A' },
          { x: 1120, y: 790, s: 0.9, c: '#FBCFE8' },
          { x: 520, y: 110, s: 0.75, c: '#FFFFFF' },
          { x: 920, y: 800, s: 0.8, c: '#DDD6FE' },
        ].map((star, idx) => (
          <g key={idx} transform={`translate(${star.x}, ${star.y}) scale(${star.s})`} opacity="0.9">
            <path
              d="M 0 -14 L 3.5 -3.5 L 14 0 L 3.5 3.5 L 0 14 L -3.5 3.5 L -14 0 L -3.5 -3.5 Z"
              fill={star.c}
            />
          </g>
        ))}
      </svg>

      {/* Soft edge vignette so center text & Genie Pachuu always pop cleanly */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, rgba(25, 11, 56, 0.14) 0%, rgba(13, 6, 34, 0.42) 78%, rgba(8, 4, 22, 0.65) 100%)',
        }}
      />
    </motion.div>
  );
};
