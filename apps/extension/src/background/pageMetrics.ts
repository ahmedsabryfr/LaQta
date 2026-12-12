// Validation for page-reported capture metrics.
import { ExtensionError } from '@/errors/laqtaErrors';
import { MAX_CAPTURE_PAGE_HEIGHT } from '@/shared/quality';

const invalidMetricError = (label: string, value: unknown): ExtensionError =>
  new ExtensionError({
    code: 'CAPTURE_FAILED',
    userMessage: 'The page reported invalid dimensions. Reload it and try capturing again.',
    technicalMessage: `Invalid page metric ${label}: ${String(value)}`,
    severity: 'error',
    retryable: true,
    source: 'background',
    context: { operation: 'readPageMetrics' },
  });

export const readPageMetric = (value: unknown, label: string): number => {
  const metric = Number(value);

  if (!Number.isFinite(metric) || metric <= 0) {
    throw invalidMetricError(label, value);
  }

  return metric;
};

export const readPageHeight = (value: unknown, label = 'totalHeight'): number =>
  Math.min(readPageMetric(value, label), MAX_CAPTURE_PAGE_HEIGHT);
