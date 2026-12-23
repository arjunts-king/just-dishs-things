import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { GeniePachuu, type GenieMood } from '../genie/GeniePachuu';
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion';

export interface GalaxyIntroProps {
  onComplete: () => void;
}

interface Star {
  x: number;
  y: number;
  layer: 0 | 1 | 2;
  r: number;
  baseAlpha: number;
  twinkleSpeed: number;
  phase: number;
  color: string;
}

interface StardustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

const INTRO_LINES = [
  "Heyy Disshh, it's me, Genie Pachuu.",
  "Of all the stars in this galaxy, you're my favourite one.",
  'Your wish is my to-do list. Shall we?',
];

const GoldenLampSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    width="86"
    height="54"
    viewBox="0 0 96 60"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`drop-shadow-[0_8px_18px_rgba(245,158,11,0.45)] ${className}`}
  >
    <defs>
      <linearGradient id="lamp-gold" x1="12" y1="12" x2="84" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="48%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>
    </defs>
    {/* Handle */}
    <path
      d="M72 28 C84 22, 86 38, 72 40"
      stroke="url(#lamp-gold)"
      strokeWidth="4.5"
      strokeLinecap="round"
      fill="none"
    />
    {/* Spout */}
    <path
      d="M28 32 L10 20 L18 35 L29 38 Z"
      fill="url(#lamp-gold)"
    />
    {/* Lamp body */}
    <ellipse cx="48" cy="37" rx="26" ry="12" fill="url(#lamp-gold)" />
    {/* Lid */}
    <ellipse cx="48" cy="27" rx="13" ry="5" fill="#FDE68A" />
    <circle cx="48" cy="21" r="3.5" fill="#FEF08A" />
    {/* Base */}
    <path d="M36 47 L60 47 L64 54 L32 54 Z" fill="url(#lamp-gold)" />
    {/* Gem accent */}
    <circle cx="48" cy="37" r="3.2" fill="#F472B6" />
  </svg>
);

