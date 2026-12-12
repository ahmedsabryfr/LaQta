/**
 * Capture shortcuts shown on the welcome page. The keys always come from Chrome
 * (`chrome.commands.getAll`, which reflects the user's own bindings) or, outside the
 * extension runtime, from the manifest's `commands`; nothing here invents a shortcut.
 */

export interface CaptureShortcut {
  /** Manifest command name, e.g. `region-screenshot`. */
  name: string;
  /** Short label, e.g. `Region`. */
  label: string;
  /** Individual keys, e.g. `['Ctrl', 'Shift', 'S']` or `['⇧', '⌘', 'S']`. Empty when unassigned. */
  keys: string[];
}

export interface CommandLike {
  name?: string;
  description?: string;
  shortcut?: string;
}

export interface ManifestCommand {
  suggested_key?: { default?: string; mac?: string };
  description?: string;
}

/** Capture commands in display order, with the labels the popup uses for each mode. */
const CAPTURE_COMMAND_LABELS: ReadonlyArray<readonly [string, string]> = [
  ['region-screenshot', 'Region'],
  ['viewport-screenshot', 'Viewport'],
  ['element-screenshot', 'Element'],
  ['fullpage-screenshot', 'Full Page'],
];

/** Names for the macOS modifier glyphs Chrome uses, so screen readers announce real words. */
const MAC_MODIFIER_NAMES: Record<string, string> = {
  '⌘': 'Command',
  '⇧': 'Shift',
  '⌥': 'Option',
  '⌃': 'Control',
};

/**
 * Splits a Chrome shortcut string into keys. Chrome formats shortcuts as `Ctrl+Shift+S` on
 * Windows, Linux and ChromeOS and as modifier glyphs without separators (`⇧⌘S`) on macOS.
 */
export const splitShortcut = (shortcut: string | undefined): string[] => {
  const trimmed = (shortcut ?? '').trim();
  if (!trimmed) return [];
  if (trimmed.includes('+')) {
    return trimmed
      .split('+')
      .map((key) => key.trim())
      .filter(Boolean);
  }

  const keys: string[] = [];
  let rest = trimmed;
  while (rest.length > 1 && MAC_MODIFIER_NAMES[rest[0]]) {
    keys.push(rest[0]);
    rest = rest.slice(1);
  }
  keys.push(rest);
  return keys;
};

/** Spoken name for a key, e.g. `⌘` becomes `Command`. */
export const spokenKey = (key: string): string => MAC_MODIFIER_NAMES[key] ?? key;

/** Keeps the capture commands, in display order, with their keys split. */
export const toCaptureShortcuts = (commands: ReadonlyArray<CommandLike>): CaptureShortcut[] => {
  const byName = new Map(commands.map((command) => [command.name, command]));
  return CAPTURE_COMMAND_LABELS.flatMap(([name, label]) => {
    const command = byName.get(name);
    return command ? [{ name, label, keys: splitShortcut(command.shortcut) }] : [];
  });
};

/** `Alt+V`, or `⌃⌘V` when the keys are macOS glyphs. */
export const formatShortcutKeys = (keys: string[]): string =>
  keys.some((key) => key in MAC_MODIFIER_NAMES) ? keys.join('') : keys.join('+');

/** Capture commands Chrome has no key for (taken by another extension, or cleared by the user). */
export const unsetShortcuts = (
  shortcuts: ReadonlyArray<CaptureShortcut> | null
): CaptureShortcut[] => (shortcuts ?? []).filter((shortcut) => shortcut.keys.length === 0);

/** True once the bindings are read and at least one capture command has no key. */
export const hasUnsetShortcuts = (shortcuts: ReadonlyArray<CaptureShortcut> | null): boolean =>
  unsetShortcuts(shortcuts).length > 0;

/** The warning shown next to the shortcut list when a command has no key. */
export const SHORTCUTS_NOT_SET_MESSAGE =
  "Some shortcuts aren't set. Another extension may be using these keys.";

export const SHORTCUTS_SETTINGS_URL = 'chrome://extensions/shortcuts';

/** chrome:// URLs cannot be opened from a link, only through the tabs API. */
export const openShortcutSettings = (): void => {
  try {
    void chrome.tabs.create({ url: SHORTCUTS_SETTINGS_URL }).catch(() => undefined);
  } catch {
    window.open(SHORTCUTS_SETTINGS_URL, '_blank', 'noopener');
  }
};

/**
 * One line for a settings row, from the real bindings: the first assigned shortcut (Viewport
 * first, then display order), a count of the other assigned ones and a count of the unset ones,
 * e.g. `Alt+V viewport · 2 more · 1 not set`.
 */
export const summarizeShortcuts = (shortcuts: ReadonlyArray<CaptureShortcut> | null): string => {
  if (shortcuts === null) return 'Loading shortcuts';
  const assigned = shortcuts.filter((shortcut) => shortcut.keys.length > 0);
  if (assigned.length === 0) return 'No shortcuts assigned';
  const first = assigned.find((shortcut) => shortcut.name === 'viewport-screenshot') ?? assigned[0];
  const parts = [`${formatShortcutKeys(first.keys)} ${first.label.toLowerCase()}`];
  if (assigned.length > 1) parts.push(`${assigned.length - 1} more`);
  const unset = unsetShortcuts(shortcuts).length;
  if (unset > 0) parts.push(`${unset} not set`);
  return parts.join(' · ');
};

/** Builds the same list from the manifest's suggested keys (used when `chrome.commands` is missing). */
export const manifestCommandsToShortcuts = (
  commands: Record<string, ManifestCommand> | undefined,
  isMac: boolean
): CaptureShortcut[] =>
  toCaptureShortcuts(
    Object.entries(commands ?? {}).map(([name, command]) => ({
      name,
      description: command.description,
      shortcut: (isMac ? command.suggested_key?.mac : undefined) ?? command.suggested_key?.default,
    }))
  );
