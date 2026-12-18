import React, { useCallback, useEffect, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export interface CarouselProps {
  children: React.ReactNode;
  ariaLabel: string;
  slideClassName?: string;
  showArrows?: boolean;
  showDots?: boolean;
  align?: 'start' | 'center' | 'end';
  loop?: boolean;
  onSelectIndex?: (index: number) => void;
  className?: string;
}

export const Carousel: React.FC<CarouselProps> = ({
  children,
  ariaLabel,
  slideClassName = 'flex-[0_0_auto]',
  showArrows = true,
  showDots = true,
  align = 'start',
  loop = false,
  onSelectIndex,
  className = '',
}) => {
  const reducedMotion = usePrefersReducedMotion();
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align,
    loop,
    containScroll: loop ? false : 'trimSnaps',
    dragFree: false,
    duration: reducedMotion ? 0 : 25,
  });

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [snapCount, setSnapCount] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const syncState = useCallback(() => {
    if (!emblaApi) return;
    const idx = emblaApi.selectedScrollSnap();
    setSelectedIndex(idx);
    setSnapCount(emblaApi.scrollSnapList().length);
    setCanPrev(emblaApi.canScrollPrev());
    setCanNext(emblaApi.canScrollNext());
    onSelectIndex?.(idx);
  }, [emblaApi, onSelectIndex]);

  useEffect(() => {
    if (!emblaApi) return;
    syncState();
    emblaApi.on('select', syncState);
    emblaApi.on('reInit', syncState);
    return () => {
      emblaApi.off('select', syncState);
      emblaApi.off('reInit', syncState);
    };
  }, [emblaApi, syncState]);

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
      emblaApi.scrollTo(Math.max(0, snapCount - 1));
    }
  };

  const slides = React.Children.toArray(children);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={`relative max-w-full overflow-hidden focus-visible:rounded-2xl ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0 max-w-full">
        {showArrows && (
          <button
            type="button"
            onClick={() => emblaApi?.scrollPrev()}
            disabled={!canPrev}
            aria-label={`Previous ${ariaLabel} slide`}
            className="inline-flex min-w-[44px] min-h-[44px] items-center justify-center rounded-full bg-white/12 border border-white/20 text-white hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed transition shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <div ref={emblaRef} className="overflow-hidden flex-1 min-w-0">
          <div className="flex gap-3 touch-pan-y select-none">
            {slides.map((child, idx) => (
              <div key={idx} className={slideClassName}>
                {child}
              </div>
            ))}
          </div>
        </div>

        {showArrows && (
          <button
            type="button"
            onClick={() => emblaApi?.scrollNext()}
            disabled={!canNext}
            aria-label={`Next ${ariaLabel} slide`}
            className="inline-flex min-w-[44px] min-h-[44px] items-center justify-center rounded-full bg-white/12 border border-white/20 text-white hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed transition shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {showDots && snapCount > 1 && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          {Array.from({ length: snapCount }).map((_, idx) => {
            const isActive = idx === selectedIndex;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Go to slide ${idx + 1} of ${snapCount}`}
                aria-current={isActive ? 'true' : undefined}
                onClick={() => emblaApi?.scrollTo(idx)}
                className="min-w-[24px] min-h-[24px] inline-flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`block h-2 rounded-full transition-all motion-reduce:transition-none ${
                    isActive ? 'w-6 bg-white' : 'w-2 bg-white/35 hover:bg-white/60'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
