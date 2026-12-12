import { byId } from './util'

/** One step per tool: where the cursor starts and where the drag ends (1920 × 1000 space), and how long the mark takes. */
const S: { t: string; on?: string; c?: string | null; a?: [number, number]; b?: [number, number]; ms?: number; cap: string }[] = [
  { t: 'spotlight', on: 'spot', c: '#06b6d4', a: [296, 74], b: [687, 242], ms: 800, cap: 'Spotlight dims everything outside the box you drag.' },
  { t: 'arrow', on: 'arrow', c: '#ef4444', a: [672, 436], b: [748, 436], ms: 900, cap: 'An arrow points straight at the number.' },
  { t: 'text', on: 'text', c: '#ef4444', a: [330, 430], b: [330, 430], ms: 500, cap: 'Text with a shadow, in seven fonts, Arabic ones included.' },
  { t: 'callout', on: 'call', c: '#ef4444', a: [300, 78], b: [1776, 828], ms: 1600, cap: 'Numbered callouts count up by themselves.' },
  { t: 'highlighter', on: 'hl', c: '#facc15', a: [1478, 357], b: [1874, 357], ms: 800, cap: 'Highlight a row like a marker on paper.' },
  { t: 'blur', on: 'blur', c: null, a: [438, 756], b: [702, 996], ms: 800, cap: 'Blur or pixelate names and emails before you share.' },
  { t: 'cover', on: 'cover', c: '#0f172a', a: [12, 930], b: [252, 996], ms: 800, cap: 'Cover hides a block under a solid fill.' },
  { t: 'save', cap: 'Everything above ran in your browser. Nothing was uploaded.' },
]
const COL = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#0f172a', '#ffffff']
const MOVE = 550
const HOLD = 1500

/** The editor replays a session on the Orbit capture while it is on screen. A tool button replays from that tool. */
export function initAnnotate(RM: boolean) {
  const root = byId('a1')
  const img = byId('a1img')
  const cur = byId('a1cur')
  const save = byId('a1save')
  const toast = byId('a1toast')
  const k = byId('a1k')
  const tx = byId('a1t')
  const tools = [...document.querySelectorAll<HTMLButtonElement>('#a1tools button')]
  const props = [...document.querySelectorAll<HTMLElement>('#a1props b')]

  // pixelate the customers column of the capture into the blur layer's tiny canvas
  const src = img.querySelector('img')!
  const canvas = img.querySelector<HTMLCanvasElement>('.px')!
  const pixelate = () => {
    const x = canvas.getContext('2d')
    if (!x) return
    const s = src.naturalWidth / 1920
    x.imageSmoothingEnabled = true
    x.drawImage(src, 438 * s, 756 * s, 264 * s, 244 * s, 0, 0, canvas.width, canvas.height)
  }
  if (src.complete && src.naturalWidth) pixelate()
  else src.addEventListener('load', pixelate, { once: true })

  let i = 0
  let timers: ReturnType<typeof setTimeout>[] = []
  let playing = false
  const later = (f: () => void, ms: number) => timers.push(setTimeout(f, ms))
  const clear = () => {
    timers.forEach(clearTimeout)
    timers = []
  }
  function at(p: [number, number]): [number, number] {
    const r = root.getBoundingClientRect()
    const q = img.getBoundingClientRect()
    return [q.left - r.left + (p[0] / 1920) * q.width, q.top - r.top + (p[1] / 1000) * q.height]
  }
  function moveCur(xy: [number, number], ms: number) {
    cur.style.transition = `opacity .3s,transform ${ms}ms cubic-bezier(.45,0,.2,1)`
    cur.style.transform = `translate(${xy[0] - 4}px,${xy[1] - 3}px)`
  }
  function label(s: (typeof S)[number]) {
    const b = tools.find((x) => x.dataset.t === s.t)
    k.textContent = b ? b.querySelector('kbd')!.textContent : 'Ctrl S'
    tx.textContent = s.cap
    tools.forEach((x) => x.classList.toggle('on', x.dataset.t === s.t))
    if (b) {
      const bar = b.parentElement!
      if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: b.offsetLeft - bar.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' })
    }
    props.forEach((p, j) => p.classList.toggle('on', s.c === COL[j]))
  }
  function setMarks(n: number, instant: boolean) {
    if (instant) {
      img.classList.add('ins')
      void img.offsetWidth
    }
    img.classList.remove('out')
    S.forEach((s, j) => s.on && img.classList.toggle('on-' + s.on, j < n))
    if (instant) {
      void img.offsetWidth
      img.classList.remove('ins')
    }
  }
  function run() {
    clear()
    const s = S[i]!
    label(s)
    cur.classList.add('on')
    if (s.t === 'save') {
      const r = root.getBoundingClientRect()
      const q = save.getBoundingClientRect()
      moveCur([q.left - r.left + q.width * 0.6, q.top - r.top + q.height * 0.6], 700)
      later(() => {
        save.classList.add('press')
        toast.classList.add('on')
      }, 750)
      later(() => save.classList.remove('press'), 950)
      later(() => {
        toast.classList.remove('on')
        img.classList.add('out')
        cur.classList.remove('on')
      }, 3000)
      later(() => {
        setMarks(0, true)
        i = 0
        run()
      }, 3700)
      return
    }
    // the mark's CSS transition waits ~MOVE ms, so it starts as the cursor lands
    img.classList.add('on-' + s.on)
    moveCur(at(s.a!), MOVE)
    later(() => moveCur(at(s.b!), s.ms!), MOVE)
    later(() => {
      i++
      run()
    }, MOVE + s.ms! + HOLD)
  }
  function play() {
    if (playing) return
    playing = true
    setMarks(i, true)
    run()
  }
  function pause() {
    playing = false
    clear()
    cur.classList.remove('on')
  }
  tools.forEach((b) =>
    b.addEventListener('click', () => {
      const j = S.findIndex((s) => s.t === b.dataset.t)
      if (j < 0) return
      pause()
      i = j
      toast.classList.remove('on')
      if (RM) {
        label(S[j]!)
        setMarks(j + 1, true)
      } else play()
    }),
  )
  if (RM) {
    // no replay: show the finished annotation
    setMarks(S.length, true)
    return
  }
  new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? play() : pause())), { threshold: 0.35 }).observe(root)
}
