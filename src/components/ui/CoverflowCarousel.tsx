import React, { useCallback, useEffect, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export interface CoverflowItem {
  id: string;
  title: string;
  subtitle: string;
  metric?: string;
  badge?: string;
  icon: React.ReactNode;
  accentColor?: string;
}

export interface CoverflowCarouselProps {
  items: CoverflowItem[];
  activeIndex?: number;
  onActiveChange?: (index: number) => void;
  onItemActivate?: (item: CoverflowItem, index: number) => void;
  ariaLabel?: string;
  className?: string;
}

export const CoverflowCarousel: React.FC<CoverflowCarouselProps> = ({
  items,
  activeIndex: controlledIndex,
  onActiveChange,
  onItemActivate,
  ariaLabel = 'Tracker coverflow carousel',
  className = '',
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: 'center',
    loop: false,
    containScroll: false,
    duration: reducedMotion ? 0 : 12,
  });

  const [selectedIndex, setSelectedIndex] = useState(controlledIndex ?? 0);

  const syncSelected = useCallback(() => {
    if (!emblaApi) return;
    const idx = emblaApi.selectedScrollSnap();
    setSelectedIndex(idx);
    onActiveChange?.(idx);
  }, [emblaApi, onActiveChange]);

  useEffect(() => {
    if (!emblaApi) return;
    syncSelected();
    emblaApi.on('select', syncSelected);
    emblaApi.on('reInit', syncSelected);
    return () => {
      emblaApi.off('select', syncSelected);
      emblaApi.off('reInit', syncSelected);
    };
  }, [emblaApi, syncSelected]);

  useEffect(() => {
    if (
      emblaApi &&
      typeof controlledIndex === 'number' &&
      controlledIndex !== emblaApi.selectedScrollSnap()
    ) {
      emblaApi.scrollTo(controlledIndex);
    }
  }, [emblaApi, controlledIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!emblaApi) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      emblaApi.scrollPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      emblaApi.scrollNext();
    } else if (e.key === 'Home') {
      e.preventDefault();
      emblaApi.scrollTo(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      emblaApi.scrollTo(Math.max(0, items.length - 1));
    }
  };

  const activeItem = items[selectedIndex];

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={`relative max-w-full overflow-hidden ${className}`}
    >
      <div aria-live="polite" className="sr-only">
        {activeItem
          ? `${activeItem.title} — ${activeItem.subtitle}${
              activeItem.metric ? `, ${activeItem.metric}` : ''
            }`
          : ''}
      </div>

      <div className="flex items-center gap-2 min-w-0 max-w-full">
        <button
          type="button"
          onClick={() => emblaApi?.scrollPrev()}
          disabled={selectedIndex <= 0}
          aria-label="Previous tracker"
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full bg-white/12 border border-white/20 text-white hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed transition shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div
          ref={emblaRef}
          className="overflow-hidden flex-1 min-w-0 py-3"
          style={{ perspective: reducedMotion ? undefined : '1000px' }}
        >
          <div className="flex items-center touch-pan-y select-none">
            {items.map((item, idx) => {
              const offset = idx - selectedIndex;
              const absOffset = Math.abs(offset);
              const isCenter = offset === 0;

              let transform = reducedMotion ? 'scale(1)' : 'perspective(1000px) scale(1)';
              if (!reducedMotion) {
                if (absOffset === 1) {
                  transform = `perspective(1000px) scale(0.88) rotateY(${
                    offset < 0 ? 18 : -18
                  }deg)`;
                } else if (absOffset >= 2) {
                  transform = `perspective(1000px) scale(0.76) rotateY(${
                    offset < 0 ? 28 : -28
                  }deg)`;
                }
              } else {
                transform = isCenter ? 'scale(1)' : 'scale(0.94)';
              }

              return (
                <div
                  key={item.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${idx + 1} of ${items.length}: ${item.title}`}
                  className="flex-[0_0_68%] sm:flex-[0_0_44%] lg:flex-[0_0_34%] px-2 min-w-0"
                >
                  <button
                    type="button"
                    tabIndex={isCenter ? 0 : -1}
                    aria-hidden={!isCenter}
                    aria-current={isCenter ? 'true' : undefined}
                    onClick={() => {
                      if (!isCenter) {
                        emblaApi?.scrollTo(idx);
                      } else {
                        onItemActivate?.(item, idx);
                      }
                    }}
                    aria-label={`${item.title} — ${item.subtitle}${
                      isCenter ? ' (open section)' : ' (focus card)'
                    }`}
                    style={{
                      transform,
                      opacity: absOffset >= 2 ? 0.65 : isCenter ? 1 : 0.85,
                      transition: reducedMotion
                        ? 'none'
                        : 'transform 260ms ease, opacity 260ms ease',
                    }}
                    className={`w-full text-left rounded-[24px] p-4 border transition cursor-pointer ${
                      isCenter
                        ? 'bloom-glass-elevated border-white/40 shadow-[0_18px_36px_-10px_rgba(24,2,14,0.6)]'
                        : 'bloom-glass border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-white/12 border border-white/20">
                        {item.icon}
                      </span>
                      {item.badge && (
                        <span className="rounded-full bg-white/15 border border-white/25 px-2.5 py-1 text-[11px] font-bold text-white">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <div className="mt-3">
                      <p className="font-[var(--font-display)] text-base font-bold text-white">
                        {item.title}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                    {item.metric && (
                      <p className="mt-3 text-sm font-bold text-[var(--accent-pink)]">
                        {item.metric}
                      </p>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => emblaApi?.scrollNext()}
          disabled={selectedIndex >= items.length - 1}
          aria-label="Next tracker"
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full bg-white/12 border border-white/20 text-white hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed transition shrink-0 cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {items.length > 1 && (
        <div className="mt-2 flex items-center justify-center gap-1.5">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Jump coverflow to ${item.title}`}
              aria-current={idx === selectedIndex ? 'true' : undefined}
              onClick={() => emblaApi?.scrollTo(idx)}
              className="min-w-[24px] min-h-[24px] inline-flex items-center justify-center cursor-pointer"
            >
              <span
                className={`block h-2 rounded-full transition-all motion-reduce:transition-none ${
                  idx === selectedIndex
                    ? 'w-6 bg-white'
                    : 'w-2 bg-white/35 hover:bg-white/60'
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
