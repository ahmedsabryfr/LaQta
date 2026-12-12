# Changelog

All notable changes to LaQta are documented in this file.

This file is generated from `apps/extension/src/data/changelog.json` by `pnpm changelog`. Do not edit it by hand.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.2.0] - 2026-12-08

Framed exports, a redesigned editor, and Alt shortcuts

### Added

- Framed exports with mesh backgrounds and an inset browser window, plus custom background colours and padding presets
- Redesigned Frame style picker with a large live preview
- Redesigned editor: Shape and Redact tools, ellipses, lines and filled shapes, a context bar for style options, and a saved colour palette
- Magnify tool for zooming in on a detail, with a draggable source area
- Select several shapes at once, group them, align them, and manage them in a Layers panel
- Start screen with your recent edits, and automatic saving so the editor reopens where you left off
- Text presets, a highlighter that fits to the text line, tapered arrows, and ring-style steps
- Alt+A, Alt+V, Alt+I and Alt+G shortcuts, with a warning when a shortcut is not set
- Max quality preset now captures at 7x
- Install from GitHub with one-click updates (GitHub build only)

### Changed

- Settings is now split into clear sections, with a system theme option and a Reset button
- The watermark is a simple on/off switch and stays readable on any background
- Image quality now defaults to 95, and framed exports follow your quality setting

### Fixed

- Copy from the popup no longer fails
- Framed PNG exports are 2 to 3 times smaller

## [2.1.0] - 2026-09-16

Spotlight, pixelate redaction, and pro-level editing

### Added

- Spotlight tool that dims the screenshot around a chosen region, with adjustable dim intensity and corner radius
- Pixelate redaction style for irreversible-looking masking next to soft blur
- Text legibility styles: shadow, contrast outline, and background plate presets
- Nudge the selected annotation with arrow keys (hold Shift for 10px steps)
- Duplicate the selected annotation with Ctrl/Cmd+D
- Reorder annotations with bring forward/send backward buttons and bring-to-front/back shortcuts

## [2.0.0] - 2026-04-10

The editor is here

### Added

- Full image editor with drawing, arrows, text, shapes, highlights, blur, crop, and callouts
- Open local images directly in the editor
- Hand-drawn and curved arrow styles
- Auto-numbered callout badges
- Snapping guides and precise keyboard nudging
- Full undo and redo history
- Crop tool with history-aware undo
- Framed exports with background presets and adjustable padding
- Persistent default capture action
- Batch capture mode and smart filenames

### Changed

- Reduced memory use during capture and editing sessions
- Redesigned settings, capture controls, and selection overlay

### Fixed

- Blank or black pixels in captures outside the visible viewport
- Text editor layout and sizing stability
