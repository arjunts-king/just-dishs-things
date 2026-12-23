import { beforeEach, describe, expect, it } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import App from '../../App';
import { PlannerProvider, usePlanner } from '../PlannerContext';
import { getTodayCompletionPercent } from '../selectors';
import { toLocalDateKey } from '../../utils/date';

describe('<App /> integration (setup.ts observers, navigation, themes, hydration, modals)', () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
    window.location.hash = '';
    delete document.documentElement.dataset.theme;
  });

  it('navigates all 9 sections via Desktop Sidebar and MobileNav More sheet with focus & Escape handling', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Skip$/i }));

    const desktopSidebar = screen.getByRole('complementary', {
      name: /sidebar navigation/i,
    });
    const desktopNav = within(desktopSidebar).getByRole('navigation', {
      name: /primary navigation/i,
    });

    const sections: Array<[string, string]> = [
      ['My Week', '#week'],
      ['Sleep', '#sleep'],
      ['Habits', '#habits'],
      ['Study', '#study'],
      ['Notes', '#notes'],
      ['Coaches', '#coaches'],
      ['Goals', '#goals'],
      ['Me', '#me'],
      ['Today', '#today'],
    ];

    for (const [label, expectedHash] of sections) {
      const btn = within(desktopNav).getByRole('button', { name: label });
      fireEvent.click(btn);
      expect(btn).toHaveAttribute('aria-current', 'page');
      expect(window.location.hash).toBe(expectedHash);
    }

    // Mobile bottom bar primary sections
    const mobileNav = screen.getByRole('navigation', {
      name: /mobile bottom navigation/i,
    });
    fireEvent.click(within(mobileNav).getByRole('button', { name: 'Habits' }));
    expect(window.location.hash).toBe('#habits');

    // Open More sheet dialog and verify focus moves inside sheet, then Escape restores focus to More button
    const moreBtn = within(mobileNav).getByRole('button', {
      name: /^more$/i,
    });
    fireEvent.click(moreBtn);
    const moreDialog = screen.getByRole('dialog', { name: /more sections/i });
    expect(moreDialog).toHaveAttribute('aria-modal', 'true');

    await waitFor(() => {
      expect(moreDialog.contains(document.activeElement)).toBe(true);
    });

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /more sections/i })).toBeNull();
    expect(document.activeElement).toBe(moreBtn);

    // Select a secondary section from More sheet
    fireEvent.click(moreBtn);
    const reopenedDialog = screen.getByRole('dialog', { name: /more sections/i });
    fireEvent.click(within(reopenedDialog).getByRole('button', { name: 'Coaches' }));
    expect(window.location.hash).toBe('#coaches');
    expect(screen.queryByRole('dialog', { name: /more sections/i })).toBeNull();
  });

  it('switches all 3 themes on document.documentElement.dataset.theme', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Skip$/i }));

    const desktopSidebar = screen.getByRole('complementary', {
      name: /sidebar navigation/i,
    });

    const plumBtn = within(desktopSidebar).getByRole('button', { name: 'Plum' });
    fireEvent.click(plumBtn);
    expect(document.documentElement.dataset.theme).toBe('velvet-plum');
    expect(plumBtn).toHaveAttribute('aria-pressed', 'true');

    const roseBtn = within(desktopSidebar).getByRole('button', { name: 'Rose' });
    fireEvent.click(roseBtn);
    expect(document.documentElement.dataset.theme).toBe('rose-quartz');
    expect(roseBtn).toHaveAttribute('aria-pressed', 'true');

    const magentaBtn = within(desktopSidebar).getByRole('button', {
      name: 'Magenta',
    });
    fireEvent.click(magentaBtn);
    expect(document.documentElement.dataset.theme).toBe('magenta-bloom');
    expect(magentaBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('supports + glass, + bottle, Undo water stack to 0 ml, DotMatrix sr-only label, Coverflow perspective, and Export Modal Escape close', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Skip$/i }));

    // Initial Today hydration seed is 1250 ml of 2000 ml = 63%
    expect(screen.getByText('1250 ml')).toBeInTheDocument();
    const dotMatrix = screen.getByLabelText('63% hydration');
    expect(dotMatrix).toBeInTheDocument();
    expect(within(dotMatrix).getByText('63% hydration')).toHaveClass('sr-only');

    // Coverflow cards include direct perspective(1000px) in transform
    const sleepCard = screen.getByRole('button', { name: /sleep sanctuary —/i });
    expect(sleepCard.style.transform).toContain('perspective(1000px)');

    // + glass (250ml) -> 1500 ml
    fireEvent.click(screen.getByRole('button', { name: /\+ glass \(250ml\)/i }));
    expect(screen.getByText('1500 ml')).toBeInTheDocument();

    // + bottle (500ml) -> 2000 ml
    fireEvent.click(screen.getByRole('button', { name: /\+ bottle \(500ml\)/i }));
    expect(screen.getByText('2000 ml')).toBeInTheDocument();

    // Undo stack all the way to 0 ml
    const undoBtn = screen.getByRole('button', { name: /^Undo$/i });
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(undoBtn);
    }
    expect(screen.getByText('0 ml')).toBeInTheDocument();
    expect(undoBtn).toBeDisabled();

    // Navigate to Me and open Export JSON modal, then close via Escape
    const desktopSidebar = screen.getByRole('complementary', {
      name: /sidebar navigation/i,
    });
    fireEvent.click(within(desktopSidebar).getByRole('button', { name: 'Me' }));

    fireEvent.click(screen.getByRole('button', { name: /preview json/i }));
    const exportDialog = screen.getByRole('dialog', {
      name: /export .* json/i,
    });
    expect(exportDialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('dialog', { name: /export .* json/i })
    ).toBeNull();
  });

  it('preserves Modal input focus across keystrokes, handles literal "[x] " Top 3 priorities & deletion, keeps steps draft while typing, and prunes deleted supplement IDs', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Skip$/i }));

    // Brand is rebranded to Just Dish's Things
    expect(
      screen.getAllByRole('img', { name: "Just Dish's Things" }).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Just Dish's Things").length).toBeGreaterThan(0);

    // Non-toggle solid-white action buttons do not emit aria-pressed
    const addTodoBtn = screen
      .getAllByRole('button', { name: /^Add$/i })[0];
    expect(addTodoBtn).not.toHaveAttribute('aria-pressed');

    // Open Add Supplement modal and type multiple characters without focus hijack
    const suppHeading = screen.getByRole('heading', { name: /supplements/i });
    const suppSection = suppHeading.closest('section')!;
    fireEvent.click(within(suppSection).getByRole('button', { name: /^Add$/i }));

    const dialog = screen.getByRole('dialog', { name: /add supplement/i });
    const nameInput = within(dialog).getByLabelText(/supplement name/i);
    const dosageInput = within(dialog).getByLabelText(/dosage/i);

    dosageInput.focus();
    expect(document.activeElement).toBe(dosageInput);
    fireEvent.change(dosageInput, { target: { value: '500mg' } });
    // Even after parent state re-renders, focus stays on dosageInput
    expect(document.activeElement).toBe(dosageInput);

    fireEvent.change(nameInput, { target: { value: 'Zinc Picolinate' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Save$/i }));
    expect(screen.queryByRole('dialog', { name: /add supplement/i })).toBeNull();
    expect(screen.getByText('Zinc Picolinate')).toBeInTheDocument();

    // Mark Vitamin D3 + K2 taken (already 2 taken -> delete one taken supplement and verify count decrements)
    expect(within(suppSection).getByText(/2 of 5 taken today/i)).toBeInTheDocument();
    fireEvent.click(
      within(suppSection).getByRole('button', { name: /delete vitamin d3 \+ k2/i })
    );
    expect(within(suppSection).getByText(/1 of 4 taken today/i)).toBeInTheDocument();

    // Top 3 Priorities: literal "[x] " prefix remains unchecked until toggled, and Delete priority works
    fireEvent.click(screen.getByRole('button', { name: /edit priority 1/i }));
    const p1Input = screen.getByRole('textbox', { name: /^Priority 1$/i });
    fireEvent.change(p1Input, { target: { value: '[x] Call dentist' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));
    const p1Checkbox = screen.getByRole('checkbox', { name: '[x] Call dentist' });
    expect(p1Checkbox).not.toBeChecked();
    fireEvent.click(p1Checkbox);
    expect(p1Checkbox).toBeChecked();
    fireEvent.click(p1Checkbox);
    expect(p1Checkbox).not.toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /delete priority 1/i }));
    expect(screen.getByText('Set priority 1')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Priority 1' })).toBeDisabled();

    // Steps numeric input retains empty draft mid-typing instead of snapping to "0"
    const stepsInput = screen.getByLabelText(/daily steps count/i) as HTMLInputElement;
    fireEvent.change(stepsInput, { target: { value: '' } });
    expect(stepsInput.value).toBe('');
    fireEvent.change(stepsInput, { target: { value: '2500' } });
    expect(stepsInput.value).toBe('2500');
  });
});

