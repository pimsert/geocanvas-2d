# Keyboard Shortcuts (`src/app/App.tsx`)

Shortcuts are safely ignored when focus is inside `<input>` or `<textarea>` fields so normal text editing is never intercepted.

| Shortcut | Action |
| :--- | :--- |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` or `Ctrl + Y` | Redo |
| `Ctrl/Cmd + S` | Save current project to IndexedDB |
| `Ctrl/Cmd + Shift + S` | Save As Copy |
| `Ctrl/Cmd + O` / `Ctrl/Cmd + N` | Open Project Library / New Project |
| `Delete` / `Backspace` | Delete selected object(s) (with cascade confirmation for parents) |
| `Enter` | Finish arbitrary polygon construction |
| `Escape` | Cancel in-progress construction / close delete dialog / return to Select tool |
| `Ctrl/Cmd/Shift + Click` (Explorer) | Toggle multi-selection |

*Note*: Some browsers reserve `Ctrl/Cmd+N` for opening a new browser window; the File menu provides full fallback access.
