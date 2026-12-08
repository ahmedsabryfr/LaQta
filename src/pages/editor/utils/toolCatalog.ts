// The tool rail and its shortcuts. The rail shows rail entries; most hold one tool, and the
// Shape and Redact entries hold several tools (each with its own letter) and offer variants in a
// flyout and in the context bar. Shortcuts always pick a concrete tool. Pure, so the mapping can
// be tested without a browser.
import type { AnnotationTool, BlurStyle } from '@/types/annotation';

/** A concrete tool and the letter that picks it. */
export interface ToolEntry {
  id: AnnotationTool;
  label: string;
  /** The letter that picks the tool, shown in its tooltip. */
  shortcut: string;
  /** Older keys that still pick the tool but are not advertised. */
  aliases?: readonly string[];
}

/**
 * One choice in a rail entry's flyout: a tool, plus the blur style for the two redaction
 * variants that are both the Blur tool. Variants have no letters of their own.
 */
export interface ToolVariant {
  id: string;
  label: string;
  tool: AnnotationTool;
  blurStyle?: BlurStyle;
}

/** A button on the rail. */
export interface RailEntry {
  id: string;
  label: string;
  tools: readonly ToolEntry[];
  /** Offered in a flyout and the context bar when the entry has more than one look. */
  variants?: readonly ToolVariant[];
}

export interface ToolGroup {
  id: 'select' | 'draw' | 'emphasize' | 'redact';
  label: string;
  entries: readonly RailEntry[];
}

export const TOOL_GROUPS: readonly ToolGroup[] = [
  {
    id: 'select',
    label: 'Select',
    entries: [
      { id: 'select', label: 'Select', tools: [{ id: 'select', label: 'Select', shortcut: 'V' }] },
    ],
  },
  {
    id: 'draw',
    label: 'Draw',
    entries: [
      { id: 'arrow', label: 'Arrow', tools: [{ id: 'arrow', label: 'Arrow', shortcut: 'A' }] },
      {
        id: 'shape',
        label: 'Shape',
        tools: [
          { id: 'rect', label: 'Rectangle', shortcut: 'R' },
          { id: 'circle', label: 'Ellipse', shortcut: 'O' },
          { id: 'line', label: 'Line', shortcut: 'L' },
        ],
        variants: [
          { id: 'rect', label: 'Rectangle', tool: 'rect' },
          { id: 'circle', label: 'Ellipse', tool: 'circle' },
          { id: 'line', label: 'Line', tool: 'line' },
        ],
      },
      { id: 'text', label: 'Text', tools: [{ id: 'text', label: 'Text', shortcut: 'T' }] },
      { id: 'pen', label: 'Pen', tools: [{ id: 'pen', label: 'Pen', shortcut: 'P' }] },
      {
        id: 'highlighter',
        label: 'Highlight',
        tools: [{ id: 'highlighter', label: 'Highlight', shortcut: 'H' }],
      },
    ],
  },
  {
    id: 'emphasize',
    label: 'Emphasize',
    entries: [
      {
        id: 'callout',
        label: 'Step number',
        tools: [{ id: 'callout', label: 'Step number', shortcut: 'N' }],
      },
      {
        id: 'spotlight',
        label: 'Spotlight',
        tools: [{ id: 'spotlight', label: 'Spotlight', shortcut: 'S' }],
      },
      {
        id: 'magnify',
        label: 'Magnify',
        tools: [{ id: 'magnify', label: 'Magnify', shortcut: 'Z' }],
      },
    ],
  },
  {
    id: 'redact',
    label: 'Redact and crop',
    entries: [
      {
        id: 'redact',
        label: 'Redact',
        tools: [
          { id: 'blur', label: 'Pixelate or blur', shortcut: 'B' },
          { id: 'cover', label: 'Solid', shortcut: 'M', aliases: ['X'] },
        ],
        variants: [
          { id: 'pixelate', label: 'Pixelate', tool: 'blur', blurStyle: 'pixelate' },
          { id: 'gaussian', label: 'Blur', tool: 'blur', blurStyle: 'gaussian' },
          { id: 'solid', label: 'Solid', tool: 'cover' },
        ],
      },
      { id: 'crop', label: 'Crop', tools: [{ id: 'crop', label: 'Crop', shortcut: 'C' }] },
    ],
  },
];

export const RAIL_ENTRIES: readonly RailEntry[] = TOOL_GROUPS.flatMap((group) => group.entries);

export const TOOL_ENTRIES: readonly ToolEntry[] = RAIL_ENTRIES.flatMap((entry) => entry.tools);

/** The rail entry a tool belongs to (Rectangle, Ellipse and Line are all Shape). */
export const getRailEntry = (tool: AnnotationTool): RailEntry | undefined =>
  RAIL_ENTRIES.find((entry) => entry.tools.some((item) => item.id === tool));

/** The tool's own name: Ellipse, Solid. */
export const getToolLabel = (tool: AnnotationTool): string =>
  TOOL_ENTRIES.find((entry) => entry.id === tool)?.label ?? tool;

/** The name on the rail and the context bar: Shape for an ellipse, Redact for Solid. */
export const getRailLabel = (tool: AnnotationTool): string =>
  getRailEntry(tool)?.label ?? getToolLabel(tool);

export const getToolShortcut = (tool: AnnotationTool): string | undefined =>
  TOOL_ENTRIES.find((entry) => entry.id === tool)?.shortcut;

/** Every letter a rail entry answers to, for its tooltip: "R O L" for Shape. */
export const getRailShortcuts = (entry: RailEntry): string =>
  entry.tools.map((tool) => tool.shortcut).join(' ');

/** The variant a tool (and, for Blur, its style) is, or undefined for a tool without variants. */
export const getActiveVariant = (
  entry: RailEntry,
  tool: AnnotationTool,
  blurStyle?: BlurStyle
): ToolVariant | undefined =>
  entry.variants?.find(
    (variant) =>
      variant.tool === tool && (variant.blurStyle === undefined || variant.blurStyle === blurStyle)
  );

/**
 * The tool a key picks, or null. Only a bare letter counts: with Ctrl, Cmd or Alt held the key
 * belongs to another shortcut (Ctrl+C copies, Ctrl+A is the browser's).
 */
export const getToolForKey = (
  key: string,
  modifiers: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}
): AnnotationTool | null => {
  if (modifiers.ctrlKey || modifiers.metaKey || modifiers.altKey) return null;
  if (key.length !== 1) return null;
  const letter = key.toUpperCase();
  const entry = TOOL_ENTRIES.find(
    (item) => item.shortcut === letter || item.aliases?.includes(letter)
  );
  return entry?.id ?? null;
};
