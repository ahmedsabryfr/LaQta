export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
/** ease-in-out cubic */
export const eio = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** getElementById that fails loudly, so a renamed id shows up at once instead of as a silent no-op. */
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) throw new Error(`#${id} is missing`)
  return el as T
}

/** Runs f when the browser is idle (or soon, where requestIdleCallback is missing). */
export const idle = (f: () => void, timeout = 1500) =>
  'requestIdleCallback' in window ? requestIdleCallback(f, { timeout }) : setTimeout(f, 200)
