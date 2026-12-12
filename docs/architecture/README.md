# LaQta Documentation

Technical documentation for **LaQta** (High-Quality Website Screenshots), for contributors who want to understand the internal workings, architecture, and extension points of the project.

The extension lives in `apps/extension/` of this repository. Code paths in these notes, such as `src/background/index.ts` or `public/manifest.json`, are relative to that folder.

## Extension at a glance

LaQta is a Manifest V3 extension. If you know JavaScript but are new to Chrome extensions, think of it as several small programs that run in separate places and talk through messages and `chrome.storage`:

- **Manifest** ([`public/manifest.json`](../../apps/extension/public/manifest.json)) declares the permissions, the service worker, the content script, the popup, the options page, and the keyboard commands.
- **Popup** (`public/popup.html` loads `src/pages/popup/main.tsx`, the React app in `src/pages/popup/App.tsx`) is the toolbar UI. It closes whenever you click away, so it never owns a capture; it asks the background to do the work.
- **Background service worker** (`src/background/index.ts`) is the only context that holds the privileged APIs (`chrome.debugger`, `chrome.downloads`, `chrome.tabs.captureVisibleTab`). It runs captures, so a capture keeps going if the popup closes.
- **Content script** (`src/content/index.ts`) runs inside every page. It handles the on-page selection overlays, scrolling, sticky-element conversion, and toasts, and answers messages from the background.
- **Extension pages** are normal React pages served from the extension: the editor (`editor.html`, registered as `options_ui`), the welcome page, the release-notes page, and the one-click update page (`update.html`, GitHub build only).

## Contexts and message flows

```mermaid
flowchart LR
    User((User))

    subgraph Pages["Extension pages (React)"]
        Popup["Popup<br/>popup.html / src/pages/popup/main.tsx"]
        Editor["Editor<br/>editor.html (options_ui)"]
        Welcome["Welcome page<br/>welcome.html"]
        Notes["Release notes<br/>release-notes.html"]
    end

    subgraph SW["Background service worker (src/background)"]
        Handlers["Message handlers<br/>messages.ts + message-handlers/"]
        Commands["Keyboard commands<br/>commands.ts"]
        Flows["Capture flows<br/>flows/, sequentialCapture,<br/>nativeFullPageCapture"]
        Session["withDebuggerSession<br/>debuggerSession.ts"]
        Delivery["Delivery<br/>download / copy / open editor"]
        Coord["Settings coordinator<br/>settingsCoordinator.ts"]
        Onboard["onInstalled handlers<br/>onboarding.ts, index.ts"]
    end

    subgraph Content["Content script in each page (src/content)"]
        CHandlers["Message handlers<br/>content/message-handlers/"]
        Selection["Selection overlays<br/>content/selection/"]
        Sticky["Scroll and sticky handling"]
    end

    subgraph Chrome["Chrome APIs and storage"]
        Debugger["chrome.debugger<br/>(DevTools Protocol)"]
        Tabs["chrome.tabs.captureVisibleTab<br/>chrome.scripting"]
        Downloads["chrome.downloads"]
        Local[("storage.local<br/>settings, update info")]
        SessionStore[("storage.session<br/>editor payload")]
    end

    User --> Popup
    User -->|shortcut| Commands
    User --> Selection

    Popup -->|"capture/* , state/getCapturing"| Handlers
    Popup -->|"laqta-settings-read / mutate"| Coord
    Editor -->|"laqta-settings-read / mutate"| Coord
    Commands --> Flows
    Handlers --> Flows
    Flows --> Session
    Session -->|"CDP commands"| Debugger
    Flows --> Tabs
    Flows -->|"content/* via tabs.sendMessage"| CHandlers
    CHandlers --> Selection
    CHandlers --> Sticky
    Content -->|"capture/cancel (Esc)"| Handlers
    Flows --> Delivery
    Delivery --> Downloads
    Delivery -->|"edit action"| SessionStore
    Delivery -->|"openOptionsPage"| Editor
    SessionStore -->|read once| Editor
    Coord --> Local
    Local -.->|"storage.onChanged"| Popup
    Local -.->|"storage.onChanged"| Editor
    Onboard -->|"tabs.create on install"| Welcome
    Onboard -->|"update info"| Local
    Local -.->|"update info"| Popup
    Popup -->|"tabs.create"| Notes
```

How to read it:

