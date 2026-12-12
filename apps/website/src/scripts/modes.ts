import { byId, clamp, eio, lerp } from './util'

/**
 * Capture modes: one camera walks over the Orbit page through the five modes on a timer, while the section is on
 * screen. Each step frames what that mode captures, flashes, and shows the file it saves.
 */

type Rect = [number, number, number, number]
type Frame = [number, number, number, number, number] // x, y, w, h, padding

const EL: Rect = [1468, 659, 420, 270]
const RG: Rect = [580, 352, 448, 252]
const PW = 1920
const PH = 1475
const N = 5
const MOVE = 1500
const HOLD = 2400

const S: { r: Rect; f: Frame; k: '' | 'el' | 'rg' | 'dev'; t: string; name: string; dims: string }[] = [
  { r: [0, 0, PW, 1000], f: [0, 0, PW, 1000, 0], k: '', t: 'Viewport · 1920 × 1000', name: 'orbit-overview.png', dims: '13,440 × 7,000 px' },
  { r: [0, 0, PW, PH], f: [0, 0, PW, PH, 0.03], k: '', t: 'Full page · 1920 × 1475', name: 'orbit-overview-full.png', dims: '8,000 × 6,146 px' },
  { r: EL, f: [...EL, 0.55], k: 'el', t: 'div.card · 420 × 270', name: 'orbit-orders-by-hour.png', dims: '2,940 × 1,890 px' },
  { r: RG, f: [...RG, 0.5], k: 'rg', t: '448 × 252', name: 'orbit-region.png', dims: '3,136 × 1,764 px' },
  { r: [0, 0, PW, PH], f: [0, 0, PW, PH, 0.03], k: 'dev', t: '', name: 'orbit-overview, 3 files', dims: '390 · 820 · 1920 wide' },
]

/** Steps through the five modes while the section is at least 45% on screen; pauses (and remembers) otherwise. */
function autoplay(sec: HTMLElement) {
  let step = 0
  let t0 = 0
  let seen = false
  let paused = true
  let held = 0
  const now = () => performance.now()
  new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        const vis = e.isIntersecting && e.intersectionRatio >= 0.45
        if (vis && paused) {
          paused = false
          if (!seen) {
            seen = true
            step = 0
            held = 0
          }
          t0 = now() - held
        } else if (!vis && !paused) {
          paused = true
          held = now() - t0
        }
      }),
    { threshold: [0, 0.45, 0.7, 1] },
  ).observe(sec)
  return {
    step: () => step,
    progress: () => clamp((paused ? held : now() - t0) / (MOVE + HOLD)),
    tick() {
      if (!paused && now() - t0 >= MOVE + HOLD) {
        step = (step + 1) % N
        t0 = now()
      }
    },
    jump(k: number) {
      step = k
      t0 = now()
      held = 0
    },
  }
}

