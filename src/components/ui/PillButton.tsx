import React from 'react';

export interface PillButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  variant?: 'glass' | 'solid-white' | 'subtle' | 'accent' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
  toggle?: boolean;
  icon?: React.ReactNode;
  badge?: string | number;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PillButtonProps['size']>, string> = {
  sm: 'min-h-[36px] px-3.5 py-1.5 text-xs gap-1.5',
  md: 'min-h-[44px] px-4 py-2 text-sm gap-2',
  lg: 'min-h-[48px] px-5 py-2.5 text-base gap-2.5',
};

const VARIANT_CLASSES: Record<
  NonNullable<PillButtonProps['variant']>,
  string
> = {
  glass:
    'bg-[var(--glass-bg)] text-white border border-[var(--glass-border)] hover:border-[var(--glass-border-strong)] hover:bg-white/15',
  'solid-white':
    'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] border border-white shadow-[var(--pill-active-shadow)] font-bold',
  subtle:
    'bg-[var(--glass-bg-subtle)] text-white border border-[var(--glass-border)] hover:bg-white/20',
  accent:
    'bg-[var(--accent-pink)] text-[#3D0724] border border-white/40 font-bold hover:brightness-105 shadow-[0_8px_20px_-4px_rgba(255,122,184,0.45)]',
  ghost:
    'bg-transparent text-white/90 border border-transparent hover:bg-white/12 hover:text-white',
};

export const PillButton: React.FC<PillButtonProps> = ({
  children,
  variant = 'glass',
  size = 'md',
  active,
  toggle = false,
  icon,
  badge,
  type = 'button',
  className = '',
  'aria-pressed': ariaPressedProp,
  ...rest
}) => {
  const isActive = active === true;
  const effectiveVariant = isActive ? 'solid-white' : variant;
  const computedAriaPressed =
    ariaPressedProp !== undefined
      ? ariaPressedProp
      : toggle
      ? Boolean(active)
      : undefined;

  return (
    <button
      type={type}
      {...rest}
      aria-pressed={computedAriaPressed}
      className={`inline-flex items-center justify-center rounded-full font-semibold transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 focus-visible:shadow-[0_0_0_5px_var(--focus-ring-glow)] ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[effectiveVariant]} ${className}`}
    >
      {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
      <span>{children}</span>
      {badge !== undefined && (
        <span
          className={`ml-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold leading-none ${
            effectiveVariant === 'solid-white'
              ? 'bg-[#5A0E31]/12 text-[var(--pill-active-text)]'
              : 'bg-white/20 text-white'
          }`}
        >
          {badge}
        </span>
      )}
    </button>
  );
};
