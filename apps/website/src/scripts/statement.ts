import { clamp } from './util'

/** The statement's words light up one after another once it scrolls into view. Returns a per-frame function. */
export function initStatement(RM: boolean) {
  const stmt = document.getElementById('stmt')
  if (!stmt) return () => {}
  const words = [...stmt.querySelectorAll<HTMLElement>('.w')]
  let t0: number | null = null
  let done = false
  return function frame(now: number) {
    if (done) return
    if (t0 === null) {
      const r = stmt.getBoundingClientRect()
      if (r.top < innerHeight * 0.8 && r.bottom > 0) t0 = now
      else return
    }
    const k = clamp((now - t0) / 2200)
    const n = Math.round(k * words.length)
    words.forEach((w, i) => w.classList.toggle('on', RM || i < n))
    if (k >= 1 || RM) done = true
  }
}
