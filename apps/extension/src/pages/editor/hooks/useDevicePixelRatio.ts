// The window's device pixel ratio, updated when the page moves to another screen or the browser
// zoom changes.
import { useEffect, useState } from 'react';

const readRatio = () =>
  typeof window === 'undefined' || !window.devicePixelRatio ? 1 : window.devicePixelRatio;

const useDevicePixelRatio = () => {
  const [ratio, setRatio] = useState(readRatio);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    let query: MediaQueryList | null = null;
    const update = () => {
      setRatio(readRatio());
      query?.removeEventListener('change', update);
      query = window.matchMedia(`(resolution: ${readRatio()}dppx)`);
      query.addEventListener('change', update);
    };
    update();
    return () => query?.removeEventListener('change', update);
  }, []);

  return ratio;
};

export default useDevicePixelRatio;
