import type { BreakpointSource, CaptureMode, Settings, UIState } from '@/types/settings';

export const getCaptureMode = (ui: Pick<UIState, 'captureMode'>): CaptureMode =>
  ui.captureMode === 'breakpoint' ? 'breakpoint' : 'single';

export const isEffectiveBreakpointMode = (
  settings: Pick<Settings, 'enableBreakpointMode'>,
  ui: Pick<UIState, 'captureMode'>
): boolean => settings.enableBreakpointMode && getCaptureMode(ui) === 'breakpoint';

export const getBreakpointSource = (ui: Pick<UIState, 'breakpointSource'>): BreakpointSource => {
  if (ui.breakpointSource === 'bootstrap') return 'bootstrap';
  if (ui.breakpointSource === 'custom') return 'custom';
  return 'tailwind';
};
