import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import FullPageWarningModal from '@/pages/popup/components/FullPageWarningModal';
import type { FullPageCaptureWarning } from '@/types/capture';

const WARNING: FullPageCaptureWarning = {
  kind: 'full-page-warning',
  totalHeight: 60_000,
  estimatedWidth: 2_560,
  estimatedHeight: 120_000,
  estimatedMegapixels: 307.2,
  captureScale: 2,
  preferredCaptureScale: 3,
  wasScaleAdjusted: true,
  breakpoint: { width: 1_280, height: 800 },
};

const render = (warning: FullPageCaptureWarning = WARNING, withUseStandard = true) =>
  renderToStaticMarkup(
    createElement(FullPageWarningModal, {
      warning,
      onProceed: () => {},
      ...(withUseStandard ? { onUseStandard: () => {} } : {}),
      onCancel: () => {},
    })
  );

const footerOf = (html: string) => {
  const proceed = html.indexOf('Proceed anyway');
  return html.slice(html.lastIndexOf('<div', proceed), html.lastIndexOf('</div>'));
};

describe('FullPageWarningModal', () => {
  it('fits the short popup: the dialog is capped and only the details scroll', () => {
    const html = render();
    const dialogTag = html.slice(
      html.indexOf('role="dialog"'),
      html.indexOf('>', html.indexOf('role="dialog"'))
    );
    expect(dialogTag).toContain('max-h-full');
    expect(dialogTag).toContain('flex-col');

    const scrollStart = html.indexOf('overflow-y-auto');
    const proceed = html.indexOf('Proceed anyway');
    expect(scrollStart).toBeGreaterThan(-1);
    // The buttons sit after the scroll region closes, in their own footer.
    const footer = html.lastIndexOf('shrink-0', proceed);
    expect(footer).toBeGreaterThan(scrollStart);
    expect(html.slice(footer, proceed)).not.toContain('overflow-y-auto');
  });

  it('names and describes the dialog and keeps all three actions', () => {
    const html = render();
    const labelledBy = /aria-labelledby="([^"]+)"/.exec(html)?.[1];
    const describedBy = /aria-describedby="([^"]+)"/.exec(html)?.[1];
    expect(labelledBy).toBeTruthy();
    expect(describedBy).toBeTruthy();
    expect(html).toContain(`id="${labelledBy}"`);
    expect(html).toContain(`id="${describedBy}"`);
    for (const label of ['Proceed anyway', 'Use standard', 'Cancel']) {
      expect(html).toContain(`>${label}</button>`);
    }
    expect(html).toContain('120,000');
    expect(html).toContain('breakpoint 1280 x 800');
  });

  it('keeps the high-quality title and three columns for high-quality warnings', () => {
    const html = render({ ...WARNING, source: 'high-quality' });
    expect(html).toContain('Large High-Quality Full-Page Capture');
    expect(footerOf(html)).toContain('grid-cols-3');
  });

  it('hides "Use standard" and uses a neutral title for standard-path warnings', () => {
    const html = render({ ...WARNING, source: 'standard' });
    expect(html).toContain('Very large full-page capture');
    expect(html).not.toContain('High-Quality');
    expect(html).not.toContain('Use standard');
    expect(html).toContain('>Proceed anyway</button>');
    expect(html).toContain('>Cancel</button>');
    expect(footerOf(html)).toContain('grid-cols-2');
    // The layout from the popup fix stays: capped dialog, scrolling details.
    expect(html).toContain('max-h-full');
    expect(html).toContain('overflow-y-auto');
  });

  it('hides "Use standard" when the caller offers no standard path', () => {
    const html = render({ ...WARNING, source: 'high-quality' }, false);
    expect(html).not.toContain('Use standard');
    expect(footerOf(html)).toContain('grid-cols-2');
  });
});
