import React, { useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Moon, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SleepIcon } from '../components/icons/GlossyIcons';
import {
  deriveSleepQuality,
  formatHoursDisplay,
  formatSleepQualityLabel,
  SleepDial,
} from '../components/sleep/SleepDial';
import { GlassCard } from '../components/ui/GlassCard';
import { PillButton } from '../components/ui/PillButton';
import { ProgressRing } from '../components/ui/ProgressRing';
import { usePlanner } from '../store/PlannerContext';
import { getDailyLog, getSleepConsistencyScore } from '../store/selectors';
import type { SleepQuality } from '../types/planner';
import { formatDisplayDate, getPastDateKeys } from '../utils/date';

const GOAL_PRESETS = [7, 7.5, 8, 8.5, 9] as const;

function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number.parseInt(hStr ?? '0', 10);
  const m = Number.parseInt(mStr ?? '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function computeDurationHours(bedtime: string, wakeTime: string): number {
  const bedMin = parseTimeToMinutes(bedtime);
  const wakeMin = parseTimeToMinutes(wakeTime);
  let diff = wakeMin - bedMin;
  if (diff <= 0) {
    diff += 1440;
  }
  return Math.round((diff / 60) * 100) / 100;
}

function getStatusBadgeLabel(quality: SleepQuality): string {
  switch (quality) {
    case 'poor':
      return 'Needs rest';
    case 'fair':
      return 'Getting there';
    case 'good':
      return 'On track';
    case 'great':
      return 'Great rest';
  }
}

