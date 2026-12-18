import confetti from 'canvas-confetti';

export function fireGoalConfetti(): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  try {
    void confetti({
      particleCount: 72,
      spread: 70,
      origin: { y: 0.65 },
      colors: ['#FF7AB8', '#FFFFFF', '#C4B5FD', '#F43F8E', '#FDE047'],
    });
  } catch {
    // Ignore in canvas-less headless/unit test environments
  }
}
