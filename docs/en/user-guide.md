# Kanso — User Guide

[← Docs index](README.md) · [Guía en español](../es/guia-de-uso.md)

> **Note:** Kanso's interface is currently in Spanish. Button and column labels referenced below match the exact UI text.

---

## Installation (Windows)

1. Run the per-user NSIS installer (`Kanso_<version>_x64-setup.exe`) on Windows 10/11 (64-bit). No administrator rights are required.
2. Because releases are not yet commercially code-signed, Windows SmartScreen may show **"Windows protected your PC"**. Click **More info → Run anyway**.
3. On first non-debug launch, Kanso enables **Launch on Windows startup** (`--autostart`) automatically and sits quietly in the system tray.
4. To upgrade from an older version, install over the existing installation — your SQLite database is preserved and migrated automatically.
5. To uninstall, open **Windows Settings → Apps → Kanso → Uninstall**.

---

## Opening & Navigating the Drawer

- Press **`Alt + K`** globally (or left-click the Kanso tray icon) to slide the panel open or closed.
- The drawer always docks to the **right edge of the monitor currently containing your cursor**, spanning the full work area height.
- Right-click the tray icon to toggle visibility, pin/unpin the panel, toggle Windows startup, or quit Kanso completely.
- Two layout modes are available from the header:
  - **Compact (`430 px`):** Stacked collapsible columns for narrow side-by-side use.
  - **Wide (`840 px`):** Side-by-side multi-column Kanban view.

---

## Working with Columns & Tasks

### Columns

- Default starter columns: **Por hacer**, **En curso**, and **Hecho** (marked as the auto-archive done column).
- Add columns with the **+ Nueva columna** control.
- Double-click a column title to rename it.
- Open the column options menu (`⋯`) to pick a dot color, clear active cards, view history (on **Hecho**), or delete the column (at least one active column is always kept).

### Creating tasks

- Press **`N`** (opens creation in the first active column) or click **`+`** on any active column.
- Enter a title and optionally a multi-line description, priority, and deadline.
- Save with `Enter` in the title field or `Ctrl + Enter` in the description field. Press `Esc` to cancel.

### Viewing, editing & copying tasks

- **Single click** a card to expand its full description and show the action bar with **Copiar** and **Editar**.
- **Double click** a card to open edit mode (double-clicking the description focuses the textarea directly).
- In edit mode you can change:
  - Title & description
  - Priority: `Sin`, `Baja`, `Media`, `Alta`, `Urgente`
  - Optional deadline via the wheel date/time picker or quick presets (`+1 h`, `Hoy 18:00`, `Mañana 9:00`, `Lunes 9:00`)
  - Pastel card accent (`Sin color`, `Índigo`, `Verde`, `Ámbar`, `Rojo`)
  - Delete card
- **Copy task content:** Click **Copiar** in an expanded card, in the edit-mode header (copies the current draft), or in an expanded archived task. It copies:
  - `title` + blank line + `description` (or just `title` when there is no description).
  - The button briefly changes to **Copiado** as confirmation.

### Completing & archiving tasks

- You can complete a task in three ways:
  1. Click the **`✓`** quick-complete button when hovering or focusing a card.
  2. Drag and drop the card onto the **Hecho** column.
  3. Click **Hecha** inside a deadline alert window.
- Completed tasks are archived immediately and a temporary toast appears at the bottom with **Deshacer** (undo) and **Historial**.

---

## History (Archived Tasks)

- Press **`H`**, click the history icon in the header, or click **Ver historial** in the **Hecho** column.
- Archived tasks are grouped by completion day (**Hoy**, **Ayer**, or full date).
- Search by title, description, or original column name.
- Click an archived card with a description to expand it and access the **Copiar** button.
- Restore any task back to the board, delete individual entries, or clear the entire history.

---

## Deadlines & Persistent Alerts

- A background watcher checks active cards against the system clock every **2 seconds**.
- When a task's deadline passes, Kanso opens a persistent always-on-top alert window in the bottom-right corner (up to **4** visible simultaneously) and plays a short two-tone chime.
- Available actions in the alert window:
  - **Hecha:** Completes and archives the task.
  - **10 min / 1 h:** Snoozes the alert.
  - **Ver tablero:** Opens the main Kanso drawer.
  - **Close (`×` or `Alt + F4`):** Dismisses the alert for the current deadline.
- Changing a card's deadline automatically clears dismissal/snooze state and re-arms the alert.

---

## Settings & Local Data

Open **Ajustes** from the header sliders icon:

| Setting | Default | Description |
| --- | --- | --- |
| **Atajo global** | `Alt+K` | Global toggle shortcut (presets or custom key recording) |
| **Iniciar con Windows** | Enabled on first launch | Launches Kanso silently in the tray with `--autostart` |
| **Ocultar al hacer clic afuera** | Enabled | Auto-hides the drawer on blur unless pinned |
| **Apariencia** | Dark (`Oscuro`) | Switch between Dark and Light themes |
| **Fijar en pantalla** (header/tray) | Off | Keeps the drawer open even when clicking elsewhere |

All board data and settings are stored locally in:

```text
%APPDATA%\com.kanso.kanso\kanso.db
```

The Settings popover displays the exact database path on your machine.