export const SleepView: React.FC = () => {
  const { state, selectedDate, setActiveSection, actions } = usePlanner();

  const sleepHeadingId = useId();
  const goalHeadingId = useId();
  const windDownHeadingId = useId();
  const chartHeadingId = useId();
  const logHeadingId = useId();
  const bedtimeInputId = useId();
  const wakeInputId = useId();
  const newWindDownId = useId();

  const todayLog = getDailyLog(state, selectedDate);

  const [draftBedtime, setDraftBedtime] = useState<string>(
    () => todayLog.sleep?.bedtime ?? state.profile.targetBedtime ?? '22:45'
  );
  const [draftWakeTime, setDraftWakeTime] = useState<string>(
    () => todayLog.sleep?.wakeTime ?? state.profile.targetWakeTime ?? '06:45'
  );
  const [draftHours, setDraftHours] = useState<number>(
    () =>
      todayLog.sleep?.hours ??
      computeDurationHours(
        todayLog.sleep?.bedtime ?? state.profile.targetBedtime ?? '22:45',
        todayLog.sleep?.wakeTime ?? state.profile.targetWakeTime ?? '06:45'
      )
  );

  const [exactTimesOpen, setExactTimesOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const [newWindDownLabel, setNewWindDownLabel] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const hasLoggedToday = todayLog.sleep !== null;
  const draftQuality = deriveSleepQuality(draftHours);
  const qualityLabel = hasLoggedToday ? formatSleepQualityLabel(draftQuality) : 'Not logged';
  const statusBadge = hasLoggedToday ? getStatusBadgeLabel(draftQuality) : 'No sleep logged yet';

  const handleDialChange = (nextHours: number) => {
    setDraftHours(nextHours);
    const wakeMin = parseTimeToMinutes(draftWakeTime);
    const nextBed = formatMinutesToHHMM(wakeMin - nextHours * 60);
    setDraftBedtime(nextBed);
  };

  const handleExactTimeChange = (nextBed: string, nextWake: string) => {
    setDraftBedtime(nextBed);
    setDraftWakeTime(nextWake);
    if (/^\d{2}:\d{2}$/.test(nextBed) && /^\d{2}:\d{2}$/.test(nextWake)) {
      const nextHours = computeDurationHours(nextBed, nextWake);
      setDraftHours(nextHours);
      actions.updateProfile({
        targetBedtime: nextBed,
        targetWakeTime: nextWake,
      });
      actions.upsertSleepLog(selectedDate, {
        hours: nextHours,
        quality: deriveSleepQuality(nextHours),
        bedtime: nextBed,
        wakeTime: nextWake,
      });
    }
  };

  const handleLogSleep = () => {
    const quality = deriveSleepQuality(draftHours);
    actions.upsertSleepLog(selectedDate, {
      hours: draftHours,
      quality,
      bedtime: draftBedtime,
      wakeTime: draftWakeTime,
    });
    setStatusMessage(
      `Logged ${formatHoursDisplay(draftHours)} h (${formatSleepQualityLabel(quality)}) for ${formatDisplayDate(selectedDate)}.`
    );
  };

  const doneSet = useMemo(
    () => new Set(todayLog.windDownDoneIds),
    [todayLog.windDownDoneIds]
  );

  const todoWindDown = useMemo(
    () => state.windDownChecklist.filter((item) => !doneSet.has(item.id)),
    [state.windDownChecklist, doneSet]
  );

  const doneWindDown = useMemo(
    () => state.windDownChecklist.filter((item) => doneSet.has(item.id)),
    [state.windDownChecklist, doneSet]
  );

  const handleAddWindDown = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newWindDownLabel.trim();
    if (!clean) return;
    actions.addWindDownItem(clean);
    setNewWindDownLabel('');
  };

  const consistencyScore = useMemo(
    () => getSleepConsistencyScore(state, selectedDate, 7),
    [state, selectedDate]
  );

  const weeklyChartData = useMemo(() => {
    const keys = getPastDateKeys(selectedDate, 7);
    return keys.map((key) => {
      const log = state.dailyLogs[key];
      const hours = log?.sleep?.hours ?? 0;
      const dayLabel = formatDisplayDate(key, { weekday: 'short' });
      return {
        dateKey: key,
        day: dayLabel,
        hours,
        metGoal: hours >= state.profile.sleepGoalHours,
      };
    });
  }, [selectedDate, state.dailyLogs, state.profile.sleepGoalHours]);

  const loggedNights = useMemo(() => {
    return Object.values(state.dailyLogs)
      .filter((log) => log.sleep !== null)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.dailyLogs]);

  return (
    <div className="space-y-4 sm:space-y-5 overflow-x-hidden">
      {/* Top Sleep Dial & Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <GlassCard
          variant="elevated"
          as="section"
          aria-labelledby={sleepHeadingId}
          className="lg:col-span-7 flex flex-col justify-between gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <SleepIcon size={36} className="shrink-0" />
              <h1
                id={sleepHeadingId}
                className="font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold tracking-tight text-white"
              >
                Sleep
              </h1>
            </div>

            <PillButton
              variant="glass"
              size="sm"
              onClick={() => setActiveSection('coaches')}
              icon={<Sparkles className="w-4 h-4" aria-hidden="true" />}
            >
              Sleep Coach
            </PillButton>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 border border-purple-200 px-3 py-1 text-xs font-bold text-[var(--text-primary)]">
              <Moon className="w-3.5 h-3.5 text-[#7C3AED]" aria-hidden="true" />
              {statusBadge}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-secondary)]">
              Goal: {state.profile.sleepGoalHours}h (7–9h)
            </span>
          </div>

          {!hasLoggedToday && (
            <p className="text-xs font-semibold text-[var(--text-secondary)] text-center">
              Nothing logged for this date yet — drag the dial or tap <strong>Log Sleep</strong> to save.
            </p>
          )}

          <SleepDial hours={draftHours} onChange={handleDialChange} />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3">
              <p className="text-sm font-semibold text-white/95 tabular-nums">
                {draftBedtime} to {draftWakeTime} ·{' '}
                <span className="font-bold text-[#FCE7F3]">{qualityLabel}</span>
              </p>

              <button
                type="button"
                aria-expanded={exactTimesOpen}
                aria-pressed={exactTimesOpen}
                onClick={() => setExactTimesOpen((v) => !v)}
                className={`min-h-[36px] rounded-full px-3.5 py-1 text-xs font-bold underline-offset-4 transition cursor-pointer ${
                  exactTimesOpen
                    ? 'bg-white text-[#5A0E31]'
                    : 'bg-white/10 text-white border border-white/25 hover:bg-white/20 underline'
                }`}
              >
                Exact times
              </button>
            </div>

            {exactTimesOpen && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-white/10 border border-white/20 p-3.5">
                <div>
                  <label
                    htmlFor={bedtimeInputId}
                    className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-1"
                  >
                    Bedtime
                  </label>
                  <input
                    id={bedtimeInputId}
                    type="time"
                    value={draftBedtime}
                    onChange={(e) =>
                      handleExactTimeChange(e.target.value, draftWakeTime)
                    }
                    className="w-full rounded-xl bg-white/15 border border-white/25 px-3 py-2 text-sm font-bold text-white focus:border-white focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor={wakeInputId}
                    className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-1"
                  >
                    Wake time
                  </label>
                  <input
                    id={wakeInputId}
                    type="time"
                    value={draftWakeTime}
                    onChange={(e) =>
                      handleExactTimeChange(draftBedtime, e.target.value)
                    }
                    className="w-full rounded-xl bg-white/15 border border-white/25 px-3 py-2 text-sm font-bold text-white focus:border-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <PillButton
                variant="solid-white"
                size="md"
                onClick={handleLogSleep}
                className="w-full sm:w-auto"
              >
                Log Sleep
              </PillButton>

              {statusMessage && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs font-semibold text-[#FCE7F3]"
                >
                  {statusMessage}
                </p>
              )}
            </div>
          </div>
        </GlassCard>

        {/* Right Column: Sleep Goal + Wind-Down Checklist */}
        <div className="lg:col-span-5 flex flex-col gap-4 sm:gap-5">
          {/* Sleep Goal Section */}
          <GlassCard as="section" aria-labelledby={goalHeadingId} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                id={goalHeadingId}
                className="font-[var(--font-display)] text-lg font-extrabold text-white"
              >
                Sleep Goal (7–9h)
              </h2>
              <span className="text-xs font-bold text-[#FCE7F3]">
                {state.profile.sleepGoalHours}h target
              </span>
            </div>

            <div
              role="group"
              aria-label="Sleep goal presets"
              className="flex flex-wrap gap-2"
            >
              {GOAL_PRESETS.map((preset) => {
                const active = state.profile.sleepGoalHours === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      actions.updateProfile({ sleepGoalHours: preset })
                    }
                    className={`min-h-[40px] flex-1 min-w-[54px] rounded-full px-3 py-1.5 text-sm font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[var(--pill-active-bg)] text-[var(--pill-active-text)] shadow-[var(--pill-active-shadow)]'
                        : 'bg-white/10 text-white border border-white/20 hover:bg-white/20'
                    }`}
                  >
                    {preset}h
                  </button>
                );
              })}
            </div>
          </GlassCard>

          {/* Wind-Down Checklist Section */}
          <GlassCard
            as="section"
            aria-labelledby={windDownHeadingId}
            className="flex-1 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id={windDownHeadingId}
                className="font-[var(--font-display)] text-lg font-extrabold text-white"
              >
                Wind-Down Checklist
              </h2>
              <span className="text-xs font-bold text-white/80 tabular-nums">
                {doneWindDown.length}/{state.windDownChecklist.length}
              </span>
            </div>

            <form onSubmit={handleAddWindDown} className="flex items-center gap-2">
              <label htmlFor={newWindDownId} className="sr-only">
                Add wind-down item
              </label>
              <input
                id={newWindDownId}
                type="text"
                value={newWindDownLabel}
                onChange={(e) => setNewWindDownLabel(e.target.value)}
                placeholder="Add wind-down ritual..."
                className="flex-1 min-w-0 rounded-full bg-white/10 border border-white/20 px-3.5 py-2 text-sm text-white placeholder:text-white/55 focus:border-white focus:outline-none"
              />
              <PillButton
                type="submit"
                variant="glass"
                size="sm"
                aria-label="Add wind-down item"
                icon={<Plus className="w-4 h-4" aria-hidden="true" />}
              >
                Add
              </PillButton>
            </form>

            <ul className="space-y-2">
              {todoWindDown.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.06] border border-white/15 px-3 py-2"
                >
                  <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={false}
                      onChange={() =>
                        actions.toggleWindDownItem(selectedDate, item.id)
                      }
                      className="w-4 h-4 rounded accent-pink-400 shrink-0 cursor-pointer"
                    />
                    <span className="text-sm font-semibold text-white truncate">
                      {item.label}
                    </span>
                    {item.defaultTime && (
                      <span className="ml-auto text-xs font-semibold text-white/65 tabular-nums shrink-0">
                        {item.defaultTime}
                      </span>
                    )}
                  </label>
                  <button
                    type="button"
                    aria-label={`Delete ${item.label}`}
                    onClick={() => actions.deleteWindDownItem(item.id)}
                    className="min-w-[32px] min-h-[32px] rounded-full text-white/70 hover:bg-white/15 hover:text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
              {todoWindDown.length === 0 && (
                <li className="text-xs font-semibold text-white/70 px-1 py-1">
                  All wind-down rituals complete for tonight.
                </li>
              )}
            </ul>

            <div className="pt-1 border-t border-white/15">
              <button
                type="button"
                aria-expanded={doneOpen}
                onClick={() => setDoneOpen((v) => !v)}
                className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-bold text-white/85 hover:text-white cursor-pointer"
              >
                {doneOpen ? (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Done ({doneWindDown.length})</span>
              </button>

              {doneOpen && doneWindDown.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {doneWindDown.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.04] border border-white/10 px-3 py-1.5 opacity-80"
                    >
                      <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked
                          onChange={() =>
                            actions.toggleWindDownItem(selectedDate, item.id)
                          }
                          className="w-4 h-4 rounded accent-pink-400 shrink-0 cursor-pointer"
                        />
                        <span className="text-sm font-semibold text-white/85 line-through truncate">
                          {item.label}
                        </span>
                      </label>
                      <button
                        type="button"
                        aria-label={`Delete ${item.label}`}
                        onClick={() => actions.deleteWindDownItem(item.id)}
                        className="min-w-[32px] min-h-[32px] rounded-full text-white/70 hover:bg-white/15 hover:text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Bottom Row: Weekly Sleep Trend + Sleep Log History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Weekly Sleep Trend & Consistency */}
        <GlassCard
          as="section"
          aria-labelledby={chartHeadingId}
          className="lg:col-span-7 space-y-4 min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id={chartHeadingId}
                className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
              >
                Weekly Sleep Trend
              </h2>
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Last 7 nights vs. {state.profile.sleepGoalHours}h goal line
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-white/10 border border-white/20 px-3.5 py-2">
              <ProgressRing
                value={consistencyScore}
                size={60}
                strokeWidth={6}
                gradient={['#C4B5FD', '#FF7AB8']}
                ariaLabel={`Sleep consistency ${consistencyScore}%`}
                label={
                  <span className="text-xs font-extrabold text-white tabular-nums">
                    {consistencyScore}%
                  </span>
                }
              />
              <div>
                <p className="text-xs font-bold text-white">Sleep Consistency</p>
                <p className="text-sm font-extrabold text-[#FCE7F3] tabular-nums">
                  {consistencyScore}%
                </p>
              </div>
            </div>
          </div>

          <div
            aria-label="Weekly sleep chart"
            style={{ width: '100%', height: 220 }}
            className="min-w-0"
          >
            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={weeklyChartData}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <XAxis
                  dataKey="day"
                  stroke="rgba(255,255,255,0.7)"
                  tick={{ fill: 'rgba(255,255,255,0.85)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 12]}
                  stroke="rgba(255,255,255,0.6)"
                  tick={{ fill: 'rgba(255,255,255,0.75)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  unit="h"
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 255, 255, 0.08)' }}
                  contentStyle={{
                    backgroundColor: 'rgba(61, 7, 36, 0.92)',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    borderRadius: '14px',
                    color: '#FFFFFF',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => [`${value} h`, 'Sleep']}
                />
                <ReferenceLine
                  y={state.profile.sleepGoalHours}
                  stroke="#FDE047"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
                <Bar dataKey="hours" radius={[10, 10, 4, 4]} maxBarSize={34}>
                  {weeklyChartData.map((entry) => (
                    <Cell
                      key={entry.dateKey}
                      fill={entry.metGoal ? '#FF7AB8' : '#C4B5FD'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* Sleep Log History */}
        <GlassCard
          as="section"
          aria-labelledby={logHeadingId}
          className="lg:col-span-5 space-y-3 min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id={logHeadingId}
              className="font-[var(--font-display)] text-lg sm:text-xl font-extrabold text-white"
            >
              Sleep Log
            </h2>
            <span className="text-xs font-bold text-white/75 tabular-nums">
              {loggedNights.length} nights
            </span>
          </div>

          <ul className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {loggedNights.map((entry) => {
              const sleep = entry.sleep!;
              return (
                <li
                  key={entry.date}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.06] border border-white/15 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-white/85">
                        {formatDisplayDate(entry.date)}
                      </span>
                      <span className="text-sm font-extrabold text-white tabular-nums">
                        {formatHoursDisplay(sleep.hours)} h
                      </span>
                      <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold text-[#FCE7F3]">
                        {formatSleepQualityLabel(sleep.quality)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-white/70 tabular-nums">
                      {sleep.bedtime} → {sleep.wakeTime}
                    </p>
                  </div>

                  <button
                    type="button"
                    aria-label={`Delete sleep log for ${entry.date}`}
                    onClick={() => actions.deleteSleepLog(entry.date)}
                    className="min-w-[36px] min-h-[36px] rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
            {loggedNights.length === 0 && (
              <li className="text-sm text-white/70 py-4 text-center">
                No sleep nights logged yet.
              </li>
            )}
          </ul>
        </GlassCard>
      </div>
    </div>
  );
};
