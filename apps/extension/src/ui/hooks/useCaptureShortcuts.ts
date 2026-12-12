import { useEffect, useState } from 'react';
import {
  manifestCommandsToShortcuts,
  toCaptureShortcuts,
  type CaptureShortcut,
  type ManifestCommand,
} from '@/ui/lib/shortcuts';

const isMacPlatform = (): boolean => /Mac|iPhone|iPad/i.test(navigator.userAgent);

const readManifestShortcuts = (): CaptureShortcut[] => {
  try {
    const commands = chrome.runtime.getManifest().commands as
      Record<string, ManifestCommand> | undefined;
    return manifestCommandsToShortcuts(commands, isMacPlatform());
  } catch {
    return [];
  }
};

/**
 * The capture shortcuts as Chrome currently binds them. Re-reads when the tab regains focus,
 * so a change made at chrome://extensions/shortcuts shows up on return.
 * Returns `null` until the first read finishes.
 */
export function useCaptureShortcuts(): CaptureShortcut[] | null {
  const [shortcuts, setShortcuts] = useState<CaptureShortcut[] | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      let next: CaptureShortcut[];
      try {
        next = toCaptureShortcuts(await chrome.commands.getAll());
      } catch {
        next = readManifestShortcuts();
      }
      if (active) setShortcuts(next);
    };

    void load();
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  return shortcuts;
}