describe('Store completeness (ADD/DELETE pruning, withDailyLog book inheritance, selector intersection)', () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('supports deleteSleepLog, deleteWindDownItem, deleteStudySession, habit/subject pruning, and book inheritance', () => {
    let latest: ReturnType<typeof usePlanner> | null = null;
    const Probe = () => {
      latest = usePlanner();
      return null;
    };

    render(
      <PlannerProvider>
        <Probe />
      </PlannerProvider>
    );

    const todayKey = toLocalDateKey(new Date());
    expect(latest).not.toBeNull();

    // Update today's readingBook and verify another uninitialized date inherits it on write
    const futureKey = '2027-05-01';
    act(() => {
      latest!.actions.setReadingPages(todayKey, 20, 'Deep Work');
    });
    act(() => {
      latest!.actions.addReadingPages(futureKey, 5);
    });
    expect(latest!.state.dailyLogs[futureKey]?.readingBook).toBe('Deep Work');

    // deleteSleepLog clears log.sleep
    expect(latest!.state.dailyLogs[todayKey].sleep).not.toBeNull();
    act(() => {
      latest!.actions.deleteSleepLog(todayKey);
    });
    expect(latest!.state.dailyLogs[todayKey].sleep).toBeNull();

    // deleteWindDownItem removes item and prunes windDownDoneIds
    const initialWdCount = latest!.state.windDownChecklist.length;
    const takenWdId = latest!.state.dailyLogs[todayKey].windDownDoneIds[0];
    act(() => {
      latest!.actions.deleteWindDownItem(takenWdId);
    });
    expect(latest!.state.windDownChecklist).toHaveLength(initialWdCount - 1);
    expect(latest!.state.dailyLogs[todayKey].windDownDoneIds).not.toContain(
      takenWdId
    );

    // deleteStudySession removes session
    const initialSessions = latest!.state.studySessions.length;
    const targetSessionId = latest!.state.studySessions[0].id;
    act(() => {
      latest!.actions.deleteStudySession(targetSessionId);
    });
    expect(
      latest!.state.studySessions.some((s) => s.id === targetSessionId)
    ).toBe(false);
    expect(latest!.state.studySessions.length).toBeLessThan(initialSessions);

    // deleteHabit prunes linkedHabitIds from goals2027
    act(() => {
      latest!.actions.deleteHabit('hab-hydration');
    });
    expect(
      latest!.state.goals2027.some((g) =>
        g.linkedHabitIds.includes('hab-hydration')
      )
    ).toBe(false);

    // deleteStudySubject prunes its studySessions
    act(() => {
      latest!.actions.deleteStudySubject('subj-ux');
    });
    expect(
      latest!.state.studySessions.some((s) => s.subjectId === 'subj-ux')
    ).toBe(false);

    // getTodayCompletionPercent intersects stale IDs safely
    const dirtyState = structuredClone(latest!.state);
    dirtyState.dailyLogs[todayKey].supplementsTakenIds.push('stale-id');
    dirtyState.dailyLogs[todayKey].windDownDoneIds.push('stale-wd');
    expect(getTodayCompletionPercent(dirtyState, todayKey)).toBe(
      getTodayCompletionPercent(latest!.state, todayKey)
    );
  });
});
