import { create } from 'zustand';
import {
  DEFAULT_TOOL_STYLES,
  mergeToolStyle,
  normalizeToolStyles,
  type StyledTool,
  type ToolStyle,
  type ToolStyles,
} from '../utils/toolStyles';
import { addPaletteColor, normalizePalette, removePaletteColor } from '../utils/palette';

/** Storage key kept from when the editor was called the annotator, so saved settings survive. */
export const EDITOR_SETTINGS_STORAGE_KEY = 'laqta-annotator-settings-v1';

/** Wait after the last style change before writing, so dragging a slider is one write. */
export const TOOL_STYLE_SAVE_DELAY_MS = 400;

export interface EditorViewPreferences {
  showMinimap: boolean;
}

export const DEFAULT_VIEW_PREFERENCES: EditorViewPreferences = { showMinimap: true };

export interface StoredEditorSettings {
  /**
   * Legacy: the editor's own copy of the output settings. Exports now follow the shared default
   * in Settings → Output, so this is dropped the next time the record is written.
   */
  exportPreferences?: unknown;
  toolStyles?: Partial<Record<StyledTool, Partial<ToolStyle>>>;
  view?: Partial<EditorViewPreferences>;
  /** Saved brand colours, shown in every colour field. */
  palette?: string[];
  updatedAt?: number;
}

export interface EditorSettingsSnapshot {
  toolStyles: ToolStyles;
  view: EditorViewPreferences;
  palette: string[];
}

interface EditorSettingsStore extends EditorSettingsSnapshot {
  isHydrated: boolean;
  initialize: () => Promise<void>;
  /** Changes one tool's defaults (what it draws next). Saved shortly after the last change. */
  updateToolStyle: (tool: StyledTool, patch: Partial<ToolStyle>) => void;
  setShowMinimap: (showMinimap: boolean) => void;
  /** Saves a colour to the palette (ignored when invalid, already saved, or the palette is full). */
  addPaletteColor: (color: string) => void;
  removePaletteColor: (color: string) => void;
}

const normalizeView = (value: unknown): EditorViewPreferences => {
  const view = (value ?? {}) as Partial<EditorViewPreferences>;
  return {
    showMinimap:
      typeof view.showMinimap === 'boolean'
        ? view.showMinimap
        : DEFAULT_VIEW_PREFERENCES.showMinimap,
  };
};

/**
 * Reads the stored record into full settings; missing `toolStyles` and `view` start from their
 * defaults. A record that still holds the editor's old export preferences is rewritten without
 * them: output settings now live in one place, the popup's Settings → Output.
 */
export const readStoredEditorSettings = (
  stored: StoredEditorSettings | undefined
): { settings: EditorSettingsSnapshot; needsWrite: boolean } => ({
  settings: {
    toolStyles: normalizeToolStyles(stored?.toolStyles),
    view: normalizeView(stored?.view),
    palette: normalizePalette(stored?.palette),
  },
  needsWrite: !stored?.toolStyles || stored.exportPreferences !== undefined,
});

const toStoredRecord = (settings: EditorSettingsSnapshot): StoredEditorSettings => ({
  toolStyles: settings.toolStyles,
  view: settings.view,
  palette: settings.palette,
  updatedAt: Date.now(),
});

let initializePromise: Promise<void> | null = null;
let toolStyleSaveTimer: ReturnType<typeof setTimeout> | null = null;

const writeRecord = async (settings: EditorSettingsSnapshot) => {
  await chrome.storage.local.set({ [EDITOR_SETTINGS_STORAGE_KEY]: toStoredRecord(settings) });
};

const readInitialSettings = async (): Promise<EditorSettingsSnapshot> => {
  const result = await chrome.storage.local.get(EDITOR_SETTINGS_STORAGE_KEY);
  const stored = result[EDITOR_SETTINGS_STORAGE_KEY] as StoredEditorSettings | undefined;
  const { settings, needsWrite } = readStoredEditorSettings(stored);
  if (needsWrite) await writeRecord(settings);
  return settings;
};

const useEditorSettingsStore = create<EditorSettingsStore>((set, get) => {
  const snapshot = (): EditorSettingsSnapshot => {
    const { toolStyles, view, palette } = get();
    return { toolStyles, view, palette };
  };

  const persistNow = () => {
    if (toolStyleSaveTimer !== null) clearTimeout(toolStyleSaveTimer);
    toolStyleSaveTimer = null;
    if (typeof chrome === 'undefined' || !chrome.storage) return;
    void writeRecord(snapshot()).catch((error) => {
      console.error('Failed to save editor tool styles:', error);
    });
  };

  // Styles change in bursts (a slider, a typed size), so they are saved once the burst ends.
  const persistSoon = () => {
    if (toolStyleSaveTimer !== null) clearTimeout(toolStyleSaveTimer);
    toolStyleSaveTimer = setTimeout(persistNow, TOOL_STYLE_SAVE_DELAY_MS);
  };

  return {
    toolStyles: DEFAULT_TOOL_STYLES,
    view: DEFAULT_VIEW_PREFERENCES,
    palette: [],
    isHydrated: false,

    initialize: async () => {
      if (!initializePromise) {
        initializePromise = readInitialSettings()
          .then((settings) => {
            set({ ...settings, isHydrated: true });
          })
          .catch((error) => {
            console.error('Failed to initialize editor settings:', error);
            set({ isHydrated: true });
          });
      }

      await initializePromise;
    },

    updateToolStyle: (tool, patch) => {
      set({ toolStyles: mergeToolStyle(get().toolStyles, tool, patch) });
      persistSoon();
    },

    setShowMinimap: (showMinimap) => {
      set({ view: { ...get().view, showMinimap } });
      persistSoon();
    },

    addPaletteColor: (color) => {
      const palette = addPaletteColor(get().palette, color);
      if (palette.length === get().palette.length) return;
      set({ palette });
      persistNow();
    },

    removePaletteColor: (color) => {
      const palette = removePaletteColor(get().palette, color);
      if (palette.length === get().palette.length) return;
      set({ palette });
      persistNow();
    },
  };
});

if (typeof chrome !== 'undefined' && chrome.storage) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;

    const nextStored = changes[EDITOR_SETTINGS_STORAGE_KEY]?.newValue as
      StoredEditorSettings | undefined;
    if (!nextStored) return;
    // A write of our own that is still pending is newer than what another tab stored.
    if (toolStyleSaveTimer !== null) return;

    useEditorSettingsStore.setState({
      toolStyles: normalizeToolStyles(nextStored.toolStyles),
      view: normalizeView(nextStored.view),
      palette: normalizePalette(nextStored.palette),
      isHydrated: true,
    });
  });
}

export default useEditorSettingsStore;
