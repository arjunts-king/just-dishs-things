import React, { useEffect, useRef, useState } from 'react';
import { MoreHorizontal, X } from 'lucide-react';
import { usePlanner } from '../../store/PlannerContext';
import { get2027GoalsProgress } from '../../store/selectors';
import type { SectionId } from '../../types/planner';
import { SECTION_ICON_MAP, SparkleIcon } from '../icons/GlossyIcons';
import { THEME_OPTIONS } from './Sidebar';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const PRIMARY_MOBILE_ITEMS: Array<{ id: SectionId; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'My Week' },
  { id: 'habits', label: 'Habits' },
  { id: 'goals', label: 'Goals' },
];

const SECONDARY_MOBILE_ITEMS: Array<{ id: SectionId; label: string }> = [
  { id: 'sleep', label: 'Sleep' },
  { id: 'study', label: 'Study' },
  { id: 'notes', label: 'Notes' },
  { id: 'coaches', label: 'Coaches' },
  { id: 'me', label: 'Me' },
];

export const MobileNav: React.FC = () => {
  const { state, activeSection, setActiveSection, actions } = usePlanner();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const goalsProgress = get2027GoalsProgress(state);

  const isSecondaryActive = SECONDARY_MOBILE_ITEMS.some(
    (item) => item.id === activeSection
  );

  useEffect(() => {
    if (!moreOpen) return;

    const focusTimer = window.setTimeout(() => {
      const container = sheetRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMoreOpen(false);
        return;
      }

      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      moreButtonRef.current?.focus();
    };
  }, [moreOpen]);

  const handleSelectSection = (section: SectionId) => {
    setActiveSection(section);
    setMoreOpen(false);
  };

  return (
    <>
      <nav
        aria-label="Mobile bottom navigation"
        className="flex md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--glass-bg-elevated)] backdrop-blur-2xl border-t border-white/20 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1 w-full max-w-md mx-auto">
          {PRIMARY_MOBILE_ITEMS.map((item) => {
            const Icon = SECTION_ICON_MAP[item.id];
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSection(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[48px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[11px] transition cursor-pointer ${
                  isActive
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)] font-bold'
                    : 'text-[var(--text-secondary)] hover:bg-white/10 font-semibold'
                }`}
              >
                <Icon size={20} />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}

          <button
            ref={moreButtonRef}
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((prev) => !prev)}
            className={`min-h-[48px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[11px] transition cursor-pointer ${
              moreOpen || isSecondaryActive
                ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)] font-bold'
                : 'text-[var(--text-secondary)] hover:bg-white/10 font-semibold'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/55 backdrop-blur-sm flex items-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMoreOpen(false);
            }
          }}
        >
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="More sections"
            tabIndex={-1}
            className="w-full bloom-glass-elevated rounded-b-none rounded-t-[28px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-[var(--font-display)] text-lg font-bold text-white">
                More Trackers
              </h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close more sections"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full bg-white/12 border border-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSelectSection('goals')}
              className="w-full min-h-[48px] flex items-center justify-between rounded-2xl bg-white/12 border border-white/25 px-4 py-3 text-left cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-sm font-bold text-white">
                <SparkleIcon size={18} />
                2027 Dream Progress
              </span>
              <span className="text-sm font-extrabold text-[#FCE7F3]">
                {goalsProgress.percent}%
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              {SECONDARY_MOBILE_ITEMS.map((item) => {
                const Icon = SECTION_ICON_MAP[item.id];
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSection(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-h-[48px] flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm transition cursor-pointer ${
                      isActive
                        ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)] font-bold'
                        : 'bg-white/10 text-white border border-white/15 font-semibold'
                    }`}
                  >
                    <Icon size={22} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/15">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                Theme
              </p>
              <div className="grid grid-cols-3 gap-2">
                {THEME_OPTIONS.map((t) => {
                  const active = state.profile.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => actions.setTheme(t.id)}
                      className={`min-h-[44px] rounded-full text-xs font-bold cursor-pointer ${
                        active
                          ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]'
                          : 'bg-white/10 text-white border border-white/20'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
