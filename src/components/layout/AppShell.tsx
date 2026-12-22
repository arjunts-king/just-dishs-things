import React, { useEffect, useState } from 'react';
import { usePlanner } from '../../store/PlannerContext';
import { get2027GoalsProgress } from '../../store/selectors';
import { BloomLogo } from '../icons/BloomLogo';
import { SparkleIcon } from '../icons/GlossyIcons';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(min-width: 768px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  return isDesktop;
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { state, setActiveSection } = usePlanner();
  const goalsProgress = get2027GoalsProgress(state);
  const isDesktop = useIsDesktop();

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = state.profile.theme;
    }
  }, [state.profile.theme]);

  return (
    <div className="relative min-h-dvh w-full text-[var(--text-primary)]">
      {/* Fixed non-interactive ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        style={{ background: 'var(--bg-canvas)' }}
      >
        <div
          className="absolute -top-28 -left-24 h-[460px] w-[460px] rounded-full blur-3xl"
          style={{ background: 'var(--glow-1)' }}
        />
        <div
          className="absolute bottom-[-80px] right-[-60px] h-[440px] w-[440px] rounded-full blur-3xl"
          style={{ background: 'var(--glow-2)' }}
        />
        <div
          className="absolute top-[18%] left-[8%] h-3 w-3 rounded-full bg-[#FDE047]/45"
        />
        <div
          className="absolute top-[14%] right-[26%] h-2.5 w-2.5 rounded-full bg-[#93C5FD]/55"
        />
        <div
          className="absolute bottom-[20%] left-[22%] h-2 w-2 rounded-full bg-[#F9A8D4]/55"
        />
        <div
          className="absolute bottom-[14%] right-[14%] h-3 w-3 rounded-full bg-[#C4B5FD]/50"
        />
      </div>

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#5A0E31] shadow-lg"
      >
        Skip to content
      </a>

      <div className="mx-auto w-full max-w-[1440px] overflow-x-hidden px-3 sm:px-5 lg:px-6 pt-3 sm:pt-4 flex flex-col md:flex-row gap-4 lg:gap-6">
        <div className="w-full flex-1 min-w-0 flex flex-col md:order-2">
          {/* Compact mobile header — omitted when desktop viewport is active so hidden 2027 never precedes visible desktop content */}
          {!isDesktop && (
            <header className="flex md:hidden items-center justify-between gap-3 mb-3 px-1">
              <BloomLogo size={34} showWordmark showYearBadge />
              <button
                type="button"
                onClick={() => setActiveSection('goals')}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-[var(--glass-bg)] border border-white/25 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <SparkleIcon size={15} />
                <span>2027</span>
                <span className="text-[#FCE7F3]">
                  {goalsProgress.percent}%
                </span>
              </button>
            </header>
          )}

          <main
            id="main-content"
            className="flex-1 w-full max-w-full min-w-0 overflow-x-hidden pb-24 md:pb-8"
          >
            {children}
          </main>
        </div>

        <Sidebar />
      </div>

      <MobileNav />
    </div>
  );
};
