import { useEffect, useRef } from 'react';
import { computeFrameRenderLayout, renderFrame } from '@/shared/frameRenderer';
import { framePreviewSettings, type FrameDraft } from './frameDraft';
import { drawSamplePage } from './samplePage';

// The preview frames the sample page at half density: about 700px wide, sharp at 2x in a
// 350px-wide box and quick to repaint while a slider moves.
const PREVIEW_DENSITY = 0.5;

// No `url`: the address bar falls back to the domain with a padlock, which looks the same as a
// full https URL and keeps a URL literal out of the bundle (release:verify allowlists URLs).
const PREVIEW_METADATA = {
  pageTitle: 'Your page',
  domain: 'example.com',
};

interface FramePreviewCanvasProps {
  draft: FrameDraft;
  label: string;
  className?: string;
}

/** The export as it will look, drawn by the real frame renderer around a sample page. */
const FramePreviewCanvas = ({ draft, label, className }: FramePreviewCanvasProps) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceRef = useRef<HTMLCanvasElement | null>(null);
  const { backgroundPreset, customBackground, paddingEnabled, padding, windowStyle, theme } = draft;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    // Drawn right away, not on the next animation frame: a render at this size takes a few
    // milliseconds, and frames can be throttled (background or headless pages), which made the
    // preview trail a hex edit by up to a second.
    sourceRef.current ??= drawSamplePage(PREVIEW_DENSITY);
    const source = sourceRef.current;
    const frameSettings = framePreviewSettings({
      backgroundPreset,
      customBackground,
      paddingEnabled,
      padding,
      windowStyle,
      theme,
    });
    const sizingContext = { pixelDensity: PREVIEW_DENSITY };
    const layout = computeFrameRenderLayout(
      source.width,
      source.height,
      frameSettings,
      sizingContext
    );
    canvas.width = layout.canvasWidth;
    canvas.height = layout.canvasHeight;
    renderFrame({
      ctx,
      source,
      sourceWidth: source.width,
      sourceHeight: source.height,
      frameSettings,
      sizingContext,
      metadata: PREVIEW_METADATA,
      layout,
    });
  }, [backgroundPreset, customBackground, paddingEnabled, padding, windowStyle, theme]);

  return <canvas ref={canvasRef} role="img" aria-label={label} className={className} />;
};

export default FramePreviewCanvas;
