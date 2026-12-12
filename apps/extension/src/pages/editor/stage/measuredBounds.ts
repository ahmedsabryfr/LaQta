// Shape bounds as the stage draws them: text is laid out with the canvas, the same way
// TextShape places it, so the marquee, the selection box and alignment use its real size.
import type { AnnotationShape, TextShape } from '@/types/annotation';
import { getShapeBounds, type Bounds } from '../utils/shapeBounds';
import { layoutText } from '../utils/textLook';
import { normalizeTextStyle } from '../utils/shapeMigration';

const measureLaidOutText = (shape: TextShape, imageWidth: number): Bounds | null => {
  // An empty text shows only a placeholder while selected, and exports nothing.
  if (!shape.text?.trim()) return null;
  const layout = layoutText(
    {
      text: shape.text,
      x: shape.x,
      fontSize: shape.fontSize,
      fontFamily: shape.fontFamily || 'Poppins',
      fontWeight: shape.fontWeight,
      style: normalizeTextStyle(shape.style),
      ink: shape.fill,
      autoWidth: shape.autoWidth,
      width: shape.width,
    },
    imageWidth
  );
  return layout.box ?? { x: 0, y: 0, width: layout.textWidth, height: layout.textHeight };
};

/** A bounds getter for the shapes on an image this wide (auto-width text wraps at its edge). */
export const createShapeBoundsGetter =
  (imageWidth: number) =>
  (shape: AnnotationShape): Bounds | null =>
    getShapeBounds(shape, { measureText: (text) => measureLaidOutText(text, imageWidth) });
