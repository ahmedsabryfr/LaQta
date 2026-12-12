// Shared cleanup registry for selection overlays

let activeCleanup: (() => void) | null = null;

export const registerSelectionCleanup = (cleanup: (() => void) | null): void => {
  activeCleanup = cleanup;
};

export const clearSelectionOverlays = (): void => {
  if (activeCleanup) {
    try {
      activeCleanup();
    } catch (error) {
      console.warn('Selection cleanup failed:', error);
    }
    activeCleanup = null;
  }

  const overlays = document.querySelectorAll('[data-l-overlay]');
  overlays.forEach((el) => el.remove());
};
