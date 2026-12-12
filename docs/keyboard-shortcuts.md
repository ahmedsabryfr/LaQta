# Default keyboard shortcuts

| Action    | Windows / Linux / ChromeOS | macOS               | Mnemonic |
| --------- | -------------------------- | ------------------- | -------- |
| Region    | `Alt+A`                    | `Control+Command+A` | Area     |
| Viewport  | `Alt+V`                    | `Control+Command+V` | Viewport |
| Element   | `Alt+I`                    | `Control+Command+I` | Inspect  |
| Full page | `Alt+G`                    | `Control+Command+G` | Grab     |

In the manifest the macOS keys are `MacCtrl+Command+<letter>`. The welcome page and settings read the real bindings from `chrome.commands.getAll()`, never from this table.

## Why the old keys were replaced

`Ctrl+Shift+S/V/E` clashed with the web apps people use most: `Ctrl+Shift+V` is "paste as plain text" in Docs, Gmail, Slack and most editors, `Ctrl+Shift+E` is "center" in Docs, and `Ctrl+Shift+S` is "Saved items" in Slack. Nearly every `Ctrl+Shift+<letter>` is taken by Chrome or a web app, so the set moved off that family.

## What Chrome allows (developer.chrome.com/docs/extensions/reference/api/commands, `ui/base/accelerators/command.cc`)

- At most 4 suggested keys per extension. A shortcut needs a modifier, and Shift alone is not enough.
- `Ctrl+Alt` and `Alt+Command` are rejected, which rules out `Command+Option` on macOS.
- `Command` and `Option` are accepted only in the `mac` value. `MacCtrl` is the real Control key on macOS; plain `Ctrl` there means Command.
- Key names are case-sensitive; letters are `A`-`Z`.
- Chrome applies the suggestion only at install, and only if no other extension holds the key. Otherwise the command is left unbound without telling anyone, which is what LaQta's "Not set" warning is for.

## Why `Alt+<letter>` on Windows, Linux and ChromeOS

- Alt without Shift avoids the Windows `Alt+Shift` input-language switch (Arabic and other multi-layout users).
- `Alt+letter` is almost unused by Chrome (only `Alt+D`, `Alt+E`, `Alt+F`, `Alt+Home` and the arrows) and by the OSes (`Alt+Tab`, `Alt+F4`, `Alt+Space`, `Alt+F1..F10`, ChromeOS `Alt+1..8`, `Alt+[`, `Alt+]`).
- AltGr is `Ctrl+Alt`, so layouts that use AltGr for typing are unaffected.

## Why `Control+Command+<letter>` on macOS

- `Command+Shift+3/4/5/6` are system screenshots, and `Command+Shift+<letter>` is used by Chrome and most web apps.
- `Option+<letter>` types special characters, and Chrome refuses `Command+Option`.
- `Control+Shift+<letter>` extends the text selection in Cocoa fields (`A`, `E`, `F`, `B`, `N`, `P`).
- `Control+Command` only has the system keys `Q` (lock), `F` (full screen), `D` (dictionary) and `Space` (emoji), which are avoided.

## Conflict table

| Keys                           | Taken by                                                                                                     | Verdict           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------ | ----------------- |
| `Ctrl+Shift+S`                 | Slack saved items; Save As in many editors                                                                   | old key, replaced |
| `Ctrl+Shift+V`                 | Paste as plain text (Docs, Gmail, Slack, editors)                                                            | old key, replaced |
| `Ctrl+Shift+E`                 | Docs center align                                                                                            | old key, replaced |
| `Alt+Shift+<any>`              | Windows input-language switch; Chrome `Alt+Shift+T/I/A`; Docs menus                                          | avoided           |
| `Alt+D` / `Alt+E` / `Alt+F`    | Chrome: focus address bar, Chrome menu                                                                       | letters avoided   |
| `Alt+R/C/W/L/P`                | VS Code (web) find widget toggles                                                                            | letters avoided   |
| `Alt+Z`                        | VS Code word wrap                                                                                            | not used          |
| `Alt+A`                        | none known in Chrome, Windows, GNOME, KDE, ChromeOS, Docs, Sheets, Gmail, Slack, Notion, Figma, GitHub, Jira | used              |
| `Alt+V`                        | none known (same list)                                                                                       | used              |
| `Alt+I`                        | none known; ChromeOS and Chrome use `Alt+Shift+I` for feedback, which is a different chord                   | used              |
| `Alt+G`                        | none known                                                                                                   | used              |
| `Command+Shift+3/4/5/6`        | macOS screenshots and Touch Bar capture                                                                      | avoided           |
| `Command+Option+B/I/N/U/J/P/F` | Chrome on macOS; Chrome rejects `Alt+Command` anyway                                                         | not possible      |
| `Control+Command+Q/F/D/Space`  | macOS lock, full screen, dictionary, emoji                                                                   | letters avoided   |
| `Control+Command+A/V/I/G`      | none known in Chrome for macOS or common web apps                                                            | used              |

"None known" means no match in the shortcut lists of those products; web apps can add shortcuts at any time, and an extension command always wins over the page. The mac values are validated by Chrome on macOS only, so they were checked against the Chromium source rather than run on a Mac.
