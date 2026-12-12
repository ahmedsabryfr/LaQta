import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

const useViewport = ({
  containerRef,
  imageSize,
}: {
  containerRef: RefObject<HTMLElement | null>;
  imageSize: { width: number; height: number };
}) => {
  const [viewport, setViewport] = useState({
    width: 0,
    height: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateViewport = () => {
      setViewport({
        width: container.clientWidth,
        height: container.clientHeight,
        scrollLeft: container.scrollLeft,
        scrollTop: container.scrollTop,
      });
    };

    updateViewport();
    container.addEventListener('scroll', updateViewport);

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateViewport);
      observer.observe(container);
    } else {
      window.addEventListener('resize', updateViewport);
    }

    return () => {
      container.removeEventListener('scroll', updateViewport);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', updateViewport);
    };
  }, [imageSize.width, imageSize.height, containerRef]);

  return viewport;
};

export default useViewport;
