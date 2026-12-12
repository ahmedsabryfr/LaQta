import type { HeroPage } from '../data/hero'
import { byId, clamp, eio, idle } from './util'

/**
 * The hero: a typical capture and a LaQta capture of the same page, split by a divider, filling the screen.
 * Scrolling takes one step at a time: the whole page, then three details. Each step pins the page and the
 * camera animates there.
 */

interface View {
  s: number
  cx: number
  cy: number
}
interface Sample {
  g: HeroPage
  el: HTMLElement
  imgs: HTMLElement[]
  lq: HTMLElement
  marks: HTMLButtonElement[]
  loaded: number // 0 nothing set from JS yet, 1 base images, 2 base images and tiles
}

const NS = 3 // detail steps after the whole-page view
const T_OUT = 700
const T_HOLD = 450
const T_IN = 950

const CAPS = (g: HeroPage) => [
  'Same page, same spot. Keep scrolling.',
  'Big type goes soft at the edges first.',
  'Small text is where a typical capture falls apart.',
  `LaQta drew this at ${g.S}×. The detail is really there.`,
]

export function initHero(PAGES: HeroPage[], RM: boolean) {
  const hero = byId('hero')
  const hpin = byId('hpin')
  const hdiv = byId('hdiv')
  const tagL = byId('tagL')
  const tagR = byId('tagR')
  const hbar = byId('hbar')
  const copy = byId('copy')
  const hud = byId('hud')
  const hcap = byId('hcap')
  const hz = byId('hz')
  const dots = [...byId('hstops').children] as HTMLElement[]
  const pageEls = [...byId('hpages').querySelectorAll<HTMLElement>('.hpage')]
  const markEls = [...byId('hmarks').querySelectorAll<HTMLButtonElement>('.hmark')]

  const L: Sample[] = PAGES.map((g, i) => {
    const el = pageEls[i]!
    return {
      g,
      el,
      imgs: [...el.querySelectorAll<HTMLElement>('.himg')],
      lq: el.querySelector<HTMLElement>('.lq')!,
      marks: markEls.filter((m) => m.dataset.page === String(i)),
      loaded: i === 0 ? 1 : 0,
    }
  })

  // Images: the first sample's base images are in the HTML. Its 7× tiles and the other samples follow once the
  // page has settled, so they never compete with the first paint.
  const setBg = (e: HTMLElement) => {
    if (e.dataset.bg && !e.style.backgroundImage) e.style.backgroundImage = `url(${e.dataset.bg})`
  }
  function load(a: Sample, tiles: boolean) {
    if (a.loaded < 1) a.imgs.forEach(setBg)
    if (tiles && a.loaded < 2) a.el.querySelectorAll<HTMLElement>('.tile').forEach(setBg)
    a.loaded = Math.max(a.loaded, tiles ? 2 : 1)
  }
  const warm = () => {
    load(L[0]!, true)
    L.forEach((a) => load(a, false))
    idle(() => L.forEach((a) => load(a, true)), 4000)
  }
  if (document.readyState === 'complete') idle(warm)
  else addEventListener('load', () => idle(warm), { once: true })

  let drag: { x: number; y: number; id: number; on: boolean } | null = null
  let cur = 0
  let lastCap: string | null = null
  let divX: number | null = null
  let divT: number | null = null
  let divUser: number | null = null
  let mouseIn = false
  let t00 = performance.now()
  let dev: boolean | null = null

  function show(i: number) {
    cur = (i + L.length) % L.length
    const a = L[cur]!
    load(a, true)
    L.forEach((b) => {
      b.el.classList.toggle('on', b === a)
      b.marks.forEach((m) => (m.style.display = b === a ? '' : 'none'))
    })
    tagL.textContent = `${a.g.tname} · ${a.g.tpx} px`
    tagR.innerHTML = `<b>LaQta</b> · ${a.g.px} px`
    lastCap = null
    if (!mouseIn) t00 = performance.now()
  }

  const fine = matchMedia('(pointer:fine)').matches
  const isPhone = () => innerWidth <= 700
  const ui = (e: Event) => (e.target as Element).closest('.copy,.hud,nav,button,a,.hmark')

  // Dragging moves the divider. On touch only a sideways drag counts, so a vertical swipe still scrolls.
  hpin.addEventListener('pointerdown', (e) => {
    if (ui(e) || e.button > 0) return
    const touch = e.pointerType !== 'mouse'
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: !touch }
    if (!touch) {
      hpin.setPointerCapture(e.pointerId)
      divUser = divT = e.clientX
      hpin.classList.add('drag')
    }
  })
  hpin.addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) {
      if (!drag.on) {
        const dx = Math.abs(e.clientX - drag.x)
        const dy = Math.abs(e.clientY - drag.y)
        if (dx > 8 && dx > dy) {
          drag.on = true
          hpin.classList.add('drag')
        } else return
      }
      divUser = divT = e.clientX
      return
    }
    if (!fine) return
    if (ui(e)) {
      mouseIn = false
      return
    }
    mouseIn = true
    divT = e.clientX
  })
  const endDrag = () => {
    drag = null
    hpin.classList.remove('drag')
  }
  hpin.addEventListener('pointerup', endDrag)
  hpin.addEventListener('pointercancel', endDrag)
  hpin.addEventListener('pointerleave', () => (mouseIn = false))

  // Keyframes {s, cx, cy}: the scale, and the page point that sits at the screen anchor (W/2, ay).
  function keys(g: HeroPage, W: number, H: number, ph: boolean) {
    const ay = H * (ph ? 0.42 : 0.45)
    const s0 = ph ? W / g.PW : Math.min(W / g.PW, H / g.PH)
    const x0 = (W - g.PW * s0) / 2
    const y0 = ph ? H * 0.4 - (g.PH * s0) / 2 : 0
    const zf = ph ? 0.7 : 1 // a phone screen shows less of the page, so it zooms a little less
    const K: View[] = [{ s: s0, cx: (W / 2 - x0) / s0, cy: (ay - y0) / s0 }, ...g.stops.map(([x, y, z]) => ({ s: Math.max(z * zf, s0 * 1.6), cx: x, cy: y }))]
    return { ay, K }
  }
  // Move between two views keeping one page point fixed on screen, so a dive goes straight in.
  const lerpV = (a: View, b: View, t: number): View => {
    const s = a.s * Math.pow(b.s / a.s, t)
    const w = Math.abs(b.s - a.s) < 1e-3 ? t : (1 - a.s / s) / (1 - a.s / b.s)
    return { s, cx: a.cx + (b.cx - a.cx) * w, cy: a.cy + (b.cy - a.cy) * w }
  }

  // Scrolling picks a step (0 = whole page, 1..3 = details) and the camera animates there on a timer:
  // out to the whole page, a beat to show where the next detail is, then in.
  let step = 0
  let anim: { a: View | null; b: number; via: boolean; t0: number } | null = null
  let lastV: (View & { wide: boolean }) | null = null
  let atG = 0
  let cg = 0
  function go(j: number) {
    if (j === step) return
    if (j > 0) load(L[cur]!, true)
    const wide = !lastV || lastV.wide
    anim = { a: lastV && { s: lastV.s, cx: lastV.cx, cy: lastV.cy }, b: j, via: j > 0 && step > 0 && !wide, t0: performance.now() }
    if (RM) anim = null
    step = j
  }
  type GView = View & { u?: number; next?: number; done?: boolean }
  function gview(K: View[], now: number, isCur: boolean): GView {
    if (anim) {
      const a = (isCur && anim.a) || K[0]!
      const e = now - anim.t0
      if (anim.via) {
        if (e < T_OUT) return { ...lerpV(a, K[0]!, eio(e / T_OUT)), next: anim.b }
        if (e < T_OUT + T_HOLD) return { ...K[0]!, next: anim.b }
        const u = (e - T_OUT - T_HOLD) / T_IN
        if (u < 1) return { ...lerpV(K[0]!, K[anim.b]!, eio(u)), u, next: anim.b }
      } else {
        const u = e / (anim.b ? T_IN : T_OUT)
        if (u < 1) return { ...lerpV(a, K[anim.b]!, eio(u)), u, next: anim.b }
      }
      if (isCur) anim = null
    }
    return { ...K[step]!, done: true }
  }

  // Input. Inside the hero the page never free-scrolls: a wheel gesture, a swipe or a key press moves exactly one
  // step, and the page is pinned to that step at once (the camera does the moving). Native scrolling only takes over
  // at the two ends: up from the first step, or down from the last one with a fresh gesture.
  let userIn = -1e9
  let gid = 0
  let spent = -1
  let tY: number | null = null
  let tX: number | null = null
  let tMode: 'page' | 'x' | 'step' | null = null
  let tDone = false
  let setT: ReturnType<typeof setTimeout> | undefined
  const rel = () => -hero.getBoundingClientRect().top / hpin.clientHeight
  const heroTop = () => scrollY + hero.getBoundingClientRect().top
  const pinTo = (k: number) => {
    const y = heroTop() + k * hpin.clientHeight
    if (Math.abs(scrollY - y) > 0.5) scrollTo({ top: y, behavior: 'instant' })
  }
  const engaged = () => {
    const r = rel()
    return r > -0.02 && r < NS + 0.02
  }
  const atStep = () => Math.abs(rel() - step) < 0.02
  const leaving = (d: number) => (d < 0 && step === 0) || (d > 0 && step === NS)
  function stepBy(d: number) {
    const k = clamp(step + d, 0, NS)
    if (k === step) return
    go(k)
    pinTo(k)
    spent = gid
  }
  function jump(k: number) {
    go(k)
    if (!RM) {
      pinTo(k)
      spent = gid
    }
  }
  markEls.forEach((m) => m.addEventListener('click', () => jump(Number(m.dataset.k))))
  // one input in direction d: let it through at the ends, otherwise hold the page and take a step if the gesture is fresh
  function input(d: number, e: Event) {
    if (!d) return
    // a gesture that was scrolling the page outside the hero is used up by the time it reaches it
    if (!engaged()) {
      spent = gid
      return
    }
    if (leaving(d) && atStep() && gid !== spent && !anim) return
    if (e.cancelable) e.preventDefault()
    pinTo(step)
    if (gid !== spent && !anim) stepBy(d)
  }
  if (RM) {
    // no pinned scrolling: the markers zoom in, and a click on the picture or Escape comes back out
    hpin.addEventListener('click', (e) => {
      if (!ui(e) && step > 0) go(0)
    })
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && step > 0) go(0)
    })
  } else {
    // a gesture is a run of wheel events with no gap over 200 ms; one that starts while the camera moves is used up,
    // so trackpad momentum or a long spin of the wheel never skips a detail
    addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey) return
        const n = performance.now()
        if (n - userIn > 200) {
          gid++
          if (anim) spent = gid
        }
        userIn = n
        input(Math.sign(e.deltaY), e)
      },
      { passive: false },
    )
    addEventListener('keydown', (e) => {
      const t = e.target as Element | null
      if (t?.closest?.('input,textarea,select,[contenteditable]')) return
      const map: Record<string, number> = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }
      const d = map[e.key] ?? (e.key === ' ' ? (e.shiftKey ? -1 : 1) : 0)
      if (!d) return
      gid++
      if (anim) spent = gid
      userIn = performance.now()
      input(d, e)
    })
    // touch: the first move decides. Sideways is the divider, vertical is a step (or a way out at the ends)
    addEventListener(
      'touchstart',
      (e) => {
        const t = e.touches[0]!
        tY = t.clientY
        tX = t.clientX
        tMode = null
        tDone = false
        gid++
        if (anim) spent = gid
        userIn = performance.now()
      },
      { passive: true },
    )
    addEventListener(
      'touchmove',
      (e) => {
        if (tY == null || tX == null || e.touches.length > 1) return
        const t = e.touches[0]!
        const dy = tY - t.clientY
        const dx = tX - t.clientX
        userIn = performance.now()
        if (tMode === null) {
          if (!dx && !dy) return
          const d = Math.sign(dy)
          tMode = !engaged() ? 'page' : Math.abs(dx) > Math.abs(dy) ? 'x' : leaving(d) && atStep() && !anim ? 'page' : 'step'
        }
        if (tMode === 'x' && engaged() && e.cancelable) e.preventDefault()
        if (tMode !== 'step') return
        if (e.cancelable) e.preventDefault()
        pinTo(step)
        if (!tDone && Math.abs(dy) > 28 && !anim && gid !== spent) {
          tDone = true
          stepBy(Math.sign(dy))
        }
      },
      { passive: false },
    )
    const tEnd = () => (tY = null)
    addEventListener('touchend', tEnd, { passive: true })
    addEventListener('touchcancel', tEnd, { passive: true })
    addEventListener(
      'scroll',
      () => {
        const r = rel()
        // past the hero: the camera waits at the last detail, so coming back up lands there
        if (r >= NS + 0.02) {
          if (step !== NS) {
            step = NS
            anim = null
          }
          return
        }
        // a wheel or swipe that crossed into the hero from below stops at the last step, and that gesture is used up
        if (performance.now() - userIn < 400) {
          if (!atStep()) {
            pinTo(step)
            spent = gid
          }
          return
        }
        // anything else (scrollbar, links, a restored position): land on the nearest step once it settles
        clearTimeout(setT)
        setT = setTimeout(() => {
          if (!engaged()) return
          const k = clamp(Math.round(rel()), 0, NS)
          go(k)
          pinTo(k)
        }, 160)
      },
      { passive: true },
    )
  }

  function geo(g: HeroPage, W: number, H: number, ph: boolean, now: number, isCur: boolean) {
    const { ay, K } = keys(g, W, H, ph)
    const v = gview(K, now, isCur)
    if (isCur) {
      if (v.done) atG = step
      else if ((v.u ?? 0) > 0.6 && v.next != null) atG = v.next
      lastV = { s: v.s, cx: v.cx, cy: v.cy, wide: v.s < K[0]!.s * 1.04 }
    }
    const s = v.s
    const rw = g.PW * s
    const rh = g.PH * s
    let tx = W / 2 - v.cx * s
    let ty = ay - v.cy * s
    // never show past the edge of the capture: pin it to the top when it is shorter than the screen, else keep it covering
    tx = rw >= W ? clamp(tx, W - rw, 0) : (W - rw) / 2
    ty += (clamp(ty, Math.min(0, H - rh), 0) - ty) * clamp((rh / H - 0.7) / 0.3)
    return { s, tx, ty, rw, rh, at: atG, next: v.next, wide: clamp(1 - (s / K[0]!.s - 1.15) / 0.5) }
  }

  return function frame(now: number) {
    const W = hpin.clientWidth
    const H = hpin.clientHeight
    const ph = isPhone()
    if (ph !== dev) {
      dev = ph
      show(cur)
    }
    const gc = L[cur]!
    cg += ((step > 0 ? 1 : 0) - cg) * 0.14

    let G!: ReturnType<typeof geo>
    L.forEach((a) => {
      const q = geo(a.g, W, H, ph, now, a === gc)
      if (a === gc) G = q
      a.imgs.forEach((im) => (im.style.transform = `translate(${q.tx}px,${q.ty}px) scale(${q.s})`))
    })
    const { s, tx, ty, rw, rh, at } = G

    // markers: where the dive will land, shown while the whole page is in view
    gc.marks.forEach((m, k) => {
      const st = gc.g.stops[k]!
      m.style.transform = `translate(${tx + st[0] * s}px,${ty + st[1] * s}px)`
      m.style.opacity = String(G.wide)
      m.style.pointerEvents = G.wide > 0.5 ? 'auto' : 'none'
      m.tabIndex = G.wide > 0.5 ? 0 : -1
      m.classList.toggle('on', G.next === k + 1)
    })

    // divider: sweeps once after each page change, then follows the mouse (desktop) or rests in the middle
    const t = now - t00
    let target: number
    if (drag && drag.on) target = divT ?? W / 2
    else if (RM) target = divUser ?? W / 2
    else if (mouseIn && divT != null) target = divT
    else if (divUser != null) target = divUser
    else if (t < 3600) {
      const k = t / 3600
      target = W / 2 + W * 0.2 * Math.sin(k * Math.PI * 2) * (1 - k * 0.6)
    } else target = W / 2
    divX = divX == null || (drag && drag.on) ? target : divX + (target - divX) * 0.12
    const dx = clamp(divX, Math.max(0, tx), Math.min(W, tx + rw))
    L.forEach((a) => (a.lq.style.clipPath = `inset(0 0 0 ${dx}px)`))
    const top = Math.max(0, ty)
    const bot = Math.min(H, ty + rh)
    Object.assign(hdiv.style, { left: dx + 'px', top: top + 'px', height: Math.max(0, bot - top) + 'px' })
    const tagY = Math.max(ph ? 66 : 84, top + 12) + (ph && cg > 0.5 ? 78 : 0)
    tagL.style.top = tagR.style.top = tagY + 'px'
    tagL.style.left = Math.max(6, dx - tagL.offsetWidth - 12) + 'px'
    tagR.style.left = Math.min(W - tagR.offsetWidth - 6, dx + 12) + 'px'

    // copy panel out, HUD in, once the dive starts
    copy.style.opacity = String(1 - cg)
    copy.style.transform = `translateY(${cg * 30}px)`
    copy.style.pointerEvents = cg > 0.5 ? 'none' : 'auto'
    copy.inert = cg > 0.5
    hud.style.opacity = String(cg)
    hz.textContent = Math.round(s * 100) + '%'
    hbar.style.width = (step / NS) * 100 + '%'
    dots.forEach((d, i) => d.classList.toggle('on', i < at))
    const c = CAPS(gc.g)[at]!
    if (c !== lastCap) {
      lastCap = c
      hcap.style.opacity = '0'
      setTimeout(() => {
        hcap.textContent = c
        hcap.style.opacity = '1'
      }, 160)
    }
  }
}
