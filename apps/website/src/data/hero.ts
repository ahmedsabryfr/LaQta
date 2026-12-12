/**
 * Hero sample: a typical 1× capture and a LaQta capture of the same emulated viewport of the
 * Orbit demo dashboard, in page CSS px (PW × PH).
 * - `full` is the LaQta capture downsampled for the wide view.
 * - `tiles` are page CSS rects where the LaQta capture is shown at its native 7×, one per stop.
 * - `stops` are [x, y, zoom]: the page point to centre on, and how many screen px one page px covers there.
 */
export interface HeroPage {
  label: string
  name: string
  slug: string
  PW: number
  PH: number
  px: string
  tpx: string
  tname: string
  S: string
  tiles: [number, number, number, number][]
  stops: [number, number, number][]
}

const base = { PW: 1920, PH: 1000, px: '13,440', tpx: '1,920', tname: 'Typical extension', S: '7' }

export const HERO_PAGES: HeroPage[] = [
  {
    ...base,
    label: 'Overview',
    slug: 'overview',
    name: 'the Orbit demo dashboard, Overview page',
    tiles: [[72, 0, 640, 360], [480, 260, 640, 360], [1280, 640, 640, 360]],
    stops: [[392, 140, 2.6], [800, 440, 4], [1750, 855, 5]],
  },
]

export const heroImage = (slug: string, part: string) => `/media/hero/${slug}-${part}.webp`
