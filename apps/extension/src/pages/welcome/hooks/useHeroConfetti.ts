import confetti from 'canvas-confetti';
import { useEffect, type RefObject } from 'react';

const BRAND_COLORS = ['#818cf8', '#6366f1', '#4f46e5', '#a5b4fc', '#6ee7b7'];

/**
 * One short confetti burst drawn into the given canvas (the hero), about 1.5 seconds long.
 * Skipped entirely when the user prefers reduced motion.
 */
export function useHeroConfetti(canvasRef: RefObject<HTMLCanvasElement | null>): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const fire = confetti.create(canvas, { resize: true, disableForReducedMotion: true });
    const timer = window.setTimeout(() => {
      void fire({
        particleCount: 60,
        spread: 75,
        startVelocity: 30,
        origin: { x: 0.5, y: 0.2 },
        gravity: 1.15,
        scalar: 0.85,
        ticks: 95,
        colors: BRAND_COLORS,
      });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      fire.reset();
    };
  }, [canvasRef]);
}
