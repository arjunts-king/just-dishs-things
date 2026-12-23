import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GalaxyIntro } from '../GalaxyIntro';

describe('GalaxyIntro', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('waits for user click, reveals text and focused CTA on timeline, and triggers onComplete on click', () => {
    const onComplete = vi.fn();
    render(<GalaxyIntro onComplete={onComplete} />);

    // Skip button is immediately visible; intro never auto-enters
    expect(screen.getByRole('button', { name: /^Skip$/i })).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();

    // At 2.4s text appears
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /HEYY DISSHHH,.*LET'S DIVE IN/i
    );
    expect(onComplete).not.toHaveBeenCalled();

    // At 3.4s button appears and receives focus
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    const diveBtn = screen.getByRole('button', { name: /Let's dive in/i });
    expect(diveBtn).toBeInTheDocument();
    expect(diveBtn).toHaveFocus();
    expect(onComplete).not.toHaveBeenCalled();

    // Clicking button triggers ~1.15s warp then calls onComplete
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

  it('shows still galaxy, text, and button immediately under reduced motion', () => {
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

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /HEYY DISSHHH,.*LET'S DIVE IN/i
    );
    const diveBtn = screen.getByRole('button', { name: /Let's dive in/i });
    expect(diveBtn).toBeInTheDocument();
    fireEvent.click(diveBtn);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
