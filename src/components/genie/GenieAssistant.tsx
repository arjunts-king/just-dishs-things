import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { EyeOff, Send, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { usePlanner } from '../../store/PlannerContext';
import { getTotalStudyHoursThisWeek } from '../../store/selectors';
import { toLocalDateKey } from '../../utils/date';
import { SparklesBurst } from '../ui/SparklesBurst';
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion';
import { GeniePachuu, type GenieMood } from './GeniePachuu';

function getTimeOfDayGreeting(studyHoursThisWeek: number): {
  text: string;
  defaultMood: GenieMood;
} {
  const hour = new Date().getHours();
  if (hour >= 22 || hour < 5) {
    return {
      text: "It's late, my star. The books can wait, rest now.",
      defaultMood: 'sleepy',
    };
  }
  if (hour >= 5 && hour < 12) {
    return {
      text: "Good morning, sunshine. I saved today's best wish for you.",
      defaultMood: 'idle',
    };
  }
  if (studyHoursThisWeek > 0) {
    return {
      text: "You studied so well. I'm proudly glowing.",
      defaultMood: 'cheering',
    };
  }
  return {
    text: 'Your wish is my to-do list. Tap me anytime ✨',
    defaultMood: 'idle',
  };
}

export const GenieAssistant: React.FC = () => {
  const { state, setActiveSection, actions } = usePlanner();
  const reducedMotion = usePrefersReducedMotion();

  const todayKey = toLocalDateKey(new Date());
  const studyHoursThisWeek = getTotalStudyHoursThisWeek(state, todayKey);
  const ambient = useMemo(
    () => getTimeOfDayGreeting(studyHoursThisWeek),
    [studyHoursThisWeek]
  );

  const [hidden, setHidden] = useState(false);
  const [muted, setMuted] = useState(false);
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState<GenieMood>(ambient.defaultMood);
  const [bubbleText, setBubbleText] = useState<string>(ambient.text);
  const [command, setCommand] = useState('');
  const [guideFlight, setGuideFlight] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [unknownFallback, setUnknownFallback] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setMood(ambient.defaultMood);
      setBubbleText(ambient.text);
    }
  }, [ambient.defaultMood, ambient.text, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const triggerGuidedCheer = (reply: string) => {
    setUnknownFallback(false);
    setBubbleText(reply);
    setMood('point');
    setGuideFlight(true);
    window.setTimeout(() => {
      setGuideFlight(false);
      setMood('cheering');
      setBurstKey((k) => k + 1);
    }, 450);
  };

  const runQuickWish = (
    wishId:
      | 'add-task'
      | 'plan-day'
      | 'start-study'
      | 'log-water'
      | 'add-note'
      | 'show-exams'
      | 'track-sleep'
  ) => {
    switch (wishId) {
      case 'add-task': {
        setActiveSection('today');
        setOpen(false);
        triggerGuidedCheer('Pointing to your Daily Planner—add your task!');
        window.setTimeout(() => {
          const el = document.querySelector<HTMLInputElement>(
            'input[placeholder*="to-do" i], input[aria-label*="to-do" i]'
          );
          el?.focus();
        }, 120);
        break;
      }
      case 'plan-day': {
        setActiveSection('today');
        setOpen(false);
        triggerGuidedCheer('Here is Today—set your Top 3 priorities!');
        break;
      }
      case 'start-study': {
        setActiveSection('study');
        setOpen(false);
        triggerGuidedCheer('Focus timer ready! You got this ✨');
        break;
      }
      case 'log-water': {
        actions.addWater(todayKey, 250);
        setActiveSection('today');
        setOpen(false);
        triggerGuidedCheer('Splash! Logged +250 ml of water 💧');
        break;
      }
      case 'add-note': {
        setActiveSection('notes');
        setOpen(false);
        triggerGuidedCheer('Notes opened—jot down your sparkle!');
        break;
      }
      case 'show-exams': {
        setActiveSection('study');
        setOpen(false);
        triggerGuidedCheer('Here are your subjects & exam countdowns!');
        break;
      }
      case 'track-sleep': {
        setActiveSection('sleep');
        setOpen(false);
        triggerGuidedCheer('Sweet dreams—drag the sleep dial to log!');
        break;
      }
    }
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = command.trim();
    if (!raw) return;
    const lower = raw.toLowerCase();

    // "add task <title>" or "task <title>"
    const taskMatch = raw.match(/^(?:add\s+task|task)\s+(.+)$/i);
    if (taskMatch) {
      const title = taskMatch[1].trim();
      actions.addTodo(todayKey, {
        title,
        scheduledHour: null,
        durationMin: 30,
        priority: 'medium',
      });
      setCommand('');
      setActiveSection('today');
      setOpen(false);
      triggerGuidedCheer(`Wish granted! Added "${title}" ✨`);
      return;
    }

    // "add note <title>" or "note <title>"
    const noteMatch = raw.match(/^(?:add\s+note|note)\s+(.+)$/i);
    if (noteMatch) {
      const title = noteMatch[1].trim();
      actions.addNote({
        title,
        body: '',
        tags: ['wish'],
        pinned: false,
      });
      setCommand('');
      setActiveSection('notes');
      setOpen(false);
      triggerGuidedCheer(`Saved note "${title}" ✨`);
      return;
    }

    if (/(?:log|drink|add)\s*water|\bwater\b/.test(lower)) {
      setCommand('');
      runQuickWish('log-water');
      return;
    }
    if (/start\s*focus|study|pomodoro|focus/.test(lower)) {
      setCommand('');
      runQuickWish('start-study');
      return;
    }
    if (/exam|exams|test/.test(lower)) {
      setCommand('');
      runQuickWish('show-exams');
      return;
    }
    if (/sleep|nap|rest/.test(lower)) {
      setCommand('');
      runQuickWish('track-sleep');
      return;
    }
    if (/plan|today/.test(lower)) {
      setCommand('');
      runQuickWish('plan-day');
      return;
    }
    if (/week|calendar/.test(lower)) {
      setCommand('');
      setActiveSection('week');
      setOpen(false);
      triggerGuidedCheer('Opening My Week calendar!');
      return;
    }
    if (/habit/.test(lower)) {
      setCommand('');
      setActiveSection('habits');
      setOpen(false);
      triggerGuidedCheer('Opening your Habits!');
      return;
    }
    if (/goal|2027/.test(lower)) {
      setCommand('');
      setActiveSection('goals');
      setOpen(false);
      triggerGuidedCheer('Opening your 2027 Goals!');
      return;
    }

    // Fallback when command is not understood
    setMood('thinking');
    setUnknownFallback(true);
    setBubbleText(
      "Hmm, my wand didn't catch that spell! Try one of these wishes:"
    );
  };

  if (hidden) {
    return (
      <div className="fixed bottom-24 right-3 md:bottom-5 md:right-5 z-40">
        <button
          type="button"
          onClick={() => setHidden(false)}
          className="min-h-[40px] rounded-full bg-white/90 border border-purple-200 px-3.5 py-1.5 text-xs font-extrabold text-[#2D1635] shadow-md hover:bg-white transition cursor-pointer inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#DB2777]" aria-hidden="true" />
          <span>Summon Pachuu</span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-24 right-3 md:bottom-5 md:right-5 z-40 flex flex-col items-end gap-2 pointer-events-none">
      {/* Wish Box Popover */}
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal="false"
            aria-label="Genie Pachuu Wish Box"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto bloom-glass-elevated !bg-white/96 w-[min(92vw,340px)] p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent-berry)]">
                  Genie Pachuu
                </p>
                <p className="text-xs font-semibold text-[var(--text-primary)] mt-0.5">
                  {bubbleText}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Unmute genie messages' : 'Mute genie messages'}
                  aria-pressed={muted}
                  className="min-w-[34px] min-h-[34px] rounded-full bg-purple-50 border border-purple-200 inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-purple-100 cursor-pointer"
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setHidden(true);
                  }}
                  aria-label="Hide Genie Pachuu"
                  className="min-w-[34px] min-h-[34px] rounded-full bg-purple-50 border border-purple-200 inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-purple-100 cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close wish box"
                  className="min-w-[34px] min-h-[34px] rounded-full bg-purple-50 border border-purple-200 inline-flex items-center justify-center text-[var(--text-primary)] hover:bg-purple-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 7 Quick Wish Buttons */}
            <div
              className={`flex flex-wrap gap-1.5 ${
                unknownFallback ? 'ring-2 ring-pink-300 rounded-2xl p-1.5' : ''
              }`}
            >
              {(
                [
                  { id: 'add-task', label: 'Add a task' },
                  { id: 'plan-day', label: 'Plan my day' },
                  { id: 'start-study', label: 'Start studying' },
                  { id: 'log-water', label: 'Log water' },
                  { id: 'add-note', label: 'Add a note' },
                  { id: 'show-exams', label: 'Show my exams' },
                  { id: 'track-sleep', label: 'Track sleep' },
                ] as const
              ).map((wish) => (
                <button
                  key={wish.id}
                  type="button"
                  onClick={() => runQuickWish(wish.id)}
                  className="min-h-[34px] rounded-full bg-purple-50 border border-purple-200 px-3 py-1 text-xs font-bold text-[var(--text-primary)] hover:bg-purple-100 transition cursor-pointer"
                >
                  {wish.label}
                </button>
              ))}
            </div>

            {/* Short typed command box */}
            <form onSubmit={handleCommandSubmit} className="flex items-center gap-2">
              <label htmlFor="genie-command-input" className="sr-only">
                Type a wish command
              </label>
              <input
                ref={inputRef}
                id="genie-command-input"
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder='e.g. "add task revise unit 2"'
                className="flex-1 min-w-0 min-h-[38px] rounded-full bg-purple-50/70 border border-purple-200 px-3.5 text-xs font-semibold text-[var(--text-primary)]"
              />
              <button
                type="submit"
                aria-label="Grant wish"
                data-keep-white="true"
                className="min-w-[38px] min-h-[38px] rounded-full bg-gradient-to-r from-[#F472B6] to-[#A78BFA] text-white inline-flex items-center justify-center shadow-sm hover:brightness-105 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ambient speech pill when not open & not muted */}
      {!open && !muted && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="pointer-events-auto hidden sm:inline-flex items-center gap-1.5 max-w-[240px] rounded-2xl bg-white/90 border border-purple-200 px-3 py-1.5 text-[11px] font-bold text-[#2D1635] shadow-sm hover:bg-white transition cursor-pointer text-left"
        >
          <span className="line-clamp-2">{bubbleText}</span>
        </button>
      )}

      {/* Genie Pachuu Floating Avatar Button */}
      <motion.div
        animate={
          guideFlight && !reducedMotion
            ? { x: -24, y: -16, scale: 1.08 }
            : { x: 0, y: 0, scale: 1 }
        }
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="pointer-events-auto relative"
      >
        <SparklesBurst triggerKey={burstKey} />
        <button
          type="button"
          onClick={() => {
            setOpen((prev) => {
              const next = !prev;
              if (next) {
                setMood('wave');
                window.setTimeout(() => inputRef.current?.focus(), 80);
              }
              return next;
            });
          }}
          aria-expanded={open}
          aria-label="Open Genie Pachuu Wish Box"
          className="rounded-full p-1 bg-white/75 backdrop-blur-md border border-white shadow-[0_10px_28px_-6px_rgba(168,85,247,0.35)] hover:scale-105 active:scale-95 transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent-berry)] focus-visible:outline-offset-2"
        >
          <GeniePachuu mood={mood} size={58} />
        </button>
      </motion.div>
    </div>
  );
};
