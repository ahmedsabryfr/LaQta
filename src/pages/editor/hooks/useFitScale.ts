import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { FIT_INSET } from '../constants';

const useFitScale = ({
  containerRef,
  imageSize,
}: {
  containerRef: RefObject<HTMLElement | null>;
  imageSize: { width: number; height: number };
}) => {
  const [fitScale, setFitScale] = useState(1);

  useEffect(() => {
    if (!imageSize.width || !containerRef.current) return;
    const container = containerRef.current;

    const updateFitScale = () => {
      const bounds = container.getBoundingClientRect();
      const availableWidth = Math.max(1, bounds.width - FIT_INSET);
      const availableHeight = Math.max(1, bounds.height - FIT_INSET);
      const nextScale = Math.min(
        availableWidth / imageSize.width,
        availableHeight / imageSize.height,
        1
      );
      setFitScale(nextScale);
    };

    updateFitScale();

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateFitScale);
      observer.observe(container);
    } else {
      window.addEventListener('resize', updateFitScale);
    }

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', updateFitScale);
    };
  }, [imageSize.width, imageSize.height, containerRef]);

  return fitScale;
};

export default useFitScale;
