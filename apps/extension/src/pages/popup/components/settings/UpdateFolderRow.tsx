import { useEffect, useState } from 'react';
import {
  isFolderPickerSupported,
  readFolderStatus,
  type FolderStatus,
} from '@/ui/lib/installFolderStore';
import { FOCUS_RING, SECONDARY_TEXT } from './primitives';

const LINK =
  'rounded-sm text-xs font-medium text-indigo-700 underline-offset-2 hover:underline dark:text-indigo-300';

/**
 * GitHub build only: shows whether the one-click updater is connected to the LaQta folder, and
 * opens the setup page to connect or change it. Rendered only inside a
 * `process.env.LAQTA_CHANNEL === 'github'` branch, so the store build never contains it.
 */
export default function UpdateFolderRow() {
  const [status, setStatus] = useState<FolderStatus | null>(null);
  const supported = isFolderPickerSupported();

  useEffect(() => {
    let active = true;
    void readFolderStatus().then((value) => {
      if (active) setStatus(value);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!supported) {
    return (
      <div className={`text-xs ${SECONDARY_TEXT}`}>
        Update folder: <b className="font-semibold">Not available</b> in this browser. Update by
        downloading the zip.
      </div>
    );
  }

  const connected = status !== null && status !== 'none';
  const openSetup = () => {
    void chrome.tabs.create({ url: chrome.runtime.getURL('update.html?setup=1') });
  };

  return (
    <div className={`flex items-center justify-between gap-3 text-xs ${SECONDARY_TEXT}`}>
      <span>
        Update folder:{' '}
        <b className="font-semibold text-slate-900 dark:text-slate-100">
          {status === null ? '…' : connected ? 'Connected' : 'Not connected'}
        </b>
        {status === 'prompt' && ' · Chrome will ask for access at the next update'}
        {status === 'denied' && ' · access was blocked'}
      </span>
      <button type="button" onClick={openSetup} className={`${LINK} ${FOCUS_RING}`}>
        {connected ? 'Change' : 'Set up'}
      </button>
    </div>
  );
}