export function initModes(RM: boolean) {
  const sec = byId('modes1')
  const view = byId('m1view')
  const cam = byId('m1cam')
  const sel = byId('m1sel')
  const tag = byId('m1tag')
  const cur = byId('m1cur')
  const dev = byId('m1dev')
  const flash = byId('m1flash')
  const out = byId('m1out')
  const nm = byId('m1name')
  const dm = byId('m1dims')
  const cap = byId('m1cap')
  const lis = [...document.querySelectorAll<HTMLElement>('#m1list li')]
  const figs = [...dev.querySelectorAll<HTMLElement>('figure')]
  const auto = autoplay(sec)

  let W = 1
  let H = 1
  let held = -1
  let lastP = -1
  let pA = 0
  let pB = 0
  let pNow = 0
  let t0 = 0
  let dur = 0
  let dirty = true

  function camOf(f: Frame) {
    const [x, y, w, h, pad] = f
    const s = Math.min(W / (w * (1 + pad)), H / (h * (1 + pad)))
    const fitc = (c: number, len: number, V: number) => (len * s <= V ? len / 2 : clamp(c, V / 2 / s, len - V / 2 / s))
    return { s, cx: fitc(x + w / 2, PW, W), cy: fitc(y + h / 2, PH, H) }
  }
  function setHeld(k: number) {
    if (k === held) return
    const first = held < 0
    held = k
    nm.textContent = S[k]!.name
    dm.textContent = S[k]!.dims
    out.classList.remove('go')
    void out.offsetWidth
    out.classList.add('go')
    if (!first && !RM) {
      flash.classList.remove('go')
      void flash.offsetWidth
      flash.classList.add('go')
    }
  }

  lis.forEach((li, k) => li.querySelector('button')!.addEventListener('click', () => auto.jump(k)))
  addEventListener('resize', () => (dirty = true))

  return function frame(tn: number) {
    auto.tick()
    const r = sec.getBoundingClientRect()
    if (r.bottom < 0 || r.top > innerHeight) return
    if (W !== view.clientWidth || H !== view.clientHeight) dirty = true
    W = view.clientWidth
    H = view.clientHeight
    // the autoplay picks the mode; one step forward animates, anything else (the loop back, a far click) cuts
    const tg = auto.step()
    if (tg !== pB) {
      if (tg === Math.round(pNow) + 1 && !RM) {
        pA = pNow
        dur = MOVE
      } else {
        pA = tg
        dur = 0
      }
      pB = tg
      t0 = tn
    }
    pNow = dur ? pA + (pB - pA) * clamp((tn - t0) / dur) : pB
    const p = pNow
    lis.forEach((li, j) => li.style.setProperty('--p', j === tg ? auto.progress() * 100 + '%' : '0%'))
    if (Math.abs(p - lastP) < 1e-4 && !dirty) return
    lastP = p
    dirty = false

    const i = Math.min(Math.floor(p), N - 2)
    const t = eio(clamp(p - i))
    const a = S[i]!
    const b = S[i + 1]!
    // camera: log-lerp the scale, dip out between the two close-ups so the whole page shows on the way
    const A = camOf(a.f)
    const B = camOf(b.f)
    const tc = i === 2 ? eio(clamp(t / 0.6)) : t
    let s = Math.exp(lerp(Math.log(A.s), Math.log(B.s), tc))
    if (i === 2) s *= 1 - 0.55 * Math.sin(Math.PI * tc)
    let cx = lerp(A.cx, B.cx, tc)
    let cy = lerp(A.cy, B.cy, tc)
    const C = camOf([cx - W / 2 / s, cy - H / 2 / s, W / s, H / s, 0])
    cx = C.cx
    cy = C.cy
    cam.style.transform = `translate(${W / 2 - cx * s}px,${H / 2 - cy * s}px) scale(${s})`
    const toV = (x: number, y: number) => [W / 2 + (x - cx) * s, H / 2 + (y - cy) * s] as const

    // selection box
    let rr: number[]
    let vis = 1
    if (i === 2) {
      if (t < 0.6) {
        rr = a.r
        vis = 1 - tc
      } else {
        const d = eio(clamp((t - 0.6) / 0.4))
        rr = [RG[0], RG[1], RG[2] * d, RG[3] * d]
      }
    } else rr = a.r.map((v, j) => lerp(v, b.r[j]!, t))
    const n = Math.round(p)
    const k = i === 2 ? (t < 0.6 ? 'el' : 'rg') : S[n]!.k
    const [x0, y0] = toV(rr[0]!, rr[1]!)
    const [x1, y1] = toV(rr[0]! + rr[2]!, rr[1]! + rr[3]!)
    Object.assign(sel.style, {
      transform: `translate(${x0}px,${y0}px)`,
      width: Math.max(0, x1 - x0) + 'px',
      height: Math.max(0, y1 - y0) + 'px',
      opacity: String(k === 'dev' ? 0 : i === 3 ? 1 - t : vis),
    })
    sel.className = 'm1-sel ' + k
    tag.textContent = i === 2 && t >= 0.6 ? Math.round(rr[2]!) + ' × ' + Math.round(rr[3]!) : S[k === 'rg' ? 3 : k === 'el' ? 2 : n]!.t

    // cursor: hovers the card, travels to the region, then drags its corner
    const ce = [EL[0] + EL[2] * 0.62, EL[1] + EL[3] * 0.58] as const
    let cp: readonly [number, number] | null = null
    let cv = 0
    if (i === 1) {
      cp = ce
      cv = t
    } else if (i === 2) {
      cp = t < 0.6 ? [lerp(ce[0], RG[0], tc), lerp(ce[1], RG[1], tc)] : [rr[0]! + rr[2]!, rr[1]! + rr[3]!]
      cv = 1
    } else if (i === 3) {
      cp = [RG[0] + RG[2], RG[1] + RG[3]]
      cv = 1 - t
    }
    if (cp) {
      const [vx, vy] = toV(cp[0], cp[1])
      cur.style.transform = `translate(${vx - 3}px,${vy - 2}px)`
    }
    cur.style.opacity = String(cv)

    // breakpoints
    const dv = i === 3 ? t : 0
    dev.style.opacity = String(dv)
    cam.style.opacity = String(1 - dv * 0.85)
    figs.forEach((f, j) => {
      const e = eio(clamp(dv * 1.7 - j * 0.35))
      f.style.transform = `translateY(${(1 - e) * 40}px)`
      f.style.opacity = String(e)
    })

    // list, caption, output
    lis.forEach((li, j) => li.classList.toggle('on', j === n))
    if (cap.dataset.n !== String(n)) {
      cap.dataset.n = String(n)
      cap.textContent = lis[n]!.querySelector('p')!.textContent
    }
    if (t < 0.05) setHeld(i)
    else if (t > 0.95) setHeld(i + 1)
  }
}
