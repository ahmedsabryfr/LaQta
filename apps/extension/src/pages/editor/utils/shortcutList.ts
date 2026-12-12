// The keyboard shortcuts dialog's content, kept as data so the dialog and the docs agree.
import { TOOL_GROUPS } from './toolCatalog';

export interface ShortcutRow {
  label: string;
  keys: string;
}

export interface ShortcutSection {
  title: string;
  rows: readonly ShortcutRow[];
}

const MOD = 'Ctrl/Cmd';

export const SHORTCUT_SECTIONS: readonly ShortcutSection[] = [
  {
    title: 'Tools',
    // A tool that shares a rail entry is named with it: "Shape: Ellipse".
    rows: TOOL_GROUPS.flatMap((group) =>
      group.entries.flatMap((entry) =>
        entry.tools.map((tool) => ({
          label: entry.tools.length > 1 ? `${entry.label}: ${tool.label}` : tool.label,
          keys: tool.shortcut,
        }))
      )
    ),
  },
  {
    title: 'Edit',
    rows: [
      { label: 'Undo', keys: `${MOD} + Z` },
      { label: 'Redo', keys: `${MOD} + Shift + Z` },
      { label: 'Select all', keys: `${MOD} + A` },
      { label: 'Add to selection', keys: 'Shift + Click or Drag' },
      { label: 'Delete selection', keys: 'Del' },
      { label: 'Duplicate selection', keys: `${MOD} + D` },
      { label: 'Group / ungroup', keys: `${MOD} + G / ${MOD} + Shift + G` },
      { label: 'Nudge selection', keys: 'Arrows' },
      { label: 'Nudge 10 px', keys: 'Shift + Arrows' },
      { label: 'Bring forward / send backward', keys: `${MOD} + ] / [` },
      { label: 'Bring to front / back', keys: `${MOD} + Shift + ] / [` },
      { label: 'Select while held', keys: `${MOD}` },
      { label: 'Paste image', keys: `${MOD} + V` },
    ],
  },
  {
    title: 'View',
    rows: [
      { label: 'Pan', keys: 'Space + Drag' },
      { label: 'Zoom in / out', keys: `${MOD} + + / −` },
      { label: 'Zoom at the pointer', keys: `${MOD} + Scroll` },
      { label: 'Actual pixels (1:1)', keys: `${MOD} + 0 or Shift + 0` },
      { label: 'Fit to the window', keys: 'Shift + 1' },
      { label: 'Show / hide layers', keys: `${MOD} + Shift + L` },
    ],
  },
  {
    title: 'Export',
    rows: [
      { label: 'Export', keys: `${MOD} + S` },
      { label: 'Export options', keys: `${MOD} + Shift + S` },
      { label: 'Copy image', keys: `${MOD} + C` },
      { label: 'This list', keys: '?' },
    ],
  },
];
