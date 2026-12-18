import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { PlannerProvider, usePlanner } from '../PlannerContext';
import { HabitsView } from '../../views/HabitsView';
import { StudyView } from '../../views/StudyView';
import { GoalsView } from '../../views/GoalsView';
import { addDaysKey, toLocalDateKey } from '../../utils/date';
import { LIFE_AREA_ORDER } from '../selectors';

function setReducedMotionMock(enabled: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: enabled && query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

function renderWithPlanner(ui: React.ReactElement) {
  let latest: ReturnType<typeof usePlanner> | null = null;
  const Probe: React.FC = () => {
    latest = usePlanner();
    return null;
  };
  const utils = render(
    <PlannerProvider>
      <Probe />
      {ui}
    </PlannerProvider>
  );
  return {
    ...utils,
    getPlanner: () => latest!,
  };
}

describe('Milestone 3A: HabitsView, StudyView, and GoalsView', () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
    window.location.hash = '';
    setReducedMotionMock(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('HabitsView', () => {
    it('renders seeded habits, Habit of the week, monthly heatmap, collectible medals, and Just Dish branding', () => {
      renderWithPlanner(<HabitsView />);

      expect(screen.getByRole('heading', { name: /^Habits$/i })).toBeInTheDocument();
      expect(screen.getByText(/Just Dish's Things/i)).toBeInTheDocument();
      expect(screen.queryByText(/Bloom Planner/i)).toBeNull();

      expect(screen.getByText(/Habit of the week/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Morning Hydration/i).length).toBeGreaterThan(0);
      expect(screen.getByRole('grid', { name: /Monthly habit heatmap/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Collectible Medals/i })).toBeInTheDocument();
    });

    it('supports ADD/EDIT/DELETE down to 0 empty state, blank validation, and 1..7 target clamping', () => {
      const { getPlanner } = renderWithPlanner(<HabitsView />);

      // Reject blank habit name
      fireEvent.click(screen.getByRole('button', { name: /Add Habit/i }));
      const dialog = screen.getByRole('dialog', { name: /Add Habit/i });
      const nameInput = within(dialog).getByLabelText(/Habit name/i);
      fireEvent.change(nameInput, { target: { value: '   ' } });
      fireEvent.click(within(dialog).getByRole('button', { name: /Save Habit/i }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/enter a habit name/i);
      expect(getPlanner().state.habits).toHaveLength(5);

      // Clamp target 0 -> 1
      fireEvent.change(nameInput, { target: { value: 'Low Bound Habit' } });
      const targetInput = within(dialog).getByLabelText(/Target days per week/i);
      fireEvent.change(targetInput, { target: { value: '0' } });
      fireEvent.click(within(dialog).getByRole('button', { name: /Save Habit/i }));
      expect(
        getPlanner().state.habits.find((h) => h.title === 'Low Bound Habit')
          ?.targetDaysPerWeek
      ).toBe(1);

      // Clamp target 10 -> 7 and select custom icon/color
      fireEvent.click(screen.getByRole('button', { name: /Add Habit/i }));
      const dialog2 = screen.getByRole('dialog', { name: /Add Habit/i });
      fireEvent.change(within(dialog2).getByLabelText(/Habit name/i), {
        target: { value: 'High Bound Habit' },
      });
      const iconRadios = within(
        within(dialog2).getByRole('radiogroup', { name: /Habit icon/i })
      ).getAllByRole('radio');
      fireEvent.click(iconRadios[2]);
      const colorRadios = within(
        within(dialog2).getByRole('radiogroup', { name: /Habit color/i })
      ).getAllByRole('radio');
      fireEvent.click(colorRadios[1]);
      fireEvent.change(within(dialog2).getByLabelText(/Target days per week/i), {
        target: { value: '10' },
      });
      fireEvent.click(within(dialog2).getByRole('button', { name: /Save Habit/i }));
      expect(
        getPlanner().state.habits.find((h) => h.title === 'High Bound Habit')
          ?.targetDaysPerWeek
      ).toBe(7);

      // Edit a habit
      fireEvent.click(
        screen.getByRole('button', { name: /^Edit Low Bound Habit$/i })
      );
      const editDialog = screen.getByRole('dialog', { name: /Edit Habit/i });
      fireEvent.change(within(editDialog).getByLabelText(/Habit name/i), {
        target: { value: 'Renamed Habit' },
      });
      fireEvent.click(within(editDialog).getByRole('button', { name: /Save Habit/i }));
      expect(screen.getAllByText('Renamed Habit').length).toBeGreaterThan(0);

      // Delete all habits down to 0
      while (getPlanner().state.habits.length > 0) {
        const firstHabit = getPlanner().state.habits[0];
        fireEvent.click(
          screen.getByRole('button', { name: `Delete ${firstHabit.title}` })
        );
      }

      expect(getPlanner().state.habits).toHaveLength(0);
      expect(screen.getByText(/Your habit deck is empty/i)).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/\b(NaN|undefined)\b/);
      expect(screen.getAllByRole('button', { name: /Add Habit/i }).length).toBeGreaterThan(0);
    });

    it('toggles today check-off updating streak and monthly heatmap immediately, and double-toggle reverts cleanly', () => {
      const todayKey = toLocalDateKey(new Date());
      renderWithPlanner(<HabitsView />);

      // Morning Hydration is pre-selected in heatmap and initially completed today
      const checkBtn = screen.getByRole('button', {
        name: /^Mark Morning Hydration complete$/i,
      });
      const heatmapGrid = screen.getByRole('grid', {
        name: /Monthly habit heatmap/i,
      });
      const todayCell = within(heatmapGrid).getByRole('gridcell', {
        name: new RegExp(`^${todayKey}`),
      });

      expect(checkBtn).toHaveAttribute('aria-pressed', 'true');
      expect(todayCell).toHaveAttribute('aria-pressed', 'true');
      expect(todayCell).toHaveAttribute('data-completed', 'true');
      expect(screen.getByText('10d streak')).toBeInTheDocument();

      // Toggle off
      fireEvent.click(checkBtn);
      expect(checkBtn).toHaveAttribute('aria-pressed', 'false');
      expect(todayCell).toHaveAttribute('aria-pressed', 'false');
      expect(todayCell).toHaveAttribute('data-completed', 'false');
      expect(screen.getByText('9d streak')).toBeInTheDocument();

      // Double-toggle back on
      fireEvent.click(checkBtn);
      expect(checkBtn).toHaveAttribute('aria-pressed', 'true');
      expect(todayCell).toHaveAttribute('aria-pressed', 'true');
      expect(todayCell).toHaveAttribute('data-completed', 'true');
      expect(screen.getByText('10d streak')).toBeInTheDocument();

      // Clicking heatmap cell directly also toggles
      fireEvent.click(todayCell);
      expect(checkBtn).toHaveAttribute('aria-pressed', 'false');
    });

    it('renders Collectible Medals carousel with navigation controls and keyboard support', () => {
      renderWithPlanner(<HabitsView />);

      const medalsCarousel = screen
        .getAllByRole('region', {
          name: /Collectible medals/i,
        })
        .find((el) => el.getAttribute('aria-roledescription') === 'carousel')!;
      expect(medalsCarousel).toBeInTheDocument();
      expect(
        within(medalsCarousel).getByRole('button', {
          name: /Previous Collectible medals slide/i,
        })
      ).toBeInTheDocument();
      expect(
        within(medalsCarousel).getByRole('button', {
          name: /Next Collectible medals slide/i,
        })
      ).toBeInTheDocument();
      expect(within(medalsCarousel).getAllByRole('article')).toHaveLength(8);

      fireEvent.keyDown(medalsCarousel, { key: 'ArrowRight' });
      fireEvent.keyDown(medalsCarousel, { key: 'ArrowLeft' });
    });
  });

  describe('StudyView', () => {
    it('renders subjects, non-negative exam countdowns (future, today, past), and Time per Subject chart', () => {
      const { getPlanner } = renderWithPlanner(<StudyView />);
      const todayKey = toLocalDateKey(new Date());

      expect(screen.getByRole('heading', { name: /Study Tracker/i })).toBeInTheDocument();
      expect(screen.getByText(/Just Dish's Things/i)).toBeInTheDocument();
      expect(screen.queryByText(/Bloom Planner/i)).toBeNull();
      expect(screen.getByRole('img', { name: /Time per subject chart/i })).toBeInTheDocument();

      // Add a Today exam subject and a Past exam subject
      act(() => {
        getPlanner().actions.addStudySubject({
          name: 'Today Exam Subject',
          color: '#FF7AB8',
          weeklyGoalHours: 4,
          examDate: todayKey,
          notes: '',
          flashcards: [],
        });
        getPlanner().actions.addStudySubject({
          name: 'Past Exam Subject',
          color: '#C4B5FD',
          weeklyGoalHours: 4,
          examDate: addDaysKey(todayKey, -10),
          notes: '',
          flashcards: [],
        });
      });

      expect(screen.getAllByText('Today Exam Subject').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Past Exam Subject').length).toBeGreaterThan(0);
      expect(screen.getByText(/^Today$/i)).toBeInTheDocument();
      expect(screen.getByText(/^Passed$/i)).toBeInTheDocument();
      expect(screen.getByText(/^9d$/i)).toBeInTheDocument();
      expect(document.body.textContent).not.toMatch(/-\d+\s*d\b/i);
      expect(document.body.textContent).not.toMatch(/\b(NaN|undefined)\b/);
    });

    it('supports ADD/EDIT/DELETE subject with blank and <=0 weekly goal validation', () => {
      const { getPlanner } = renderWithPlanner(<StudyView />);
      const initialCount = getPlanner().state.studySubjects.length;

      fireEvent.click(screen.getByRole('button', { name: /Add Subject/i }));
      const dialog = screen.getByRole('dialog', { name: /Add Subject/i });

      // Blank title rejected
      fireEvent.change(within(dialog).getByLabelText(/Subject name/i), {
        target: { value: '   ' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: /Save Subject/i }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/enter a subject name/i);
      expect(getPlanner().state.studySubjects).toHaveLength(initialCount);

      // <=0 weekly goal rejected
      fireEvent.change(within(dialog).getByLabelText(/Subject name/i), {
        target: { value: 'Quantum Systems' },
      });
      fireEvent.change(within(dialog).getByLabelText(/Weekly goal/i), {
        target: { value: '0' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: /Save Subject/i }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/greater than 0/i);
      expect(getPlanner().state.studySubjects).toHaveLength(initialCount);

      // Valid submit
      fireEvent.change(within(dialog).getByLabelText(/Weekly goal/i), {
        target: { value: '6' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: /Save Subject/i }));
      expect(screen.getAllByText('Quantum Systems').length).toBeGreaterThan(0);

      // Edit subject
      fireEvent.click(screen.getByRole('button', { name: /^Edit Quantum Systems$/i }));
      const editDialog = screen.getByRole('dialog', { name: /Edit Subject/i });
      fireEvent.change(within(editDialog).getByLabelText(/Subject name/i), {
        target: { value: 'Quantum Computing' },
      });
      fireEvent.click(within(editDialog).getByRole('button', { name: /Save Subject/i }));
      expect(screen.getAllByText('Quantum Computing').length).toBeGreaterThan(0);

      // Delete subject
      fireEvent.click(screen.getByRole('button', { name: /^Delete Quantum Computing$/i }));
      expect(screen.queryByText('Quantum Computing')).toBeNull();
    });

    it('flips subject card and supports notes editing and ADD/DELETE flashcards', () => {
      const { getPlanner } = renderWithPlanner(<StudyView />);

      const flipBtn = screen.getByRole('button', {
        name: /Flip Product & UX Systems card for details/i,
      });
      expect(flipBtn).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(flipBtn);
      expect(flipBtn).toHaveAttribute('aria-pressed', 'true');

      // Update notes
      const notesArea = screen.getByLabelText(
        /Study notes for Product & UX Systems/i
      );
      fireEvent.change(notesArea, {
        target: { value: 'Updated accessibility checklist' },
      });
      expect(getPlanner().state.studySubjects[0].notes).toBe(
        'Updated accessibility checklist'
      );

      // Blank flashcard rejected
      fireEvent.click(
        screen.getByRole('button', {
          name: /Add flashcard to Product & UX Systems/i,
        })
      );
      expect(screen.getByRole('alert')).toHaveTextContent(/required/i);

      // Add flashcard
      fireEvent.change(
        screen.getByLabelText(/Flashcard front for Product & UX Systems/i),
        { target: { value: 'What is aria-pressed?' } }
      );
      fireEvent.change(
        screen.getByLabelText(/Flashcard back for Product & UX Systems/i),
        { target: { value: 'Indicates toggle button state.' } }
      );
      fireEvent.click(
        screen.getByRole('button', {
          name: /Add flashcard to Product & UX Systems/i,
        })
      );
      expect(screen.getByText(/What is aria-pressed\?/i)).toBeInTheDocument();

      // Delete flashcard
      fireEvent.click(
        screen.getByRole('button', {
          name: /Delete flashcard What is aria-pressed\?/i,
        })
      );
      expect(screen.queryByText(/What is aria-pressed\?/i)).toBeNull();
    });

    it('runs Pomodoro and Stopwatch timers, resets safely on mode switch without logging, clamps >= 1 min, and supports manual ADD/DELETE sessions', () => {
      vi.useFakeTimers();
      const { getPlanner } = renderWithPlanner(<StudyView />);

      const initialSessionCount = getPlanner().state.studySessions.length;
      const timer = screen.getByRole('timer');
      expect(timer).toHaveTextContent('25:00');

      // Start Pomodoro and advance 3 seconds
      fireEvent.click(screen.getByRole('button', { name: /^Start$/i }));
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(timer).toHaveTextContent('24:57');

      // Pause & verify frozen
      fireEvent.click(screen.getByRole('button', { name: /^Pause$/i }));
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(timer).toHaveTextContent('24:57');

      // Resume & switch to Stopwatch while running -> must NOT log session
      fireEvent.click(screen.getByRole('button', { name: /^Resume$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Stopwatch$/i }));
      expect(timer).toHaveTextContent('00:00');
      expect(getPlanner().state.studySessions).toHaveLength(initialSessionCount);

      // Run Stopwatch for 2 seconds and log -> clamped to >= 1 min
      fireEvent.click(screen.getByRole('button', { name: /^Start$/i }));
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(timer).toHaveTextContent('00:02');
      fireEvent.click(screen.getByRole('button', { name: /^Log Session$/i }));
      expect(getPlanner().state.studySessions).toHaveLength(
        initialSessionCount + 1
      );
      const logged =
        getPlanner().state.studySessions[
          getPlanner().state.studySessions.length - 1
        ];
      expect(logged.durationMin).toBeGreaterThanOrEqual(1);
      expect(logged.mode).toBe('stopwatch');

      // Pomodoro auto-logs 25m when countdown reaches 00:00
      fireEvent.click(screen.getByRole('button', { name: /^Pomodoro$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Start$/i }));
      act(() => {
        vi.advanceTimersByTime(25 * 60 * 1000);
      });
      expect(getPlanner().state.studySessions).toHaveLength(
        initialSessionCount + 2
      );
      const autoLogged =
        getPlanner().state.studySessions[
          getPlanner().state.studySessions.length - 1
        ];
      expect(autoLogged.durationMin).toBe(25);
      expect(autoLogged.mode).toBe('pomodoro');

      // Manual ADD session & DELETE session
      fireEvent.click(screen.getByRole('button', { name: /Add Session/i }));
      const manualDialog = screen.getByRole('dialog', {
        name: /Add Study Session/i,
      });
      fireEvent.change(within(manualDialog).getByLabelText(/Duration/i), {
        target: { value: '0' },
      });
      fireEvent.click(
        within(manualDialog).getByRole('button', { name: /Save Session/i })
      );
      expect(getPlanner().state.studySessions).toHaveLength(
        initialSessionCount + 3
      );
      const manualSession =
        getPlanner().state.studySessions[
          getPlanner().state.studySessions.length - 1
        ];
      expect(manualSession.durationMin).toBe(1);
      expect(manualSession.mode).toBe('manual');

      const deleteButtons = screen.getAllByRole('button', {
        name: /Delete .* session on/i,
      });
      fireEvent.click(deleteButtons[0]);
      expect(getPlanner().state.studySessions).toHaveLength(
        initialSessionCount + 2
      );
    });
  });

  describe('GoalsView', () => {
    it('renders 2027 progress, 7-slice Life Wheel, Top 10, planning shortcuts, and handles slice selection + linked habit check-off', () => {
      const { getPlanner } = renderWithPlanner(<GoalsView />);

      expect(screen.getByRole('heading', { name: /2027 Dream Goals/i })).toBeInTheDocument();
      expect(screen.getByText(/Just Dish's Things/i)).toBeInTheDocument();
      expect(screen.queryByText(/Bloom Planner/i)).toBeNull();
      expect(
        screen.getByRole('progressbar', { name: /2027 goals progress/i })
      ).toBeInTheDocument();

      // Verify all 7 Life Wheel slice buttons exist with exact labels
      for (const area of LIFE_AREA_ORDER) {
        const label = area.charAt(0).toUpperCase() + area.slice(1);
        expect(
          screen.getByRole('button', { name: new RegExp(`^${label}$`, 'i') })
        ).toBeInTheDocument();
      }

      // Click Work slice -> updates aria-pressed and detail panel heading
      const workBtn = screen.getByRole('button', { name: /^Work$/i });
      fireEvent.click(workBtn);
      expect(workBtn).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('heading', { name: /^Work$/i })).toBeInTheDocument();

      // Toggle a linked habit from the Work Life Area detail panel
      const todayKey = toLocalDateKey(new Date());
      const wheelSection = screen.getByRole('region', {
        name: /2027 Life Wheel/i,
      });
      const readingHabitBtn = within(wheelSection).getByRole('button', {
        name: /Read 15 Pages/i,
      });
      const wasDone = getPlanner()
        .state.habits.find((h) => h.id === 'hab-reading')!
        .completedDates.includes(todayKey);
      fireEvent.click(readingHabitBtn);
      expect(
        getPlanner()
          .state.habits.find((h) => h.id === 'hab-reading')!
          .completedDates.includes(todayKey)
      ).toBe(!wasDone);

      // Planning shortcuts update activeSection / hash
      fireEvent.click(screen.getByRole('button', { name: /Open Habits/i }));
      expect(window.location.hash).toBe('#habits');
      fireEvent.click(screen.getByRole('button', { name: /Plan in My Week/i }));
      expect(window.location.hash).toBe('#week');
      fireEvent.click(screen.getByRole('button', { name: /Go to Today/i }));
      expect(window.location.hash).toBe('#today');
    });

    it('supports goal ADD/EDIT/TOGGLE/DELETE, blank validation, Top 10 remove/promote, and deleted-habit resilience', () => {
      const { getPlanner } = renderWithPlanner(<GoalsView />);
      const initialCount = getPlanner().state.goals2027.length;

      // Blank goal validation
      fireEvent.click(screen.getByRole('button', { name: /^Add Goal$/i }));
      const dialog = screen.getByRole('dialog', { name: /Add 2027 Goal/i });
      fireEvent.change(within(dialog).getByLabelText(/Goal title/i), {
        target: { value: '   ' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: /^Save$/i }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent(/enter a goal title/i);
      expect(getPlanner().state.goals2027).toHaveLength(initialCount);

      // Valid goal creation linked to Morning Hydration
      fireEvent.change(within(dialog).getByLabelText(/Goal title/i), {
        target: { value: 'Launch 2027 Creative Studio' },
      });
      fireEvent.change(within(dialog).getByLabelText(/Link habit/i), {
        target: { value: 'hab-hydration' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: /^Save$/i }));
      expect(
        screen.getAllByText('Launch 2027 Creative Studio').length
      ).toBeGreaterThan(0);

      // Toggle goal completion
      const goalCheckbox = screen.getByRole('checkbox', {
        name: /Mark Launch 2027 Creative Studio complete/i,
      });
      expect(goalCheckbox).not.toBeChecked();
      fireEvent.click(goalCheckbox);
      expect(goalCheckbox).toBeChecked();

      // Edit goal
      fireEvent.click(
        screen.getByRole('button', { name: /^Edit Launch 2027 Creative Studio$/i })
      );
      const editDialog = screen.getByRole('dialog', { name: /Edit 2027 Goal/i });
      fireEvent.change(within(editDialog).getByLabelText(/Goal title/i), {
        target: { value: 'Launch 2027 Studio Pro' },
      });
      fireEvent.click(within(editDialog).getByRole('button', { name: /^Save$/i }));
      expect(
        screen.getAllByText('Launch 2027 Studio Pro').length
      ).toBeGreaterThan(0);

      // Remove a Top 10 goal from Top 10 and promote another
      const firstTop10 = getPlanner().state.goals2027.find((g) => g.isTop10)!;
      fireEvent.click(
        screen.getByRole('button', {
          name: `Remove ${firstTop10.title} from Top 10`,
        })
      );
      expect(
        getPlanner().state.goals2027.find((g) => g.id === firstTop10.id)?.isTop10
      ).toBe(false);

      fireEvent.click(screen.getByRole('button', { name: /^Promote$/i }));
      expect(
        getPlanner().state.goals2027.filter((g) => g.isTop10).length
      ).toBe(10);

      // Delete habit that was linked to goals -> zero NaN/undefined
      act(() => {
        getPlanner().actions.deleteHabit('hab-hydration');
      });
      expect(document.body.textContent).not.toMatch(/\b(NaN|undefined)\b/);
      expect(screen.queryByText(/Morning Hydration/i)).toBeNull();

      // Delete goal
      fireEvent.click(
        screen.getByRole('button', { name: /^Delete Launch 2027 Studio Pro$/i })
      );
      expect(screen.queryByText('Launch 2027 Studio Pro')).toBeNull();
    });

    it('respects prefers-reduced-motion: reduce on Study flip cards and Goals Life Wheel & completion', () => {
      setReducedMotionMock(true);

      const { unmount } = renderWithPlanner(<StudyView />);
      const flipBtn = screen.getByRole('button', {
        name: /Flip Product & UX Systems card for details/i,
      });
      const cardWrapper = flipBtn.parentElement?.parentElement as HTMLElement;
      expect(cardWrapper.style.transition).toBe('none');
      fireEvent.click(flipBtn);
      expect(flipBtn).toHaveAttribute('aria-pressed', 'true');
      expect(cardWrapper.style.transform).toBe('none');
      unmount();

      renderWithPlanner(<GoalsView />);
      const wheelSvg = screen.getByLabelText(
        /Interactive 7-slice 2027 Life Wheel/i
      );
      const wheelGroup = wheelSvg.querySelector('g') as SVGGElement;
      expect(wheelGroup.style.transition).toBe('none');

      fireEvent.click(screen.getByRole('button', { name: /^Growth$/i }));
      expect(screen.getByRole('button', { name: /^Growth$/i })).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      const firstCheckbox = screen.getAllByRole('checkbox')[0];
      const before = (firstCheckbox as HTMLInputElement).checked;
      fireEvent.click(firstCheckbox);
      expect((firstCheckbox as HTMLInputElement).checked).toBe(!before);
    });
  });
});
