// Types for the bundled extension frame renderer (see scripts/sync-extension.mjs). Only what the site uses.
export type FrameBackgroundPreset = 'dawn' | 'mist' | 'sorbet' | 'sage' | 'aurora' | 'lagoon' | 'ember' | 'midnight' | 'paper'

export interface FrameExportSettings {
  settingsVersion: number
  frameEnabled: boolean
  theme: 'light' | 'dark'
  preset: 'minimal' | 'social'
  backgroundPreset: FrameBackgroundPreset | 'custom'
  customBackground: unknown
  paddingEnabled: boolean
  padding: number
  urlMode: 'none' | 'title' | 'domain' | 'url'
  watermarkEnabled: boolean
  windowStyle: 'inset' | 'flat'
}

export interface FrameLayout {
  canvasWidth: number
  canvasHeight: number
  [k: string]: unknown
}

export interface FrameSizingContext {
  pixelDensity?: number
}

export interface FrameBackgroundPresetTokens {
  label: string
  tone: 'light' | 'dark'
}

export const DEFAULT_FRAME_EXPORT_SETTINGS: FrameExportSettings
export const FRAME_BACKGROUND_PRESET_ORDER: FrameBackgroundPreset[]
export const BACKGROUND_PRESET_TOKENS: Record<FrameBackgroundPreset, FrameBackgroundPresetTokens>
export function frameBackgroundCss(tokens: FrameBackgroundPresetTokens): string
export function computeFrameRenderLayout(
  sourceWidth: number,
  sourceHeight: number,
  settings: FrameExportSettings,
  sizing?: FrameSizingContext,
): FrameLayout
export function renderFrame(args: {
  ctx: CanvasRenderingContext2D
  source: CanvasImageSource
  sourceWidth: number
  sourceHeight: number
  frameSettings: FrameExportSettings
  sizingContext?: FrameSizingContext
  metadata?: { pageTitle?: string; domain?: string; url?: string }
  layout?: FrameLayout
}): void
