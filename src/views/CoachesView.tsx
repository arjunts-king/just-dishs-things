import React, { useId, useMemo, useState } from 'react';
import {
  AlertCircle,
  Droplets,
  Moon,
  Sparkles,
  Sun,
  Utensils,
} from 'lucide-react';
import { usePlanner } from '../store/PlannerContext';
import {
  getDailyLog,
  getHydrationPercent,
  getSleepConsistencyScore,
  getSugarFreeStreak,
} from '../store/selectors';
import { toLocalDateKey } from '../utils/date';
import { GlassCard } from '../components/ui/GlassCard';
import { PillButton } from '../components/ui/PillButton';
import { DotMatrixNumber } from '../components/ui/DotMatrixNumber';
import { SleepIcon, WaterDropIcon } from '../components/icons/GlossyIcons';

interface CoachTip {
  id: string;
  title: string;
  detail: string;
  actionLabel: string;
  onAction: () => void;
}

export const CoachesView: React.FC = () => {
  const { state, setActiveSection, actions } = usePlanner();
  const headingId = useId();
  const sleepCoachHeadingId = useId();
  const foodCoachHeadingId = useId();

  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const todayKey = toLocalDateKey(new Date());
  const log = getDailyLog(state, todayKey);
  const sleepConsistency = getSleepConsistencyScore(state, todayKey);
  const hydrationPercent = getHydrationPercent(state, todayKey);
  const sugarStreak = getSugarFreeStreak(state, todayKey);

  const sleepHours = log.sleep?.hours ?? state.profile.sleepGoalHours;
  const bedtime = log.sleep?.bedtime ?? state.profile.targetBedtime;
  const wakeTime = log.sleep?.wakeTime ?? state.profile.targetWakeTime;

  const sleepTips = useMemo<CoachTip[]>(() => {
    const tips: CoachTip[] = [];
    if (sleepHours < 7) {
      tips.push({
        id: 'sleep-duration-low',
        title: `Boost sleep from ${sleepHours}h toward 7–9h`,
        detail:
          'You logged under 7 hours. Shifting bedtime 30 minutes earlier tonight helps recovery and focus.',
        actionLabel: 'Set 22:30 Bedtime',
        onAction: () => {
          actions.upsertSleepLog(todayKey, {
            hours: sleepHours,
            quality: log.sleep?.quality ?? 'fair',
            bedtime: '22:30',
            wakeTime,
          });
          setStatusMessage('Updated bedtime target to 22:30.');
        },
      });
    } else if (sleepHours > 9) {
      tips.push({
        id: 'sleep-duration-high',
        title: `Long rest logged (${sleepHours}h)`,
        detail:
          'Getting more than 9 hours can leave you groggy. Aim for a steady 7–9 hour window.',
        actionLabel: 'Open Sleep Schedule',
        onAction: () => setActiveSection('sleep'),
      });
    } else {
      tips.push({
        id: 'sleep-duration-great',
        title: `Great sleep window (${sleepHours}h)`,
        detail:
          'You are right inside the 7–9 hour target zone. Keep your wake time steady to lock in the rhythm.',
        actionLabel: 'Open Sleep Schedule',
        onAction: () => setActiveSection('sleep'),
      });
    }

    if (sleepConsistency < 80) {
      tips.push({
        id: 'sleep-consistency',
        title: `Consistency score is ${sleepConsistency}%`,
        detail:
          'A consistent wind-down routine improves sleep regularity across the week.',
        actionLabel: 'Review Wind-Down',
        onAction: () => setActiveSection('sleep'),
      });
    } else {
      tips.push({
        id: 'sleep-consistency-high',
        title: `Strong ${sleepConsistency}% consistency`,
        detail:
          'Your bedtime and wake-time rhythm is steady. Keep your phone away 30 minutes before bed.',
        actionLabel: 'Open Sleep Schedule',
        onAction: () => setActiveSection('sleep'),
      });
    }

    return tips;
  }, [sleepHours, bedtime, wakeTime, log.sleep?.quality, sleepConsistency, todayKey, actions, setActiveSection]);

  const foodTips = useMemo<CoachTip[]>(() => {
    const tips: CoachTip[] = [];
    const remainingMl = Math.max(
      0,
      state.profile.dailyWaterGoalMl - log.waterMl
    );

    if (remainingMl > 0) {
      tips.push({
        id: 'hydration-gap',
        title: `${remainingMl} ml left to hit your ${state.profile.dailyWaterGoalMl} ml goal`,
        detail: `You are at ${log.waterMl} ml (${hydrationPercent}%). A quick glass of water now keeps energy steady.`,
        actionLabel: '+ Glass (250ml)',
        onAction: () => {
          actions.addWater(todayKey, 250);
          setStatusMessage('Logged +250 ml glass of water.');
        },
      });
    } else {
      tips.push({
        id: 'hydration-complete',
        title: `Hydration goal reached (${log.waterMl} ml)`,
        detail:
          'You hit 100% of your daily water goal. Pair hydration with balanced protein and fiber.',
        actionLabel: 'View Today Tracker',
        onAction: () => setActiveSection('today'),
      });
    }

    if (!log.sugarFreeDay) {
      tips.push({
        id: 'sugar-free-check',
        title: `Sugar-free streak: ${sugarStreak} day${sugarStreak === 1 ? '' : 's'}`,
        detail:
          'Ready to log today as sugar-free? Swapping sweet snacks for fruit or herbal tea keeps the streak alive.',
        actionLabel: 'Mark Sugar-Free Today',
        onAction: () => {
          actions.toggleSugarFreeDay(todayKey, true);
          setStatusMessage('Marked today as sugar-free!');
        },
      });
    } else {
      tips.push({
        id: 'sugar-free-active',
        title: `${sugarStreak}-day sugar-free streak active`,
        detail:
          'Great momentum! Keeping added sugar low helps stabilize afternoon focus and sleep quality.',
        actionLabel: 'Open Today Dashboard',
        onAction: () => setActiveSection('today'),
      });
    }

    return tips;
  }, [
    log.waterMl,
    log.sugarFreeDay,
    state.profile.dailyWaterGoalMl,
    hydrationPercent,
    sugarStreak,
    todayKey,
    actions,
    setActiveSection,
  ]);

  return (
    <div className="space-y-5 sm:space-y-6 pb-8">
      <GlassCard
        as="section"
        variant="elevated"
        aria-labelledby={headingId}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#FCE7F3]">
              Just Dish&apos;s Things · Rule-Based Insights
            </p>
            <h1
              id={headingId}
              className="font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-0.5"
            >
              Coaches
            </h1>
          </div>

          <div
            role="note"
            className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/30 px-4 py-2 text-xs font-extrabold text-[#FCE7F3]"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Wellness tips from your logged data — Not medical advice</span>
          </div>
        </div>

        {statusMessage && (
          <p role="status" className="text-xs font-bold text-[#FCE7F3]">
            {statusMessage}
          </p>
        )}
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Sleep Coach */}
        <GlassCard
          as="section"
          aria-labelledby={sleepCoachHeadingId}
          delay={0.05}
          className="space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <SleepIcon size={36} />
              <div>
                <h2
                  id={sleepCoachHeadingId}
                  className="font-[var(--font-display)] text-xl font-extrabold text-white"
                >
                  Sleep Coach
                </h2>
                <p className="text-xs font-semibold text-white/85">
                  Based on {sleepHours}h logged &amp; {sleepConsistency}% consistency
                </p>
              </div>
            </div>
            <DotMatrixNumber value={sleepHours} unit="h" size="sm" ariaLabel="Sleep hours" />
          </div>

          <div className="rounded-2xl bg-white/8 border border-white/15 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-white/90">
            <span className="inline-flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-[#FCE7F3]" aria-hidden="true" />
              Bedtime: {bedtime}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sun className="w-3.5 h-3.5 text-[#FCE7F3]" aria-hidden="true" />
              Wake: {wakeTime}
            </span>
            <span>Consistency: {sleepConsistency}%</span>
          </div>

          <div className="space-y-3">
            {sleepTips.map((tip) => (
              <div
                key={tip.id}
                className="rounded-2xl bg-white/10 border border-white/20 p-4 space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-[#FCE7F3] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-white">
                      {tip.title}
                    </h3>
                    <p className="text-xs font-medium text-white/85 leading-relaxed">
                      {tip.detail}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <PillButton
                    variant="solid-white"
                    size="sm"
                    onClick={tip.onAction}
                  >
                    {tip.actionLabel}
                  </PillButton>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Food & Hydration Coach */}
        <GlassCard
          as="section"
          aria-labelledby={foodCoachHeadingId}
          delay={0.1}
          className="space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <WaterDropIcon size={36} />
              <div>
                <h2
                  id={foodCoachHeadingId}
                  className="font-[var(--font-display)] text-xl font-extrabold text-white"
                >
                  Food Coach
                </h2>
                <p className="text-xs font-semibold text-white/85">
                  Based on {log.waterMl} ml water &amp; {sugarStreak}-day sugar-free streak
                </p>
              </div>
            </div>
            <DotMatrixNumber
              value={hydrationPercent}
              unit="%"
              size="sm"
              ariaLabel="Hydration percent"
            />
          </div>

          <div className="rounded-2xl bg-white/8 border border-white/15 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-white/90">
            <span className="inline-flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-[#FCE7F3]" aria-hidden="true" />
              Water: {log.waterMl} / {state.profile.dailyWaterGoalMl} ml
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-[#FCE7F3]" aria-hidden="true" />
              Sugar-free streak: {sugarStreak}d
            </span>
          </div>

          <div className="space-y-3">
            {foodTips.map((tip) => (
              <div
                key={tip.id}
                className="rounded-2xl bg-white/10 border border-white/20 p-4 space-y-2.5"
              >
                <div className="flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-[#FCE7F3] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-white">
                      {tip.title}
                    </h3>
                    <p className="text-xs font-medium text-white/85 leading-relaxed">
                      {tip.detail}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <PillButton
                    variant="solid-white"
                    size="sm"
                    onClick={tip.onAction}
                  >
                    {tip.actionLabel}
                  </PillButton>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
