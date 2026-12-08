// Text for the editor header: the source chip and the export summary. Pure, so it can be tested.
import type { ExportOptions } from '../utils/exportOptions';

export interface SourceInfo {
  width: number;
  height: number;
  /** Device pixels per CSS pixel of the capture; unknown for imports and boards. */
  density?: number;
  domain?: string;
}

const formatDensity = (density: number) => {
  const rounded = Math.round(density * 100) / 100;
  return `${rounded}×`;
};

/** "2880 × 1800 · 2× · example.com"; parts that are not known are left out. */
export const formatSourceLabel = ({ width, height, density, domain }: SourceInfo): string => {
  const parts: string[] = [];
  if (width > 0 && height > 0) parts.push(`${Math.round(width)} × ${Math.round(height)}`);
  if (density && Number.isFinite(density) && density > 0) parts.push(formatDensity(density));
  const host = domain?.trim();
  if (host) parts.push(host);
  return parts.join(' · ');
};

/** "PNG · 1440 × 900 · frame off": what Export will write with the current settings. */
export const formatExportSummary = (
  options: Pick<ExportOptions, 'imageFormat' | 'frameExportSettings'>,
  output?: { width: number; height: number }
): string =>
  [
    options.imageFormat.toUpperCase(),
    output && output.width > 0 && output.height > 0
      ? `${Math.round(output.width)} × ${Math.round(output.height)}`
      : null,
    `frame ${options.frameExportSettings.frameEnabled ? 'on' : 'off'}`,
  ]
    .filter(Boolean)
    .join(' · ');
