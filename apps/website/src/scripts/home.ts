import type { HeroPage } from '../data/hero'
import { initAnnotate } from './annotate'
import { initHero } from './hero'
import { initModes } from './modes'
import { initStatement } from './statement'
import { initStudio } from './studio'
import { reducedMotion } from './util'

export function startHome(pages: HeroPage[]) {
  const RM = reducedMotion()
  const frames = [initHero(pages, RM), initStatement(RM), initModes(RM)]
  initStudio(RM)
  initAnnotate(RM)
  const loop = (now: number) => {
    frames.forEach((f) => f(now))
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}
