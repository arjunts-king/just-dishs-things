import React, { useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { GlassCard } from './GlassCard';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export interface ExpandingCardProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggle?: (nextExpanded: boolean) => void;
  variant?: 'default' | 'elevated' | 'subtle';
  delay?: number;
  className?: string;
}

export const ExpandingCard: React.FC<ExpandingCardProps> = ({
  title,
  subtitle,
  icon,
  headerRight,
  children,
  defaultExpanded = true,
  expanded: controlledExpanded,
  onToggle,
  variant = 'default',
  delay = 0,
  className = '',
}) => {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const reducedMotion = usePrefersReducedMotion();
  const headingId = useId();
  const panelId = useId();

  const isExpanded =
    controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const handleToggle = () => {
    const next = !isExpanded;
    if (controlledExpanded === undefined) {
      setInternalExpanded(next);
    }
    onToggle?.(next);
  };

  return (
    <GlassCard
      as="section"
      aria-labelledby={headingId}
      variant={variant}
      delay={delay}
      className={className}
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="flex-1 min-w-0 min-h-[44px] flex items-center justify-between gap-3 text-left rounded-2xl px-1 py-1 hover:bg-white/5 transition cursor-pointer"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            {icon && <span className="shrink-0">{icon}</span>}
            <span className="min-w-0">
              <span
                id={headingId}
                className="block font-[var(--font-display)] text-lg font-bold text-white truncate"
              >
                {title}
              </span>
              {subtitle && (
                <span className="block text-xs text-[var(--text-secondary)] truncate">
                  {subtitle}
                </span>
              )}
            </span>
          </span>
          <ChevronDown
            className={`w-5 h-5 text-white/85 shrink-0 transition-transform duration-200 ${
              isExpanded ? 'rotate-180' : 'rotate-0'
            }`}
            aria-hidden="true"
          />
        </button>

        {headerRight && (
          <div className="shrink-0 flex items-center gap-2">{headerRight}</div>
        )}
      </div>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            id={panelId}
            initial={reducedMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reducedMotion ? undefined : { height: 0, opacity: 0 }}
            transition={{
              duration: reducedMotion ? 0 : 0.24,
              ease: 'easeOut',
            }}
            className="overflow-hidden"
          >
            <div className="pt-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </GlassCard>
  );
};
