// The lines from step badges to their labels. They read the badges' and labels' live nodes, so
// a line follows either end while it is dragged.
import type Konva from 'konva';
import { Shape } from 'react-konva';
import type { AnnotationShape, CalloutShape, TextShape } from '@/types/annotation';
import { layoutText } from '../../utils/textLook';
import { normalizeTextStyle } from '../../utils/shapeMigration';
import { getStepConnector } from '../../utils/stepNumber';

interface StepConnectorsProps {
  shapes: AnnotationShape[];
  displayScale: number;
}

interface Link {
  step: CalloutShape;
  label: TextShape;
  /** The label's box relative to its origin, in stage pixels. */
  box: { x: number; y: number; width: number; height: number };
}

const StepConnectors = ({ shapes, displayScale }: StepConnectorsProps) => {
  const steps = new Map<string, CalloutShape>();
  for (const shape of shapes) if (shape.type === 'callout') steps.set(shape.id, shape);
  const links: Link[] = [];
  for (const shape of shapes) {
    if (shape.type !== 'text' || !shape.stepId || !shape.text?.trim()) continue;
    const step = steps.get(shape.stepId);
    if (!step) continue;
    const layout = layoutText({
      text: shape.text,
      x: shape.x,
      fontSize: shape.fontSize,
      fontFamily: shape.fontFamily || 'Poppins',
      fontWeight: shape.fontWeight,
      style: normalizeTextStyle(shape.style),
      ink: shape.fill,
      autoWidth: shape.autoWidth,
      width: shape.width,
    });
    const box = layout.box ?? { x: 0, y: 0, width: layout.textWidth, height: layout.textHeight };
    links.push({
      step,
      label: shape,
      box: {
        x: box.x * displayScale,
        y: box.y * displayScale,
        width: box.width * displayScale,
        height: box.height * displayScale,
      },
    });
  }
  if (!links.length) return null;

  return (
    <Shape
      listening={false}
      sceneFunc={(ctx, node: Konva.Shape) => {
        const layer = node.getLayer();
        for (const { step, label, box } of links) {
          const stepNode = layer?.findOne(`#${step.id}`);
          const labelNode = layer?.findOne(`#${label.id}`);
          const center = stepNode
            ? { x: stepNode.x(), y: stepNode.y() }
            : { x: step.x * displayScale, y: step.y * displayScale };
          const origin = labelNode
            ? { x: labelNode.x(), y: labelNode.y() }
            : { x: label.x * displayScale, y: label.y * displayScale };
          const radius = step.radius * displayScale;
          const line = getStepConnector(
            center,
            radius,
            { ...box, x: origin.x + box.x, y: origin.y + box.y },
            radius * 0.25
          );
          if (!line) continue;
          ctx.beginPath();
          ctx.moveTo(line[0], line[1]);
          ctx.lineTo(line[2], line[3]);
          ctx.setAttr('strokeStyle', step.fill);
          ctx.setAttr('lineWidth', Math.max(1.5 * displayScale, radius * 0.14));
          ctx.setAttr('lineCap', 'round');
          ctx.setAttr('globalAlpha', step.opacity ?? 1);
          ctx.stroke();
          ctx.setAttr('globalAlpha', 1);
        }
      }}
    />
  );
};

export default StepConnectors;
