import React from 'react';
import { usePlanner } from '../../store/PlannerContext';
import { get2027GoalsProgress } from '../../store/selectors';
import type { SectionId, ThemeId } from '../../types/planner';
import { BloomLogo } from '../icons/BloomLogo';
import { SECTION_ICON_MAP, SparkleIcon } from '../icons/GlossyIcons';

export const NAV_ITEMS: Array<{ id: SectionId; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'My Week' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'habits', label: 'Habits' },
  { id: 'study', label: 'Study' },
  { id: 'notes', label: 'Notes' },
  { id: 'coaches', label: 'Coaches' },
  { id: 'goals', label: 'Goals' },
  { id: 'me', label: 'Me' },
];

export const THEME_OPTIONS: Array<{ id: ThemeId; label: string }> = [
  { id: 'magenta-bloom', label: 'Magenta' },
  { id: 'velvet-plum', label: 'Plum' },
  { id: 'rose-quartz', label: 'Rose' },
];

export const Sidebar: React.FC = () => {
  const { state, activeSection, setActiveSection, actions } = usePlanner();
  const goalsProgress = get2027GoalsProgress(state);

  return (
    <aside
      aria-label="Sidebar navigation"
      className="hidden md:flex md:order-1 md:w-56 lg:w-64 shrink-0 flex-col justify-between bloom-glass-elevated rounded-[28px] p-4 md:sticky md:top-4 md:h-[calc(100dvh-2rem)] overflow-y-auto"
    >
      <div className="space-y-4">
        <div className="px-1 pt-1">
          <BloomLogo size={40} showWordmark showYearBadge />
        </div>

        <button
          type="button"
          onClick={() => setActiveSection('goals')}
          className="w-full text-left rounded-2xl bg-white/10 border border-white/20 px-3.5 py-3 hover:bg-white/15 transition cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
              <SparkleIcon size={16} />
              2027 Dream Progress
            </span>
            <span className="text-xs font-extrabold text-[#FCE7F3]">
              {goalsProgress.percent}%
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--accent-pink)] to-white transition-all duration-300"
              style={{ width: `${goalsProgress.percent}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            {goalsProgress.completed} of {goalsProgress.total} goals complete
          </p>
        </button>

        <nav aria-label="Primary navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = SECTION_ICON_MAP[item.id];
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2 rounded-full text-sm transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)] font-bold'
                    : 'text-[var(--text-secondary)] hover:bg-white/12 hover:text-white font-semibold'
                }`}
              >
                <Icon size={22} className="shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 mt-4 border-t border-white/15">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
          Theme
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {THEME_OPTIONS.map((t) => {
            const active = state.profile.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => actions.setTheme(t.id)}
                className={`min-h-[36px] rounded-full text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)]'
                    : 'bg-white/10 text-white border border-white/15 hover:bg-white/18'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
