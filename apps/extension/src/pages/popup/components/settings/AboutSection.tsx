import { useState } from 'react';
import { NEW_ISSUE_URL, PRIVACY_POLICY_URL } from '@/shared/links';
import useSettingsStore from '@/store/settingsStore';
import useUIStore from '@/store/uiStore';
import SupportPills from '@/ui/components/SupportPills';
import { FOCUS_RING, SECONDARY_TEXT, SettingsGroup } from './primitives';
import UpdateFolderRow from './UpdateFolderRow';

const LINK =
  'rounded-sm text-xs font-medium text-indigo-700 underline-offset-2 hover:underline dark:text-indigo-300';

const readVersion = (): string => {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return '';
  }
};

const openReleaseNotes = () => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('release-notes.html') });
};

function ResetSettings() {
  const resetSettings = useSettingsStore((state) => state.resetSettings);
  const setCaptureMode = useUIStore((state) => state.setCaptureMode);
  const showToast = useUIStore((state) => state.showToast);
  const [isConfirming, setIsConfirming] = useState(false);

  if (!isConfirming) {
    return (
      <button
        type="button"
        onClick={() => setIsConfirming(true)}
        className={`justify-self-start rounded-sm text-xs font-semibold text-red-700 dark:text-red-400 ${FOCUS_RING}`}
      >
        Reset all settings…
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Confirm reset"
      className="grid gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900/60 dark:bg-red-950/30"
    >
      <p className="text-xs text-slate-800 dark:text-slate-200">
        Reset every setting to its default? Your capture count and prompt history are kept.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          // The safe choice gets focus, so Enter or Space never resets by accident.
          autoFocus
          onClick={() => setIsConfirming(false)}
          className={`rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 ${FOCUS_RING}`}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            resetSettings();
            setCaptureMode('single');
            setIsConfirming(false);
            showToast('Settings reset to defaults', 'success', { duration: 2500 });
          }}
          className={`rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 ${FOCUS_RING}`}
        >
          Reset settings
        </button>
      </div>
    </div>
  );
}

export default function AboutSection() {
  const version = readVersion();

  return (
    <SettingsGroup id="about" title="About">
      <div className="grid gap-3 p-3.5">
        <div className={`flex items-center justify-between gap-3 text-xs ${SECONDARY_TEXT}`}>
          <span>
            <b className="font-semibold text-slate-900 dark:text-slate-100">LaQta</b>
            {version && ` v${version}`} · Apache-2.0
          </span>
          <span>Free and open source</span>
        </div>
        <div className="flex flex-wrap gap-x-3.5 gap-y-1">
          <button type="button" onClick={openReleaseNotes} className={`${LINK} ${FOCUS_RING}`}>
            What&apos;s new
          </button>
          <a
            href={PRIVACY_POLICY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${LINK} ${FOCUS_RING}`}
          >
            Privacy policy
          </a>
          <a
            href={NEW_ISSUE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${LINK} ${FOCUS_RING}`}
          >
            Report a bug
          </a>
        </div>
        {/* Written inline so Parcel removes the row, and the updater code behind it, from the store build. */}
        {process.env.LAQTA_CHANNEL === 'github' && <UpdateFolderRow />}
        <SupportPills className="justify-start!" />
        <ResetSettings />
      </div>
    </SettingsGroup>
  );
}
