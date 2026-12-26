# ThaiGeo Studio — Keyboard Shortcuts & Canvas Gestures (`v1.3.0`)

Verified directly against event handlers in `src/app/App.tsx`, `src/components/GeometryBoard.tsx`, `src/components/Toolbar.tsx`, `src/components/DeckPresentationBar.tsx`, and `src/tools/toolSession.ts`.

---

## 1. Global Keyboard Shortcuts

| Shortcut | Action | Context / Conditions |
| :--- | :--- | :--- |
| `Ctrl / ⌘ + S` | **Save** active Project (Geometry Studio) or active Lesson Deck (Lesson Deck Studio) | Intercepted in **capture phase** even when focus is inside `<input>`, `<textarea>`, Teaching Notes, or dialogs so the browser's "Save Webpage" dialog never fires. Single-flight guarded against key repeat. |
| `Ctrl / ⌘ + Shift + S` | **Save As** (always opens Unified Save Dialog to choose new name/destination) | Intercepted in **capture phase** even inside text inputs. |
| `Ctrl / ⌘ + Z` | **Undo** last document transaction | Ignored when focus is inside `<input>`, `<textarea>`, or `contentEditable`. |
| `Ctrl / ⌘ + Y` or `Ctrl / ⌘ + Shift + Z` | **Redo** last undone transaction | Ignored when focus is inside `<input>`, `<textarea>`, or `contentEditable`. |
| `Ctrl / ⌘ + A` | **Select All** visible objects on the active board | Active only when not in Presentation Mode, no modal is open, and focus is outside text inputs. |
| `Ctrl / ⌘ + O` | **Open Library** (Project Library in Geometry Studio; Deck Library in Lesson Deck Studio) | Ignored inside text inputs. |
| `Ctrl / ⌘ + N` | **Open Library / New** (contextually opens Project Library or Deck Library) | Ignored inside text inputs. *(Note: some browsers reserve `Ctrl/⌘ + N` for a new browser window; use the File menu as fallback.)* |
| `Delete` / `Backspace` | **Delete** selected object(s) (opens Cascade Delete confirmation when parents have dependents; protects locked objects in bulk delete) | Ignored inside text inputs. |
| `Enter` | **Finish Polygon** (when `polygon` tool is active), **Execute Command** (in Command Bar), or **Confirm** (in `ToolParameterDialog` / inline Label Editor) | Context-dependent. |
| `Escape` | **Ordered Dismissal & Cancel**: 1) Cancels active circle-radius segment picking; 2) Closes open modal, `ToolParameterDialog`, toolbar dropdown, or Context Menu; 3) Cancels any in-progress construction tool and switches to `Select / Move`; 4) Clears active selection if already in `Select / Move`. | Does not interfere with typing inside text inputs (except cancelling radius-picking mode or closing dialogs/popovers). Ignored for canvas actions in Presentation Mode. |

---

## 2. Canvas Mouse & Touch Gestures

| Gesture | Active Tool / Mode | Behavior |
| :--- | :--- | :--- |
| **Right-click anywhere on Canvas** | Any construction tool active (not `select`) | Immediately cancels staged points/previews/dialogs and switches to **Select / Move**, suppressing both Object Context Menu and Browser Context Menu so the next click can drag immediately. |
| **Right-click on an object** | `Select / Move` active (not Presentation Mode) | Opens **Object Context Menu** (or **Bulk Context Menu** if right-clicking an object that is part of a multi-selection). |
| **Right-click on empty Canvas** | `Select / Move` active | Retains native browser context menu behavior. |
| **Touch Long-Press (~520 ms) on object** | `Select / Move` active (not Presentation Mode) | Opens **Object Context Menu** (never triggers while a construction tool is active). |
| **`Ctrl / ⌘ + Click`** (Canvas or Explorer) | `Select / Move` | Toggles an object in/out of the current multi-selection. |
| **`Shift + Drag`** (Canvas) | `Select / Move` | Draws a **Marquee Selection** box selecting all enclosed visible objects. |
| **Drag Object Label** | `Select / Move` | Repositions the object's display label with custom offset (preserved in `.thaigeo`, `.thaigeodeck`, and exports). |

---

## 3. Classroom Presentation Mode Shortcuts (`DeckPresentationBar.tsx`)

| Shortcut | Action | Context |
| :--- | :--- | :--- |
| `ArrowRight` (`→`) | Next slide | Active when Lesson Deck Presentation Mode is open (ignored inside text inputs). |
| `ArrowLeft` (`←`) | Previous slide | Active when Lesson Deck Presentation Mode is open (ignored inside text inputs). |
