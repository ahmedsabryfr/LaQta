# Architecture Overview

This document outlines the high-level architecture of **LaQta**, explaining how the various components of the Chrome extension interact to deliver high-quality screenshots and annotations.

## High-Level System Design

LaQta follows the standard Manifest V3 Chrome Extension architecture, divided into three main execution environments:

1.  **Popup/Editor UI (React)**: The user-facing interface built with React 19. The editor page is also the extension's `options_ui`; there is no separate options page, and settings live in the popup. It runs in a separate window or tab and communicates with the background script to initiate actions.
2.  **Background Script (Service Worker)**: The "brain" of the extension. It manages state, orchestrates the capture pipeline using the Chrome Debugger API, and routes messages between the UI and content scripts.
3.  **Content Script**: Injected into web pages to perform DOM-level operations like scrolling, sticky element detection, and UI overlays for area selection.

```mermaid
graph TD
    subgraph "UI Layer (React)"
        Popup[Popup UI]
        Editor[Editor App]
    end

    subgraph "Background Layer (Service Worker)"
        Orchestrator[Capture Orchestrator]
        DebuggerWrapper[Debugger API Wrapper]
        StateStore[Storage Manager]
    end

    subgraph "In-Page Layer"
        ContentScript[Content Script]
        SelectionUI[Selection Overlay]
        DOMUtils[DOM Utilities]
    end

    Popup -->|Messages| Orchestrator
    Editor -->|Messages| Orchestrator
    Orchestrator -->|Debugger Commands| DebuggerWrapper
    Orchestrator -->|Messages| ContentScript
    ContentScript -->|DOM Ops| DOMUtils
    SelectionUI -->|Feedback| ContentScript
```

## Communication Flow

All communication between layers is handled via the `chrome.runtime.onMessage` and `chrome.tabs.sendMessage` APIs. The full message table is in [messages.md](messages.md).

### Messaging Protocol

- **Background Handlers**: [messages.ts](../../apps/extension/src/background/messages.ts) validates the sender and dispatches to per-message handlers in [message-handlers/](../../apps/extension/src/background/message-handlers). They use a pattern of `try-catch` with standardized error payloads.
- **Content Handlers**: Located in [messages.ts](../../apps/extension/src/content/messages.ts). They focus on DOM manipulation and relaying results back to the background script.

## Process Lifecycle and Memory

- **Service Worker Lifecycle**: The background script is ephemeral. It starts when a message is received and shuts down when idle. Heavy operations like sequential captures use `withCancellation` wrappers in [operations.ts](../../apps/extension/src/background/operations.ts) to ensure clean exits even if the user cancels.
- **Debugger Attachment**: The Chrome Debugger is attached only during active capture operations and detached immediately after completion to minimize overhead and avoid "Debugging started" banners persisting on the page.

## Security & Permissions

LaQta requests the minimum necessary permissions:

- `activeTab`: To access only the current tab when requested.
- `debugger`: Required for high-DPI screenshots and device emulation.
- `storage`: For persisting user preferences and the editor's tool settings across sessions.
- `downloads`: To save captured images directly to the user's local disk.
- `scripting`: For running small functions in the page: measuring size, scrolling and stitching full-page captures, hiding scrollbars, and writing the image to the clipboard. The content script itself is declared in the manifest.
- `clipboardWrite`: To copy a screenshot to the clipboard on request.

---

[Return to README](README.md)
