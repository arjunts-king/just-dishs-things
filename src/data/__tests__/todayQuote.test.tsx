import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PlannerProvider } from '../../store/PlannerContext';
import { TodayView } from '../../views/TodayView';
import { getDailyCaption } from '../dailyCaptions';

describe('TodayView daily quote & Past quotes', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows local-date quote, cycles only earlier days via Past quotes, and saves shown quote to Notes', () => {
    // 2026-12-27 local time -> past quotes are 2026-12-26 and 2026-12-25 only
    vi.setSystemTime(new Date(2026, 11, 27, 14, 0, 0));

    const todayCap = getDailyCaption('2026-12-27');
    const dec26Cap = getDailyCaption('2026-12-26');
    const dec25Cap = getDailyCaption('2026-12-25');
    const dec28Cap = getDailyCaption('2026-12-28');

    render(
      <PlannerProvider>
        <TodayView />
      </PlannerProvider>
    );

    expect(screen.getByText(`“${todayCap.quote}”`)).toBeInTheDocument();
    expect(screen.queryByText(`“${dec28Cap.quote}”`)).not.toBeInTheDocument();

    const pastBtn = screen.getByRole('button', { name: /Past quotes/i });
    fireEvent.click(pastBtn);
    expect(screen.getByText(`“${dec26Cap.quote}”`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Past quotes/i }));
    expect(screen.getByText(`“${dec25Cap.quote}”`)).toBeInTheDocument();
    expect(screen.queryByText(`“${dec28Cap.quote}”`)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save to Notes/i }));
    expect(screen.getByText('Saved quote to Notes')).toBeInTheDocument();
  });
});
