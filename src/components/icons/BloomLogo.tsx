import React from 'react';

export interface BloomLogoProps {
  size?: number;
  showWordmark?: boolean;
  showYearBadge?: boolean;
  ariaLabel?: string;
  className?: string;
}

export type DishLogoProps = BloomLogoProps;

export const BloomLogo: React.FC<BloomLogoProps> = ({
  size = 40,
  showWordmark = true,
  showYearBadge = true,
  ariaLabel = "Just Dish's Things",
  className = '',
}) => {
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-3 select-none ${className}`}
    >
      <div
        aria-hidden="true"
        style={{ width: size, height: size }}
        className="shrink-0 rounded-2xl overflow-hidden border border-white/35 shadow-[0_8px_24px_rgba(255,122,184,0.38)] bg-white/10 backdrop-blur-md"
      >
        <img
          src={`${import.meta.env.BASE_URL}logo.jpg`}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover"
        />
      </div>

      {showWordmark && (
        <div aria-hidden="true" className="flex flex-col leading-tight min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-[var(--font-display)] text-base font-extrabold tracking-tight text-white">
              Just Dish&apos;s Things
            </span>
            {showYearBadge && (
              <span className="rounded-full bg-white/15 border border-white/25 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white shrink-0">
                2027
              </span>
            )}
          </div>
          <span className="text-xs font-semibold tracking-wide text-[var(--text-secondary)]">
            Dream Planner
          </span>
        </div>
      )}
    </div>
  );
};

export const DishLogo = BloomLogo;
