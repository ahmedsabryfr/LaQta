import { useState } from 'react';
import { SNAP_THRESHOLD } from '../constants';
import type { SnapGuide } from '@/types/annotation';
import type { SnapMatch, UseSnappingGuidesProps } from '../types';
import type Konva from 'konva';

interface SnappingEdges {
  vertical: Array<{ guide: number; offset: number }>;
  horizontal: Array<{ guide: number; offset: number }>;
}

const useSnappingGuides = ({ stageRef, stageWidth, stageHeight }: UseSnappingGuidesProps) => {
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);

  const getStageGuides = (): SnapGuide[] => [
    { orientation: 'vertical', position: 0 },
    { orientation: 'vertical', position: stageWidth / 2 },
    { orientation: 'vertical', position: stageWidth },
    { orientation: 'horizontal', position: 0 },
    { orientation: 'horizontal', position: stageHeight / 2 },
    { orientation: 'horizontal', position: stageHeight },
  ];

  const getObjectSnappingEdges = (node: Konva.Node): SnappingEdges => {
    const box = node.getClientRect();
    return {
      vertical: [
        { guide: box.x, offset: node.x() - box.x },
        { guide: box.x + box.width / 2, offset: node.x() - (box.x + box.width / 2) },
        { guide: box.x + box.width, offset: node.x() - (box.x + box.width) },
      ],
      horizontal: [
        { guide: box.y, offset: node.y() - box.y },
        { guide: box.y + box.height / 2, offset: node.y() - (box.y + box.height / 2) },
        { guide: box.y + box.height, offset: node.y() - (box.y + box.height) },
      ],
    };
  };

  const applySnapping = (node: Konva.Node) => {
    if (!stageRef.current) return;
    const guides = getStageGuides();
    const edges = getObjectSnappingEdges(node);
    const nextGuides: SnapGuide[] = [];
    let newX = node.x();
    let newY = node.y();

    const verticalGuides = guides.filter((guide) => guide.orientation === 'vertical');
    const horizontalGuides = guides.filter((guide) => guide.orientation === 'horizontal');

    let closestV: SnapMatch | null = null;
    let minVDistance = SNAP_THRESHOLD;
    verticalGuides.forEach((guide) => {
      edges.vertical.forEach((edge) => {
        const distance = Math.abs(guide.position - edge.guide);
        if (distance < minVDistance) {
          minVDistance = distance;
          closestV = { position: guide.position, offset: edge.offset };
        }
      });
    });

    if (closestV) {
      newX = (closestV as SnapMatch).position + (closestV as SnapMatch).offset;
      nextGuides.push({ orientation: 'vertical', position: (closestV as SnapMatch).position });
    }

    let closestH: SnapMatch | null = null;
    let minHDistance = SNAP_THRESHOLD;
    horizontalGuides.forEach((guide) => {
      edges.horizontal.forEach((edge) => {
        const distance = Math.abs(guide.position - edge.guide);
        if (distance < minHDistance) {
          minHDistance = distance;
          closestH = { position: guide.position, offset: edge.offset };
        }
      });
    });

    if (closestH) {
      newY = (closestH as SnapMatch).position + (closestH as SnapMatch).offset;
      nextGuides.push({ orientation: 'horizontal', position: (closestH as SnapMatch).position });
    }

    node.position({ x: newX, y: newY });
    setSnapGuides(nextGuides);
  };

  return {
    snapGuides,
    setSnapGuides,
    applySnapping,
  };
};

export default useSnappingGuides;
