// Owns the image currently being edited (element, size, URLs) and the refs that mirror it
// for callbacks, plus snapshot activation with a stale-load guard.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { ImageSize, ImageSnapshot } from '@/types/annotation';
import { loadImageFromUrl } from '../utils/imageSources';

export interface WorkingImage {
  workingImage: HTMLImageElement | null;
  workingImageSize: ImageSize;
  workingObjectUrl: string | null;
  workingPreviewUrl: string | null;
  setWorkingImage: (image: HTMLImageElement | null) => void;
  setWorkingImageSize: (size: ImageSize) => void;
  setWorkingObjectUrl: (url: string | null) => void;
  setWorkingPreviewUrl: (url: string | null) => void;
  workingImageRef: MutableRefObject<HTMLImageElement | null>;
  workingImageSizeRef: MutableRefObject<ImageSize>;
  workingObjectUrlRef: MutableRefObject<string | null>;
  workingPreviewUrlRef: MutableRefObject<string | null>;
  workingSnapshotOwnsUrlsRef: MutableRefObject<boolean>;
  snapshotActivationTokenRef: MutableRefObject<number>;
  activateSnapshot: (
    snapshot: ImageSnapshot,
    preloadedImage?: HTMLImageElement | null
  ) => Promise<void>;
  buildImageSnapshot: (override?: Partial<ImageSnapshot>) => ImageSnapshot;
}

const useWorkingImage = (): WorkingImage => {
  const workingImageRef = useRef<HTMLImageElement | null>(null);
  const workingImageSizeRef = useRef({ width: 0, height: 0 });
  const workingObjectUrlRef = useRef<string | null>(null);
  const workingPreviewUrlRef = useRef<string | null>(null);
  const workingSnapshotOwnsUrlsRef = useRef(false);
  const snapshotActivationTokenRef = useRef(0);

  const [workingImage, setWorkingImage] = useState<HTMLImageElement | null>(null);
  const [workingImageSize, setWorkingImageSize] = useState({ width: 0, height: 0 });
  const [workingObjectUrl, setWorkingObjectUrl] = useState<string | null>(null);
  const [workingPreviewUrl, setWorkingPreviewUrl] = useState<string | null>(null);

  const activateSnapshot = useCallback(
    async (snapshot: ImageSnapshot, preloadedImage?: HTMLImageElement | null) => {
      const activationToken = snapshotActivationTokenRef.current + 1;
      snapshotActivationTokenRef.current = activationToken;

      try {
        const nextImage =
          preloadedImage ??
          (snapshot.objectUrl ? await loadImageFromUrl(snapshot.objectUrl) : null);

        if (snapshotActivationTokenRef.current !== activationToken) {
          return;
        }

        setWorkingImage(nextImage);
        setWorkingImageSize(snapshot.imageSize);
        setWorkingObjectUrl(snapshot.objectUrl);
        setWorkingPreviewUrl(snapshot.previewUrl);
        workingSnapshotOwnsUrlsRef.current = snapshot.revokeUrls;
      } catch (error) {
        console.error('Failed to activate image snapshot:', error);
      }
    },
    []
  );

  const buildImageSnapshot = useCallback(
    (override: Partial<ImageSnapshot> = {}): ImageSnapshot => ({
      objectUrl: override.objectUrl ?? workingObjectUrlRef.current,
      previewUrl: override.previewUrl ?? workingPreviewUrlRef.current,
      imageSize: override.imageSize ?? workingImageSizeRef.current,
      revokeUrls: override.revokeUrls ?? workingSnapshotOwnsUrlsRef.current,
    }),
    []
  );

  useEffect(() => {
    workingImageRef.current = workingImage;
    workingImageSizeRef.current = workingImageSize;
    workingObjectUrlRef.current = workingObjectUrl;
    workingPreviewUrlRef.current = workingPreviewUrl;
  }, [workingImage, workingImageSize, workingObjectUrl, workingPreviewUrl]);

  return {
    workingImage,
    workingImageSize,
    workingObjectUrl,
    workingPreviewUrl,
    setWorkingImage,
    setWorkingImageSize,
    setWorkingObjectUrl,
    setWorkingPreviewUrl,
    workingImageRef,
    workingImageSizeRef,
    workingObjectUrlRef,
    workingPreviewUrlRef,
    workingSnapshotOwnsUrlsRef,
    snapshotActivationTokenRef,
    activateSnapshot,
    buildImageSnapshot,
  };
};

export default useWorkingImage;