export const GalaxyIntro: React.FC<GalaxyIntroProps> = ({ onComplete }) => {
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const enterBtnRef = useRef<HTMLButtonElement | null>(null);

  const [showLamp, setShowLamp] = useState(reducedMotion);
  const [showGenie, setShowGenie] = useState(reducedMotion);
  const [genieMood, setGenieMood] = useState<GenieMood>(
    reducedMotion ? 'wave' : 'idle'
  );
  const [visibleLinesCount, setVisibleLinesCount] = useState(
    reducedMotion ? INTRO_LINES.length : 0
  );
  const [showButton, setShowButton] = useState(reducedMotion);
  const [warping, setWarping] = useState(false);

  const warpingRef = useRef(false);
  const warpStartRef = useRef<number>(0);
  const completedRef = useRef(false);

  const finishIntro = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  const handleEnter = () => {
    if (warpingRef.current || completedRef.current) return;
    if (reducedMotion) {
      finishIntro();
      return;
    }
    warpingRef.current = true;
    warpStartRef.current = performance.now();
    setGenieMood('cheering');
    setWarping(true);
    window.setTimeout(() => {
      finishIntro();
    }, 1150);
  };

  // ~5-second choreographed intro timeline:
  // 0.25s-1.15s: shooting star streaks to center -> morphs into golden lamp (1.15s) -> Genie pops up (1.55s)
  useEffect(() => {
    if (reducedMotion) {
      setShowLamp(true);
      setShowGenie(true);
      setGenieMood('wave');
      setVisibleLinesCount(INTRO_LINES.length);
      setShowButton(true);
      return;
    }

    const tLamp = window.setTimeout(() => setShowLamp(true), 1150);
    const tGenie = window.setTimeout(() => {
      setShowGenie(true);
      setGenieMood('wave');
    }, 1550);
    const tLine1 = window.setTimeout(() => setVisibleLinesCount(1), 2250);
    const tLine2 = window.setTimeout(() => setVisibleLinesCount(2), 2950);
    const tLine3 = window.setTimeout(() => setVisibleLinesCount(3), 3650);
    const tBtn = window.setTimeout(() => {
      setShowButton(true);
    }, 4200);

    return () => {
      window.clearTimeout(tLamp);
      window.clearTimeout(tGenie);
      window.clearTimeout(tLine1);
      window.clearTimeout(tLine2);
      window.clearTimeout(tLine3);
      window.clearTimeout(tBtn);
    };
  }, [reducedMotion]);

  // Focus CTA button when it appears
  useEffect(() => {
    if (!showButton) return;
    enterBtnRef.current?.focus();
  }, [showButton]);

  // Canvas: midnight-plum galaxy, twinkling stars, pink nebula, lamp stardust swirl, warp streaks
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isPhone = width < 640;
    const starCount = isPhone ? 75 : 165;
    const starColors = ['#FFFFFF', '#FBCFE8', '#DDD6FE', '#FDE68A', '#BAE6FD'];

    const stars: Star[] = Array.from({ length: starCount }, (_, idx) => {
      const layer = (idx % 3) as 0 | 1 | 2;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        layer,
        r:
          layer === 0
            ? 0.8 + Math.random() * 0.6
            : layer === 1
            ? 1.1 + Math.random() * 0.9
            : 1.4 + Math.random() * 1.2,
        baseAlpha: 0.38 + Math.random() * 0.6,
        twinkleSpeed: 1.2 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        color: starColors[idx % starColors.length],
      };
    });

    const dust: StardustParticle[] = [];
    let swirlSpawned = false;

    const drawBackdrop = () => {
      // Transparent canvas so the real Milky Way astrophotography image shines through,
      // accented with subtle additive pink/lavender nebula glows
      const neb1 = ctx.createRadialGradient(
        width * 0.28,
        height * 0.3,
        10,
        width * 0.28,
        height * 0.3,
        Math.max(width, height) * 0.48
      );
      neb1.addColorStop(0, 'rgba(244, 114, 182, 0.18)');
      neb1.addColorStop(0.55, 'rgba(192, 132, 252, 0.08)');
      neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, width, height);

      const neb2 = ctx.createRadialGradient(
        width * 0.74,
        height * 0.68,
        10,
        width * 0.74,
        height * 0.68,
        Math.max(width, height) * 0.46
      );
      neb2.addColorStop(0, 'rgba(167, 139, 250, 0.16)');
      neb2.addColorStop(0.5, 'rgba(244, 114, 182, 0.07)');
      neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, width, height);
    };

    if (reducedMotion) {
      drawBackdrop();
      for (const s of stars) {
        ctx.globalAlpha = s.baseAlpha * 0.85;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      window.addEventListener('resize', resize);
      return () => window.removeEventListener('resize', resize);
    }

    const startMs = performance.now();
    let prevMs = startMs;
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prevMs) / 1000);
      prevMs = now;
      const elapsedSec = (now - startMs) / 1000;

      ctx.clearRect(0, 0, width, height);
      drawBackdrop();

      const isWarp = warpingRef.current;
      const warpT = isWarp
        ? Math.min(1, (now - warpStartRef.current) / 1150)
        : 0;
      const cx = width / 2;
      const cy = height / 2;

      // 3-layer twinkling stars with additive glow & 4-point diffraction spikes on bright stars
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const layerSpeeds = [5, 12, 22];
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        if (isWarp) {
          const dx = s.x - cx;
          const dy = s.y - cy;
          const dist = Math.hypot(dx, dy) || 1;
          const speed = (260 + warpT * 2100) * (1 + s.layer * 0.45);
          s.x += (dx / dist) * speed * dt;
          s.y += (dy / dist) * speed * dt;
          const streakLen = 16 + warpT * 130 * (1 + s.layer * 0.35);

          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.r * (1 + warpT * 0.9);
          ctx.globalAlpha = Math.min(1, 0.6 + warpT * 0.4);
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(
            s.x - (dx / dist) * streakLen,
            s.y - (dy / dist) * streakLen
          );
          ctx.stroke();
        } else {
          s.x -= layerSpeeds[s.layer] * dt;
          s.y += layerSpeeds[s.layer] * 0.15 * dt;
          if (s.x < -4) s.x = width + 4;
          if (s.y > height + 4) s.y = -4;

          const twinkle =
            0.5 + 0.5 * Math.sin(elapsedSec * s.twinkleSpeed + s.phase);
          const alpha = Math.min(1, s.baseAlpha * twinkle);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();

          // Subtle 4-point telescope diffraction spikes on bright foreground stars
          if (s.layer === 2 && i % 5 === 0 && twinkle > 0.72) {
            const spike = s.r * 4.5 * twinkle;
            ctx.strokeStyle = s.color;
            ctx.lineWidth = 0.7;
            ctx.globalAlpha = alpha * 0.55;
            ctx.beginPath();
            ctx.moveTo(s.x - spike, s.y);
            ctx.lineTo(s.x + spike, s.y);
            ctx.moveTo(s.x, s.y - spike);
            ctx.lineTo(s.x, s.y + spike);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // Shooting star flying from upper-left to center (0.25s -> 1.15s), then bursting into the lamp
      const targetX = cx;
      const targetY = cy * 0.72;
      if (!isWarp && elapsedSec >= 0.25 && elapsedSec < 1.15) {
        const t = Math.min(1, (elapsedSec - 0.25) / 0.9);
        const ease = 1 - Math.pow(1 - t, 2);
        const startX = width * 0.12;
        const startY = height * 0.14;
        const ctrlX = width * 0.42;
        const ctrlY = height * 0.18;
        const sx =
          (1 - ease) * (1 - ease) * startX +
          2 * (1 - ease) * ease * ctrlX +
          ease * ease * targetX;
        const sy =
          (1 - ease) * (1 - ease) * startY +
          2 * (1 - ease) * ease * ctrlY +
          ease * ease * targetY;

        // Comet streak behind shooting star
        const tailX = sx - (isPhone ? 55 : 95) * (1 - t * 0.4);
        const tailY = sy - (isPhone ? 28 : 48) * (1 - t * 0.4);
        const streakGrad = ctx.createLinearGradient(tailX, tailY, sx, sy);
        streakGrad.addColorStop(0, 'rgba(249, 168, 212, 0)');
        streakGrad.addColorStop(0.5, 'rgba(253, 230, 138, 0.75)');
        streakGrad.addColorStop(1, '#FFFFFF');
        ctx.strokeStyle = streakGrad;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        // Bright golden-white shooting star head
        const headGlow = ctx.createRadialGradient(sx, sy, 1, sx, sy, 18 + t * 12);
        headGlow.addColorStop(0, '#FFFFFF');
        headGlow.addColorStop(0.4, 'rgba(253, 230, 138, 0.85)');
        headGlow.addColorStop(1, 'rgba(244, 114, 182, 0)');
        ctx.fillStyle = headGlow;
        ctx.beginPath();
        ctx.arc(sx, sy, 18 + t * 12, 0, Math.PI * 2);
        ctx.fill();

        // Emit comet sparkles along path
        const emitCount = isPhone ? 2 : 3;
        for (let k = 0; k < emitCount; k += 1) {
          dust.push({
            x: sx + (Math.random() - 0.5) * 6,
            y: sy + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 35 - 25,
            vy: (Math.random() - 0.5) * 35 - 15,
            life: 0,
            maxLife: 0.45 + Math.random() * 0.3,
            size: 1.5 + Math.random() * 2,
            color: k % 2 === 0 ? '#FDE68A' : '#F9A8D4',
          });
        }
      }

      // Golden burst when shooting star transforms into the lamp (1.15s)
      if (!swirlSpawned && elapsedSec >= 1.15) {
        swirlSpawned = true;
        const count = isPhone ? 32 : 52;
        for (let i = 0; i < count; i += 1) {
          const ang = (Math.PI * 2 * i) / count;
          const spd = 50 + Math.random() * 120;
          dust.push({
            x: targetX,
            y: targetY,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 20,
            life: 0,
            maxLife: 0.85 + Math.random() * 0.45,
            size: 2 + Math.random() * 2.5,
            color: i % 3 === 0 ? '#FDE68A' : i % 3 === 1 ? '#F9A8D4' : '#DDD6FE',
          });
        }
      }

      for (let i = dust.length - 1; i >= 0; i -= 1) {
        const pt = dust[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          dust.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.96;
        pt.vy *= 0.96;
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    window.addEventListener('resize', resize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion]);

  return (
    <div
      data-intro="galaxy"
      role="region"
      aria-label="Welcome to Just Dish's Things"
      className="fixed inset-0 z-50 overflow-hidden select-none flex flex-col items-center justify-center px-4 bg-[#070616]"
    >
      {/* Real photorealistic Milky Way galaxy image with slow cosmic drift & warp zoom */}
      <motion.img
        src={`${import.meta.env.BASE_URL}galaxy-bg.jpg`}
        alt=""
        aria-hidden="true"
        initial={reducedMotion ? { scale: 1.04 } : { scale: 1.02, opacity: 0.75 }}
        animate={
          warping && !reducedMotion
            ? { scale: 2.15, opacity: 1 }
            : reducedMotion
            ? { scale: 1.04, opacity: 1 }
            : { scale: [1.02, 1.11], opacity: 1 }
        }
        transition={
          warping && !reducedMotion
            ? { duration: 1.1, ease: [0.22, 1, 0.36, 1] }
            : reducedMotion
            ? { duration: 0.3 }
            : {
                scale: { duration: 14, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' },
                opacity: { duration: 0.8 },
              }
        }
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* Soft plum-pink atmospheric vignette for contrast & Dream Planner harmony */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(25,14,54,0.28)_0%,rgba(12,8,28,0.68)_75%,rgba(7,6,22,0.85)_100%)]"
      />

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Skip link in corner */}
      <button
        type="button"
        onClick={finishIntro}
        className="absolute top-4 right-4 z-20 min-h-[44px] px-4 py-2 rounded-full text-xs font-bold text-white/85 hover:text-white bg-white/10 hover:bg-white/20 border border-white/20 backdrop-blur-md transition cursor-pointer"
      >
        Skip
      </button>

      {/* Warp-speed pink-lavender flash */}
      {warping && !reducedMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.2, 0.85, 1] }}
          transition={{ duration: 1.1, times: [0, 0.45, 0.85, 1], ease: 'easeIn' }}
          className="pointer-events-none fixed inset-0 z-30 bg-gradient-to-br from-[#FBCFE8] via-[#E9D5FF] to-[#DBEAFE]"
        />
      )}

      {/* Center Stage: Genie Pachuu + Lamp + Word-by-word Script + CTA */}
      <motion.div
        animate={
          warping && !reducedMotion
            ? { scale: 1.65, y: -30, opacity: 0 }
            : { scale: 1, y: 0, opacity: 1 }
        }
        transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center text-center max-w-xl w-full"
      >
        {/* Genie rising out of the golden lamp */}
        <div className="relative flex flex-col items-center min-h-[144px] justify-end mb-4">
          {showGenie && (
            <motion.div
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 44, scale: 0.35, rotate: -360 }
              }
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              transition={
                reducedMotion
                  ? { duration: 0.3 }
                  : { type: 'spring', stiffness: 180, damping: 16, duration: 0.85 }
              }
              className="relative z-10"
            >
              <GeniePachuu mood={genieMood} size={96} withCursor={warping} />
            </motion.div>
          )}

          {showLamp && (
            <motion.div
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.2, rotate: -14 }
              }
              animate={
                reducedMotion
                  ? { opacity: 1 }
                  : {
                      opacity: 1,
                      scale: [0.2, 1.15, 1],
                      rotate: [0, -5, 5, 0],
                    }
              }
              transition={
                reducedMotion
                  ? { duration: 0.3 }
                  : {
                      scale: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
                      rotate: { duration: 0.65, delay: 0.2, ease: 'easeInOut' },
                    }
              }
              className="-mt-3"
            >
              <GoldenLampSvg />
            </motion.div>
          )}
        </div>

        {/* Word-by-word scripted lines */}
        <div className="space-y-2 min-h-[108px] flex flex-col items-center justify-center px-2">
          {INTRO_LINES.slice(0, visibleLinesCount).map((line, lineIdx) => {
            const words = line.split(' ');
            const isFirst = lineIdx === 0;
            return (
              <p
                key={line}
                className={
                  isFirst
                    ? 'font-[var(--font-rounded)] text-xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-white via-[#FCE7F3] to-[#F9A8D4] bg-clip-text text-transparent drop-shadow-[0_0_16px_rgba(244,114,182,0.45)]'
                    : 'font-[var(--font-body)] text-sm sm:text-lg font-bold text-[#FCE7F3] drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]'
                }
              >
                {words.map((word, wIdx) => (
                  <motion.span
                    key={`${lineIdx}-${wIdx}`}
                    initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 0.24, delay: wIdx * 0.055 }
                    }
                    className="inline-block mr-[0.28em]"
                  >
                    {word}{' '}
                  </motion.span>
                ))}
              </p>
            );
          })}
        </div>

        {/* CTA Button */}
        {showButton && (
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6"
          >
            <motion.button
              ref={enterBtnRef}
              autoFocus
              type="button"
              onClick={handleEnter}
              animate={
                reducedMotion
                  ? undefined
                  : {
                      boxShadow: [
                        '0 0 24px rgba(244,114,182,0.45), 0 10px 28px -6px rgba(167,139,250,0.45)',
                        '0 0 38px rgba(244,114,182,0.75), 0 12px 34px -4px rgba(167,139,250,0.65)',
                        '0 0 24px rgba(244,114,182,0.45), 0 10px 28px -6px rgba(167,139,250,0.45)',
                      ],
                    }
              }
              transition={
                reducedMotion
                  ? undefined
                  : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
              }
              className="min-h-[52px] px-8 py-3.5 rounded-full bg-gradient-to-r from-white via-[#FCE7F3] to-[#E9D5FF] text-[#3B0F38] font-[var(--font-display)] text-base sm:text-lg font-extrabold tracking-tight border border-white/90 hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-4"
            >
              Let&apos;s dive in ✨
            </motion.button>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
};
