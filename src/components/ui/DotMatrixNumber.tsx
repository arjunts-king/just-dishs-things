import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export interface DotMatrixNumberProps {
  value: number | string;
  unit?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  color?: string;
  glow?: boolean;
  animate?: boolean;
  ariaLabel?: string;
  className?: string;
}

const GLYPHS_5X7: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  ',': ['00000', '00000', '00000', '00000', '00110', '00100', '01000'],
};

const GLYPHS_3X7: Record<string, string[]> = {
  '.': ['000', '000', '000', '000', '000', '010', '010'],
  ':': ['000', '010', '010', '000', '010', '010', '000'],
};

const SIZE_CONFIG: Record<
  NonNullable<DotMatrixNumberProps['size']>,
  { step: number; r: number; gap: number; unitClass: string }
> = {
  sm: { step: 3.4, r: 1.25, gap: 3, unitClass: 'text-xs' },
  md: { step: 4.8, r: 1.75, gap: 4, unitClass: 'text-sm' },
  lg: { step: 6.4, r: 2.35, gap: 5, unitClass: 'text-lg' },
  xl: { step: 8.2, r: 3.0, gap: 6, unitClass: 'text-2xl' },
};

const GlyphSvg: React.FC<{
  char: string;
  step: number;
  r: number;
  color: string;
}> = ({ char, step, r, color }) => {
  const rows3 = GLYPHS_3X7[char];
  const rows5 = GLYPHS_5X7[char];
  const rows = rows3 ?? rows5;

  if (!rows) {
    return (
      <span
        className="font-bold leading-none"
        style={{ color, fontSize: step * 5 }}
      >
        {char}
      </span>
    );
  }

  const cols = rows[0].length;
  const width = cols * step;
  const height = 7 * step;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className="block shrink-0"
    >
      {rows.map((row, rowIndex) =>
        row.split('').map((cell, colIndex) => {
          if (cell !== '1') return null;
          return (
            <circle
              key={`${rowIndex}-${colIndex}`}
              cx={colIndex * step + step / 2}
              cy={rowIndex * step + step / 2}
              r={r}
              fill={color}
            />
          );
        })
      )}
    </svg>
  );
};

export const DotMatrixNumber: React.FC<DotMatrixNumberProps> = ({
  value,
  unit,
  size = 'lg',
  color = 'var(--text-primary)',
  glow = true,
  animate = true,
  ariaLabel,
  className = '',
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const str = String(value);
  const chars = str.split('');
  const cfg = SIZE_CONFIG[size];
  const shouldAnimate = animate && !reducedMotion;
  const readableText = ariaLabel ?? `${str}${unit ? ` ${unit}` : ''}`;

  return (
    <span
      className={`inline-flex items-baseline ${className}`}
      aria-label={readableText}
    >
      <span className="sr-only">{readableText}</span>
      <span
        aria-hidden="true"
        className="inline-flex items-end"
        style={{
          gap: `${cfg.gap}px`,
          filter: glow
            ? 'drop-shadow(0 0 6px rgba(255, 255, 255, 0.45))'
            : undefined,
        }}
      >
        {chars.map((char, idx) => {
          const slotKey = `pos-${chars.length - idx}`;
          if (!shouldAnimate) {
            return (
              <GlyphSvg
                key={slotKey}
                char={char}
                step={cfg.step}
                r={cfg.r}
                color={color}
              />
            );
          }

          return (
            <span key={slotKey} className="inline-flex overflow-hidden">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`${slotKey}-${char}`}
                  initial={{ y: 8, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -8, opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="inline-flex"
                >
                  <GlyphSvg
                    char={char}
                    step={cfg.step}
                    r={cfg.r}
                    color={color}
                  />
                </motion.span>
              </AnimatePresence>
            </span>
          );
        })}

        {unit && (
          <span
            className={`ml-1 font-[var(--font-display)] font-bold leading-none text-[var(--text-secondary)] ${cfg.unitClass}`}
          >
            {unit}
          </span>
        )}
      </span>
    </span>
  );
};
