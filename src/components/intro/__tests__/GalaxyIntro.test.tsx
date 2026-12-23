import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GalaxyIntro } from '../GalaxyIntro';

describe('GalaxyIntro with Genie Pachuu', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reveals lamp, Genie Pachuu, word-by-word lines, and focused CTA, waiting for user click', () => {
    const onComplete = vi.fn();
    render(<GalaxyIntro onComplete={onComplete} />);

    expect(screen.getByRole('button', { name: /^Skip$/i })).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();

    // Advance past 2.05s, 2.75s, 3.45s, and 4.1s
    act(() => {
      vi.advanceTimersByTime(4200);
    });

    expect(
      screen.getByText(/Heyy/i).closest('p')
    ).toHaveTextContent("Heyy Disshh, it's me, Genie Pachuu.");
    expect(
      screen.getByText(/favourite/i).closest('p')
    ).toHaveTextContent("Of all the stars in this galaxy, you're my favourite one.");
    expect(
      screen.getByText(/to-do/i).closest('p')
    ).toHaveTextContent('Your wish is my to-do list. Shall we?');

    const diveBtn = screen.getByRole('button', { name: /Let's dive in/i });
    expect(diveBtn).toBeInTheDocument();
    expect(diveBtn).toHaveFocus();
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.click(diveBtn);
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('allows immediate exit via Skip link', () => {
    const onComplete = vi.fn();
    render(<GalaxyIntro onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /^Skip$/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('shows still galaxy, Genie Pachuu, lines, and button immediately under reduced motion', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const onComplete = vi.fn();
    render(<GalaxyIntro onComplete={onComplete} />);

    const diveBtn = screen.getByRole('button', { name: /Let's dive in/i });
    expect(diveBtn).toBeInTheDocument();
    fireEvent.click(diveBtn);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
