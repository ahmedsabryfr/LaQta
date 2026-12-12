import { byId, eio } from './util'
import {
  BACKGROUND_PRESET_TOKENS as BG,
  DEFAULT_FRAME_EXPORT_SETTINGS,
  FRAME_BACKGROUND_PRESET_ORDER as ORDER,
  computeFrameRenderLayout,
  frameBackgroundCss,
  renderFrame,
  type FrameExportSettings,
} from '../vendor/laqta-frame'

/** The capture is laid out as a 1280 CSS px wide page, so the frame keeps its real proportions. */
const PAGE_W = 1280
const PAGE_H = (PAGE_W * 1000) / 1920
const META = { pageTitle: 'Orbit · Overview', domain: 'orbit.demo', url: 'https://orbit.demo/overview' }

/**
 * Export studio: the Orbit capture drawn by the extension's own frame renderer, with its
 * background presets, padding and window controls. Plays by itself until touched.
 */
export function initStudio(RM: boolean) {
  const st: FrameExportSettings = { ...DEFAULT_FRAME_EXPORT_SETTINGS, backgroundPreset: 'dawn' }
  const box = byId('canvas')
  const cv = byId<HTMLCanvasElement>('fcv')
  const ctx = cv.getContext('2d')!
  const sw = byId('sw')
  const range = byId<HTMLInputElement>('pad')
  const padv = byId('padv')
  const seg = [...document.querySelectorAll<HTMLButtonElement>('.studio [data-k]')]
  const img = new Image()
  img.decoding = 'async'

  const swatches = ORDER.map((name) => {
    const t = BG[name]
    const e = document.createElement('button')
    e.type = 'button'
    e.style.background = frameBackgroundCss(t)
    e.title = t.label
    e.setAttribute('aria-label', `${t.label} background`)
    e.onclick = () => set({ backgroundPreset: name })
    sw.appendChild(e)
    return e
  })
  range.addEventListener('input', () => set({ padding: +range.value }))
  seg.forEach((b) => (b.onclick = () => set({ [b.dataset.k!]: b.dataset.v } as Partial<FrameExportSettings>)))

  let queued = 0
  function set(p: Partial<FrameExportSettings>) {
    Object.assign(st, p)
    st.paddingEnabled = st.padding > 0
    sync()
    if (!queued) queued = requestAnimationFrame(draw)
  }

  function sync() {
    range.value = String(st.padding)
    padv.textContent = st.padding + ' px'
    swatches.forEach((b, i) => {
      const on = ORDER[i] === st.backgroundPreset
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', String(on))
    })
    seg.forEach((b) => b.setAttribute('aria-pressed', String(st[b.dataset.k as keyof FrameExportSettings] === b.dataset.v)))
  }

  function draw() {
    queued = 0
    if (!img.complete || !img.naturalWidth) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const inset = box.clientWidth < 600 ? 20 : 48
    const W = box.clientWidth - inset
    const H = box.clientHeight - inset
    // size the export at density 1 to find how far it must shrink, then render it at that density
    const unit = computeFrameRenderLayout(PAGE_W, Math.round(PAGE_H), st, { pixelDensity: 1 })
    const d = Math.min(W / unit.canvasWidth, H / unit.canvasHeight) * dpr
    const sw = Math.round(PAGE_W * d)
    const sh = Math.round(PAGE_H * d)
    const sizing = { pixelDensity: d }
    const layout = computeFrameRenderLayout(sw, sh, st, sizing)
    cv.width = layout.canvasWidth
    cv.height = layout.canvasHeight
    cv.style.width = layout.canvasWidth / dpr + 'px'
    cv.style.height = layout.canvasHeight / dpr + 'px'
    ctx.imageSmoothingQuality = 'high'
    renderFrame({ ctx, source: img, sourceWidth: sw, sourceHeight: sh, frameSettings: st, sizingContext: sizing, metadata: META, layout })
  }

  img.onload = () => draw()
  img.src = '/media/orbit/vp.webp'
  addEventListener('resize', () => set({}))
  sync()
  if (RM) return

  // until someone touches it, the studio plays with itself: a new background, then a new padding, with pauses
  const studio = document.querySelector<HTMLElement>('.studio')!
  const PADS = [0, 96, 24, 64, 8, 48]
  let on = false
  let done = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let raf = 0
  let n = 0
  let pi = 0
  function tween(to: number, ms: number) {
    cancelAnimationFrame(raf)
    const from = st.padding
    const t0 = performance.now()
    const f = (t: number) => {
      const k = Math.min(1, (t - t0) / ms)
      set({ padding: Math.round((from + (to - from) * eio(k)) / 4) * 4 })
      if (k < 1) raf = requestAnimationFrame(f)
    }
    f(t0)
  }
  function step() {
    if (!on || done) return
    if (n++ % 2 === 0) {
      const i = ORDER.indexOf(st.backgroundPreset as (typeof ORDER)[number])
      set({ backgroundPreset: ORDER[(i + 1) % ORDER.length] })
      timer = setTimeout(step, 1600)
    } else {
      const to = PADS[pi++ % PADS.length]!
      tween(to, Math.min(1100, 300 + Math.abs(to - st.padding) * 10))
      timer = setTimeout(step, 2200)
    }
  }
  function stop() {
    done = true
    clearTimeout(timer)
    cancelAnimationFrame(raf)
  }
  ;(['pointerdown', 'keydown'] as const).forEach((e) => studio.addEventListener(e, stop))
  new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        on = e.isIntersecting
        clearTimeout(timer)
        if (on && !done) timer = setTimeout(step, 900)
      }),
    { threshold: 0.4 },
  ).observe(studio)
}
