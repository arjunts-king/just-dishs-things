import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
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

interface TrailParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  len: number;
}

const LINE_1 = 'HEYY DISSHHH,';
const LINE_2 = "LET'S DIVE IN";

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotation: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.restore();
}

function cubicBezier(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
  t: number
): number {
  const u = 1 - t;
  return (
    u * u * u * p0 +
    3 * u * u * t * p1 +
    3 * u * t * t * p2 +
    t * t * t * p3
  );
}

export const GalaxyIntro: React.FC<GalaxyIntroProps> = ({ onComplete }) => {
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const enterBtnRef = useRef<HTMLButtonElement | null>(null);

  const [showText, setShowText] = useState(reducedMotion);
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
    setWarping(true);
    window.setTimeout(() => {
      finishIntro();
    }, 1150);
  };

  // Timeline triggers for Framer Motion text (2.4s) and CTA button (3.4s)
  useEffect(() => {
    if (reducedMotion) {
      setShowText(true);
      setShowButton(true);
      return;
    }
    const textTimer = window.setTimeout(() => setShowText(true), 2400);
    const btnTimer = window.setTimeout(() => setShowButton(true), 3400);
    return () => {
      window.clearTimeout(textTimer);
      window.clearTimeout(btnTimer);
    };
  }, [reducedMotion]);

  // Focus button when it appears
  useEffect(() => {
    if (!showButton) return;
    enterBtnRef.current?.focus();
  }, [showButton]);

  // Canvas galaxy, flying star, trail, shooting stars, and warp-speed streaks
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
    const starCount = isPhone ? 75 : 170;
    const starColors = ['#FFFFFF', '#FBCFE8', '#DDD6FE', '#FDE68A', '#BAE6FD'];

    const stars: Star[] = Array.from({ length: starCount }, (_, idx) => {
      const layer = (idx % 3) as 0 | 1 | 2;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        layer,
        r: layer === 0 ? 0.8 + Math.random() * 0.7 : layer === 1 ? 1.1 + Math.random() * 1.0 : 1.5 + Math.random() * 1.3,
        baseAlpha: 0.35 + Math.random() * 0.65,
        twinkleSpeed: 1.2 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
        color: starColors[idx % starColors.length],
      };
    });

    const trail: TrailParticle[] = [];
    const shootingStars: ShootingStar[] = [];
    let shot1Spawned = false;
    let shot2Spawned = false;
    let burstSpawned = false;

    const drawBackdrop = (elapsedSec: number) => {
      const fadeIn = reducedMotion ? 1 : Math.min(1, elapsedSec / 0.65);
      const bg = ctx.createLinearGradient(0, 0, width * 0.7, height);
      bg.addColorStop(0, '#07091D');
      bg.addColorStop(0.52, '#150F35');
      bg.addColorStop(1, '#2C103C');
      ctx.globalAlpha = fadeIn;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Soft pink & lavender nebula clouds
      const neb1 = ctx.createRadialGradient(
        width * 0.25,
        height * 0.3,
        10,
        width * 0.25,
        height * 0.3,
        Math.max(width, height) * 0.5
      );
      neb1.addColorStop(0, 'rgba(244, 114, 182, 0.24)');
      neb1.addColorStop(0.55, 'rgba(192, 132, 252, 0.10)');
      neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, width, height);

      const neb2 = ctx.createRadialGradient(
        width * 0.76,
        height * 0.68,
        10,
        width * 0.76,
        height * 0.68,
        Math.max(width, height) * 0.46
      );
      neb2.addColorStop(0, 'rgba(167, 139, 250, 0.24)');
      neb2.addColorStop(0.5, 'rgba(244, 114, 182, 0.10)');
      neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    };

    if (reducedMotion) {
      drawBackdrop(1);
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
      drawBackdrop(elapsedSec);

      const isWarp = warpingRef.current;
      const warpT = isWarp
        ? Math.min(1, (now - warpStartRef.current) / 1150)
        : 0;
      const cx = width / 2;
      const cy = height / 2;

      // 3 layers of drifting, twinkling stars (or radial warp streaks)
      const layerSpeeds = [7, 16, 28];
      for (const s of stars) {
        if (isWarp) {
          const dx = s.x - cx;
          const dy = s.y - cy;
          const dist = Math.hypot(dx, dy) || 1;
          const speed = (220 + warpT * 1900) * (1 + s.layer * 0.45);
          s.x += (dx / dist) * speed * dt;
          s.y += (dy / dist) * speed * dt;
          const streakLen = 14 + warpT * 110 * (1 + s.layer * 0.35);

          ctx.save();
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.r * (1 + warpT * 0.9);
          ctx.globalAlpha = Math.min(1, 0.55 + warpT * 0.45);
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(
            s.x - (dx / dist) * streakLen,
            s.y - (dy / dist) * streakLen
          );
          ctx.stroke();
          ctx.restore();
        } else {
          s.x -= layerSpeeds[s.layer] * dt;
          s.y += layerSpeeds[s.layer] * 0.18 * dt;
          if (s.x < -4) s.x = width + 4;
          if (s.y > height + 4) s.y = -4;

          const twinkle =
            0.55 + 0.45 * Math.sin(elapsedSec * s.twinkleSpeed + s.phase);
          ctx.globalAlpha = Math.min(1, s.baseAlpha * twinkle);
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Spawn 2 small shooting stars behind the main star
      if (!shot1Spawned && elapsedSec >= 0.85) {
        shot1Spawned = true;
        shootingStars.push({
          x: width * 0.12,
          y: height * 0.18,
          vx: width * 0.65,
          vy: height * 0.24,
          life: 0,
          maxLife: 0.75,
          len: isPhone ? 55 : 90,
        });
      }
      if (!shot2Spawned && elapsedSec >= 1.45) {
        shot2Spawned = true;
        shootingStars.push({
          x: width * 0.85,
          y: height * 0.14,
          vx: -width * 0.52,
          vy: height * 0.28,
          life: 0,
          maxLife: 0.7,
          len: isPhone ? 50 : 85,
        });
      }

      for (let i = shootingStars.length - 1; i >= 0; i -= 1) {
        const sh = shootingStars[i];
        sh.life += dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        const p = sh.life / sh.maxLife;
        if (p >= 1) {
          shootingStars.splice(i, 1);
          continue;
        }
        const mag = Math.hypot(sh.vx, sh.vy) || 1;
        const tx = sh.x - (sh.vx / mag) * sh.len;
        const ty = sh.y - (sh.vy / mag) * sh.len;
        const grad = ctx.createLinearGradient(tx, ty, sh.x, sh.y);
        grad.addColorStop(0, 'rgba(249, 168, 212, 0)');
        grad.addColorStop(1, `rgba(255, 255, 255, ${1 - p})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(sh.x, sh.y);
        ctx.stroke();
      }

      // Main glowing 5-point star (0.5s -> 2.0s flight + loop, 2.0s burst, then floats beside title)
      if (!isWarp && elapsedSec >= 0.5) {
        let starX = cx;
        let starY = cy * 0.84;
        let starRadius = isPhone ? 13 : 16;
        let starRot = elapsedSec * 0.8;

        if (elapsedSec < 2.0) {
          const t = Math.min(1, (elapsedSec - 0.5) / 1.5);
          // Curved approach + single loop near center
          const bx = cubicBezier(
            width * 0.14,
            width * 0.32,
            width * 0.78,
            cx,
            t
          );
          const by = cubicBezier(
            height * 0.16,
            height * 0.65,
            height * 0.25,
            cy * 0.84,
            t
          );
          const loopAmt = t > 0.62 ? Math.sin(((t - 0.62) / 0.38) * Math.PI * 2) : 0;
          const loopRadius = isPhone ? 24 : 36;
          starX = bx + Math.cos(t * Math.PI * 4) * loopRadius * Math.abs(loopAmt);
          starY = by + Math.sin(t * Math.PI * 4) * loopRadius * 0.65 * Math.abs(loopAmt);
          starRadius = (isPhone ? 5 : 6) + t * (isPhone ? 10 : 12);
          starRot = t * Math.PI * 2.5;

          // Emit sparkling pink-gold trail
          const count = isPhone ? 2 : 3;
          for (let k = 0; k < count; k += 1) {
            trail.push({
              x: starX + (Math.random() - 0.5) * 6,
              y: starY + (Math.random() - 0.5) * 6,
              vx: (Math.random() - 0.5) * 28,
              vy: (Math.random() - 0.5) * 28,
              life: 0,
              maxLife: 0.55 + Math.random() * 0.35,
              size: 1.5 + Math.random() * 2.2,
              color: Math.random() > 0.45 ? '#F9A8D4' : '#FDE68A',
            });
          }
        } else {
          // Burst into sparkles at 2.0s
          if (!burstSpawned) {
            burstSpawned = true;
            const burstCount = isPhone ? 26 : 44;
            for (let b = 0; b < burstCount; b += 1) {
              const ang = (Math.PI * 2 * b) / burstCount + Math.random() * 0.2;
              const spd = 45 + Math.random() * (isPhone ? 110 : 165);
              trail.push({
                x: cx,
                y: cy * 0.84,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                life: 0,
                maxLife: 0.75 + Math.random() * 0.45,
                size: 1.8 + Math.random() * 2.4,
                color: b % 2 === 0 ? '#F9A8D4' : '#FDE68A',
              });
            }
          }

          // Float smoothly beside the title after 2.4s
          const settleT = Math.min(1, (elapsedSec - 2.0) / 0.7);
          const ease = 1 - Math.pow(1 - settleT, 3);
          const targetX = isPhone ? width * 0.87 : Math.min(width * 0.76, cx + 270);
          const targetY =
            cy * (isPhone ? 0.34 : 0.38) + Math.sin(elapsedSec * 2.1) * 5;
          starX = cx + (targetX - cx) * ease;
          starY = cy * 0.84 + (targetY - cy * 0.84) * ease;
          starRadius = isPhone ? 12 : 15;
          starRot = Math.sin(elapsedSec * 1.3) * 0.18;
        }

        // Draw star glow + 5-point star
        ctx.save();
        const glow = ctx.createRadialGradient(
          starX,
          starY,
          1,
          starX,
          starY,
          starRadius * 3.2
        );
        glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        glow.addColorStop(0.35, 'rgba(253, 230, 138, 0.65)');
        glow.addColorStop(0.7, 'rgba(244, 114, 182, 0.25)');
        glow.addColorStop(1, 'rgba(244, 114, 182, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(starX, starY, starRadius * 3.2, 0, Math.PI * 2);
        ctx.fill();

        drawFivePointStar(
          ctx,
          starX,
          starY,
          starRadius,
          starRadius * 0.45,
          starRot
        );
        const starFill = ctx.createLinearGradient(
          starX - starRadius,
          starY - starRadius,
          starX + starRadius,
          starY + starRadius
        );
        starFill.addColorStop(0, '#FFFFFF');
        starFill.addColorStop(0.6, '#FDE68A');
        starFill.addColorStop(1, '#F9A8D4');
        ctx.fillStyle = starFill;
        ctx.fill();
        ctx.restore();
      }

      // Render & update trail/burst particles
      for (let i = trail.length - 1; i >= 0; i -= 1) {
        const pt = trail[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          trail.splice(i, 1);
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
      className="fixed inset-0 z-50 overflow-hidden select-none flex flex-col items-center justify-center px-4"
    >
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

      {/* Title & CTA */}
      <motion.div
        animate={
          warping && !reducedMotion
            ? { scale: 1.75, opacity: 0 }
            : { scale: 1, opacity: 1 }
        }
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center text-center max-w-2xl w-full"
      >
        {showText && (
          <div className="space-y-2 sm:space-y-3">
            <h1 className="font-[var(--font-rounded)] font-extrabold tracking-tight leading-[1.08] flex flex-col items-center">
              <span
                className="whitespace-nowrap inline-flex flex-wrap justify-center"
                style={{ fontSize: 'clamp(1.75rem, 8.2vw, 4rem)' }}
              >
                {LINE_1.split('').map((ch, idx) => (
                  <motion.span
                    key={`l1-${idx}`}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.7 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={
                      reducedMotion
                        ? { duration: 0.3 }
                        : {
                            type: 'spring',
                            stiffness: 340,
                            damping: 16,
                            delay: idx * 0.032,
                          }
                    }
                    className="inline-block bg-gradient-to-b from-white via-[#FCE7F3] to-[#F472B6] bg-clip-text text-transparent drop-shadow-[0_0_22px_rgba(244,114,182,0.55)]"
                  >
                    {ch === ' ' ? '\u00A0' : ch}
                  </motion.span>
                ))}
              </span>

              <span
                className="whitespace-nowrap inline-flex flex-wrap justify-center"
                style={{ fontSize: 'clamp(1.75rem, 8.2vw, 4rem)' }}
              >
                {LINE_2.split('').map((ch, idx) => (
                  <motion.span
                    key={`l2-${idx}`}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.7 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={
                      reducedMotion
                        ? { duration: 0.3 }
                        : {
                            type: 'spring',
                            stiffness: 340,
                            damping: 16,
                            delay: 0.42 + idx * 0.032,
                          }
                    }
                    className="inline-block bg-gradient-to-b from-white via-[#FCE7F3] to-[#F472B6] bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(244,114,182,0.60)]"
                  >
                    {ch === ' ' ? '\u00A0' : ch}
                  </motion.span>
                ))}
              </span>
            </h1>
          </div>
        )}

        {showButton && (
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="mt-8"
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
