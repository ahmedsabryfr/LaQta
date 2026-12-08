import confetti from 'canvas-confetti';
import { useEffect } from 'react';

export type ConfettiPreset = 'subtle' | 'celebration';

const COLORS_INDIGO = ['#818cf8', '#6366f1', '#4f46e5', '#a5b4fc'];
const COLORS_CELEBRATION = ['#818cf8', '#6366f1', '#6ee7b7', '#a78bfa', '#f0abfc', '#fbbf24'];

function fireSubtle() {
  confetti({
    particleCount: 30,
    spread: 60,
    origin: { y: 0.3 },
    colors: COLORS_INDIGO,
    gravity: 1.2,
    scalar: 0.8,
    ticks: 150,
    disableForReducedMotion: true,
  });
}

function fireCelebration() {
  const defaults = {
    colors: COLORS_CELEBRATION,
    disableForReducedMotion: true,
    ticks: 200,
  };

  // Left burst
  confetti({
    ...defaults,
    particleCount: 50,
    angle: 60,
    spread: 55,
    origin: { x: 0, y: 0.6 },
  });

  // Right burst
  confetti({
    ...defaults,
    particleCount: 50,
    angle: 120,
    spread: 55,
    origin: { x: 1, y: 0.6 },
  });

  // Delayed center burst
  setTimeout(() => {
    confetti({
      ...defaults,
      particleCount: 40,
      spread: 100,
      origin: { y: 0.35 },
      scalar: 0.9,
    });
  }, 300);
}

export function useConfetti(preset: ConfettiPreset = 'subtle') {
  useEffect(() => {
    // Small delay to let the page render first
    const timer = setTimeout(() => {
      if (preset === 'celebration') {
        fireCelebration();
      } else {
        fireSubtle();
      }
    }, 400);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once on mount; a later preset change must not trigger another burst
  }, []);
}
