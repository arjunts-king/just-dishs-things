import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { PlannerProvider, usePlanner } from '../../../store/PlannerContext';
import { toLocalDateKey } from '../../../utils/date';
import { GenieAssistant } from '../GenieAssistant';
import { GeniePachuu, type GenieMood } from '../GeniePachuu';

const Harness: React.FC = () => {
  const { state, activeSection } = usePlanner();
  const todayKey = toLocalDateKey(new Date());
  const log = state.dailyLogs[todayKey];
  return (
    <div>
      <div data-testid="active-section">{activeSection}</div>
      <div data-testid="todo-count">{log?.todos.length ?? 0}</div>
      <div data-testid="first-todo">{log?.todos[0]?.title ?? ''}</div>
      <div data-testid="water-ml">{log?.waterMl ?? 0}</div>
      <GenieAssistant />
    </div>
  );
};

describe('GeniePachuu & GenieAssistant', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders all 6 moods cleanly', () => {
    const moods: GenieMood[] = [
      'idle',
      'wave',
      'point',
      'thinking',
      'cheering',
      'sleepy',
    ];
    for (const mood of moods) {
      const { container, unmount } = render(<GeniePachuu mood={mood} />);
      expect(
        container.querySelector(`[data-genie-mood="${mood}"]`)
      ).not.toBeNull();
      unmount();
    }
  });

  it('opens Wish Box, executes typed command "add task revise unit 2", and handles unknown commands', () => {
    render(
      <PlannerProvider>
        <Harness />
      </PlannerProvider>
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Open Genie Pachuu Wish Box/i })
    );
    expect(
      screen.getByRole('dialog', { name: /Genie Pachuu Wish Box/i })
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/Type a wish command/i);
    fireEvent.change(input, { target: { value: 'add task revise unit 2' } });
    fireEvent.submit(input.closest('form')!);

    expect(screen.getByTestId('todo-count')).toHaveTextContent('1');
    expect(screen.getByTestId('first-todo')).toHaveTextContent('revise unit 2');

    // Re-open and test unknown command fallback
    fireEvent.click(
      screen.getByRole('button', { name: /Open Genie Pachuu Wish Box/i })
    );
    const input2 = screen.getByLabelText(/Type a wish command/i);
    fireEvent.change(input2, { target: { value: 'abracadabra xyz' } });
    fireEvent.submit(input2.closest('form')!);

    expect(
      screen.getByText(/Hmm, my wand didn't catch that spell/i)
    ).toBeInTheDocument();
  });

  it('executes Log water, Start studying, and allows hiding/summoning Genie Pachuu', () => {
    render(
      <PlannerProvider>
        <Harness />
      </PlannerProvider>
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Open Genie Pachuu Wish Box/i })
    );
    fireEvent.click(screen.getByRole('button', { name: /^Log water$/i }));
    expect(screen.getByTestId('water-ml')).toHaveTextContent('250');

    fireEvent.click(
      screen.getByRole('button', { name: /Open Genie Pachuu Wish Box/i })
    );
    fireEvent.click(screen.getByRole('button', { name: /^Start studying$/i }));
    expect(screen.getByTestId('active-section')).toHaveTextContent('study');

    // Hide & re-summon
    fireEvent.click(
      screen.getByRole('button', { name: /Open Genie Pachuu Wish Box/i })
    );
    fireEvent.click(screen.getByRole('button', { name: /Hide Genie Pachuu/i }));
    expect(
      screen.getByRole('button', { name: /Summon Pachuu/i })
    ).toBeInTheDocument();
  });
});
