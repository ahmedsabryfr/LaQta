import { useCallback, useEffect, useRef, useState } from 'react';
import type { MultiImageItem } from '@/types/annotation';
import { createPreviewUrl, loadImageFromUrl } from '../utils/imageSources';
import { makeId } from '../utils/editorMath';

const toObjectUrl = (blob: Blob) => URL.createObjectURL(blob);

const moveArrayItem = <T>(items: T[], fromIndex: number, toIndex: number) => {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return items;
  if (fromIndex >= items.length || toIndex >= items.length) return items;

  const nextItems = [...items];
  const [item] = nextItems.splice(fromIndex, 1);
  nextItems.splice(toIndex, 0, item);
  return nextItems;
};

const useMultiImagePayload = () => {
  const [items, setItemsState] = useState<MultiImageItem[]>([]);
  const itemsRef = useRef<MultiImageItem[]>([]);
  const isMountedRef = useRef(true);

  // Keeps itemsRef in sync synchronously so side effects can read the current items.
  const setItems = useCallback((update: (previous: MultiImageItem[]) => MultiImageItem[]) => {
    const next = update(itemsRef.current);
    itemsRef.current = next;
    setItemsState(next);
  }, []);

  const revokeItemUrls = useCallback((item: MultiImageItem) => {
    URL.revokeObjectURL(item.objectUrl);
    URL.revokeObjectURL(item.previewUrl);
  }, []);

  const addBlob = useCallback(
    async (blob: Blob, filename?: string, source: MultiImageItem['source'] = 'file') => {
      if (!blob.type.startsWith('image/')) {
        return false;
      }

      const objectUrl = toObjectUrl(blob);
      let previewUrl: string | null = null;

      try {
        const image = await loadImageFromUrl(objectUrl);
        previewUrl = await createPreviewUrl(image, {
          width: image.naturalWidth,
          height: image.naturalHeight,
        });

        const item: MultiImageItem = {
          id: makeId(),
          objectUrl,
          previewUrl,
          filename,
          mime: blob.type || 'image/png',
          width: image.naturalWidth,
          height: image.naturalHeight,
          source,
        };

        if (!isMountedRef.current) {
          URL.revokeObjectURL(objectUrl);
          URL.revokeObjectURL(previewUrl);
          return false;
        }

        setItems((previous) => [...previous, item]);
        return true;
      } catch (error) {
        URL.revokeObjectURL(objectUrl);
        if (previewUrl) {
          URL.revokeObjectURL(previewUrl);
        }
        console.error('Failed to load arrange image:', error);
        return false;
      }
    },
    [setItems]
  );

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      const imageFiles = Array.from(files).filter((file) => file.type.startsWith('image/'));
      let addedCount = 0;

      // Preserve the user's selected file order. Parallel loading can append in completion order.
      for (const file of imageFiles) {
        const didAdd = await addBlob(file, file.name, 'file');
        if (didAdd) {
          addedCount += 1;
        }
      }

      return addedCount;
    },
    [addBlob]
  );

  const removeItem = useCallback(
    (id: string) => {
      const item = itemsRef.current.find((candidate) => candidate.id === id);
      if (item) {
        revokeItemUrls(item);
      }
      setItems((previous) => previous.filter((candidate) => candidate.id !== id));
    },
    [revokeItemUrls, setItems]
  );

  const reorderItems = useCallback(
    (fromIndex: number, toIndex: number) => {
      setItems((previous) => moveArrayItem(previous, fromIndex, toIndex));
    },
    [setItems]
  );

  const moveItem = useCallback(
    (id: string, toIndex: number) => {
      setItems((previous) => {
        const fromIndex = previous.findIndex((item) => item.id === id);
        return moveArrayItem(previous, fromIndex, toIndex);
      });
    },
    [setItems]
  );

  const clearItems = useCallback(() => {
    for (const item of itemsRef.current) {
      revokeItemUrls(item);
    }
    setItems(() => []);
  }, [revokeItemUrls, setItems]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(
    () => () => {
      for (const item of itemsRef.current) {
        revokeItemUrls(item);
      }
    },
    [revokeItemUrls]
  );

  return {
    items,
    addBlob,
    addFiles,
    removeItem,
    reorderItems,
    moveItem,
    clearItems,
  };
};

export default useMultiImagePayload;