- **Capture requests** go popup (or a keyboard shortcut) to the background. Handlers reject privileged capture messages unless the sender is an extension page (`PRIVILEGED_MESSAGE_TYPES` in `src/background/messages.ts`). The full table is in [messages.md](messages.md).
- **During a capture** the background drives the page two ways: DevTools Protocol commands through `chrome.debugger` (always inside `withDebuggerSession`, which attaches and detaches in one place; see [chrome-debugger-api.md](chrome-debugger-api.md)), and `chrome.tabs.sendMessage` to the content script for DOM work such as sticky-element conversion, scrolling and the selection overlays. The native full-page mode uses `chrome.tabs.captureVisibleTab` instead of the debugger.
- **Delivery** ends in one of three actions: download via `chrome.downloads`, copy to the clipboard through a small injected function, or hand the image to the editor. The editor payload is written to `chrome.storage.session` (falling back to `storage.local`) and the background opens the editor; the editor reads and removes it.
- **Settings** are owned by the background. UI contexts send read and mutate messages; the coordinator serializes the writes into `chrome.storage.local`, and every UI context hears about changes through `chrome.storage.onChanged`. See [state-management.md](state-management.md).
- **Cancellation**: pressing Escape in the page sends `capture/cancel`; if DevTools or the user detaches the debugger mid-capture, `registerDebuggerDetachHandler` cancels the operation too.

### Sequence: a popup capture

```mermaid
sequenceDiagram
    participant P as Popup
    participant B as Background
    participant C as Content script
    participant D as chrome.debugger
    participant O as Output (downloads, clipboard, editor)

    P->>B: capture/* message (tabId, options)
    B->>B: begin operation (cancellable)
    B->>D: attach, Page.enable
    B->>C: content/convertSticky
    B->>D: Runtime.evaluate (scroll)
    C-->>B: result
    B->>D: Emulation.*, Page.captureScreenshot
    D-->>B: image data
    B->>C: content/restoreSticky, content/showToast
    B->>D: reset emulation, restore scroll, detach
    B->>O: download, copy, or open the editor
    B-->>P: response (ok or error payload)
```

## Where code goes

Source under `src/` is split into layers. Decide placement from the import graph, not from the file's name.

| Folder                                                             | Holds                                                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `background/`, `content/`                                          | The service worker and the content script. They never import from `pages/`, `ui/` or `store/`.                     |
| `shared/`                                                          | Plain TypeScript used by more than one context (message types, settings schema, framing, helpers). No React state. |
| `pages/popup/`, `editor/`, `welcome/`, `release-notes/`, `update/` | One folder per extension page. `main.tsx` is the entry loaded by the matching `public/*.html`.                     |
| `ui/`                                                              | React components and hooks used by two or more pages (`ui/components/`, `ui/hooks/`).                              |
| `store/`                                                           | Zustand stores used by two or more pages.                                                                          |
| `types/`, `errors/`, `data/`, `icons/`                             | Types, error model, release data and bundled icon subsets.                                                         |

**Placement rule.** A module lives in `pages/<x>/` if only page `x` uses it, counting transitive imports. It moves to `ui/` (or `store/` for a store) as soon as a second page uses it. Inside a page, keep local `components/`, `hooks/`, `context/` and `store/` folders as needed.

**Import direction.** `pages/*` may import from `ui/`, `store/`, `shared/`, `types/`, `errors/`, `data/` and `icons/`. `ui/` and `store/` may import from the same set but never from `pages/`. `background/`, `content/` and `shared/` never import from `pages/`, `ui/` or `store/`. One page never imports another page. ESLint (`no-restricted-imports` in `eslint.config.mjs`) enforces these rules.

**Naming.** Folders are kebab-case (`properties-bar`, `release-notes`). File names keep their kind's casing: React components are PascalCase (`SettingsPanel.tsx`), hooks and other modules are camelCase (`useModalA11y.ts`). Keep an `index.ts(x)` barrel where a folder already has one.

## Document Index

### 🏗️ [Architecture Overview](architecture-overview.md)

High-level system design, process models (Popup, Background, Content), and communication protocols via Chrome Messaging API.

### 📨 [Message Protocol](messages.md)

Every runtime message type, its wire value, sender, handler and purpose. Also lists the [dormant features](messages.md#dormant-features) whose code is kept without a UI.

### 📸 [Capture Pipeline](capture-pipeline.md)

Technical deep dive into the screenshot engine. Covers the Chrome Debugger implementation, breakpoint handling, sticky element management, and stitching algorithms.

### 💾 [State Management](state-management.md)

Explanation of the data layer: Zustand stores, persistence with `chrome.storage.local`, and cross-context synchronization strategies.

### 🎨 [Editor Engine](editor-engine.md)

Breakdown of the complex React-Konva based editor. Covers coordinate systems, layer management, and image manipulation features (crop, pad, shapes).

### 🛠️ [Development Guide](development-guide.md)

Practical instructions for contributors: setup, build process, code conventions, and how to add new capture types.

### [Canvas Guide](canvas-guide.md)

A tutorial on the HTML Canvas API using LaQta's own code: drawing, compositing, the framed-export renderer, and stitching.

### [Chrome Debugger API](chrome-debugger-api.md)

How LaQta uses `chrome.debugger` and the DevTools Protocol commands behind high-quality captures.

---

## Quick Navigation

- [Source Code (src/)](../../apps/extension/src)
- [Background Scripts (src/background/)](../../apps/extension/src/background)
- [Content Script (src/content/)](../../apps/extension/src/content)
