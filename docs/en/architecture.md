# Kanso — Architecture & Development

[← Docs index](README.md) · [Arquitectura en español](../es/arquitectura.md)

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Desktop runtime | **Tauri 2** (Rust 2021 edition) |
| Tauri plugins | `global-shortcut`, `autostart`, `single-instance` |
| Storage | **SQLite** via `rusqlite` (`bundled`), WAL mode |
| Frontend | **React 19**, **TypeScript 5.8** (strict), **Vite 6** |
| Styling | **Tailwind CSS v4** (`@tailwindcss/vite`) + CSS custom properties |
| Drag & drop | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` |
| Icons & font | `lucide-react`, `@fontsource/inter` (locally bundled) |
| Packaging | NSIS per-user Windows installer (`currentUser`) |

---

## Project Structure

```text
kanso/
├── src/                        # React + TypeScript frontend
│   ├── main.tsx                # Window entry (routes main drawer vs alert-* windows)
│   ├── App.tsx                 # Drawer lifecycle, Tauri events, keyboard shortcuts, undo toast
│   ├── styles/index.css        # Dark/light CSS tokens, pastel card palettes, animations
│   ├── types/kanban.ts         # Shared domain types, priorities, accent colors
│   ├── lib/
│   │   ├── api.ts              # Typed wrapper over Tauri invoke() commands
│   │   ├── clipboard.ts        # Task content formatter + Clipboard API / fallback copy
│   │   └── time.ts             # Shared clock hook, relative/absolute ES date formatting
│   └── components/
│       ├── Header.tsx          # Brand, active count, layout/pin/theme/settings/history controls
│       ├── KanbanBoard.tsx     # DndContext, collision detection, drag/focus/edit orchestration
│       ├── KanbanColumn.tsx    # Column header, menu, add-task draft form, Hecho drop zone
│       ├── KanbanCard.tsx      # Card view/focus/edit modes, Priority*, CopyTaskButton, overlay
│       ├── Deadline.tsx        # DeadlineBadge, DeadlinePicker, presets
│       ├── WheelPicker.tsx     # Scroll/drag wheel picker for day/hour/minute
│       ├── ArchiveView.tsx     # Searchable day-grouped history view
│       ├── SettingsPopover.tsx # Shortcut recorder, behavior toggles, theme, DB path
│       └── AlertWindow.tsx     # Persistent overdue alert window UI + WebAudio chime
└── src-tauri/                  # Rust + Tauri backend
    ├── tauri.conf.json         # Window config, CSP, NSIS bundle settings
    ├── capabilities/default.json
    └── src/
        ├── main.rs             # Binary entry point
        ├── lib.rs              # Plugin setup, DB init, autostart, event handlers, command registration
        ├── db.rs               # SQLite schema, idempotent migrations, CRUD, unit tests
        ├── commands.rs         # Tauri IPC command handlers
        ├── window.rs           # DrawerController state machine, multi-monitor positioning
        ├── tray.rs             # System tray menu + live state sync
        └── alerts.rs           # Background deadline watcher + alert-* window lifecycle
```

---

## Window Architecture

- **`main` window:** Transparent, frameless, `alwaysOnTop`, `skipTaskbar`, hidden initially until opened.
  - Panel widths: **Compact** `430 px` (`+ 40 px` transparent gutter = `470 px` window), **Wide** `840 px` (`+ 40 px` = `880 px` window).
  - The gutter gives `28 px` on the left for the drop shadow and `12 px` padding on the right edge.
  - `DrawerController` tracks four phases (`Hidden`, `Opening`, `Visible`, `Closing`) and debounces spurious Windows focus-loss events within `220 ms` of opening.
  - Closing the window natively (`Alt + F4`) hides it to the tray instead of exiting.
- **`alert-<cardId>` windows:** Spawned dynamically (`400 × 216 px`, bottom-right stacked, max `4` visible) by `src-tauri/src/alerts.rs`.
  - Both `main` and `alert-*` load `index.html`; `src/main.tsx` inspects `getCurrentWebviewWindow().label` to mount `AlertWindow` when the label starts with `alert-`.
- **Single instance:** `tauri-plugin-single-instance` ensures launching Kanso a second time simply opens the existing drawer.

---

## Backend IPC Commands

All commands are defined in `src-tauri/src/commands.rs` and wrapped in `src/lib/api.ts`:

- **Board & cards:** `get_board_state`, `get_card`, `create_card`, `update_card`, `delete_card`, `move_card`
- **Archive:** `archive_card`, `get_archived_cards`, `restore_archived_card`, `delete_archived_card`, `clear_archived_cards`
- **Columns:** `create_column`, `update_column`, `delete_column`, `clear_column_cards`
- **Alerts:** `alert_dismiss`, `alert_snooze`, `alert_complete`, `alert_open_board`
- **Settings & autostart:** `set_theme`, `set_layout`, `set_pinned`, `set_hide_on_blur`, `set_global_shortcut`, `get_autostart_enabled`, `set_autostart_enabled`
- **Drawer lifecycle:** `get_drawer_visible`, `request_close_drawer`, `complete_hide_drawer`

Rust-to-frontend events:
- `drawer:open` / `drawer:close` — drive CSS slide animations before native hide
- `board:changed` — triggers board/history refresh after alert actions
- `settings:pinned` / `settings:autostart` — syncs UI when toggled from the tray menu

---

## SQLite Schema

Database file: `%APPDATA%\com.kanso.kanso\kanso.db` (WAL journal mode, `foreign_keys = ON`, `synchronous = NORMAL`).

| Table | Purpose |
| --- | --- |
| `columns` | `id`, `title`, `color`, `position`, `collapsed`, `is_done`, `created_at` |
| `cards` | `id`, `column_id` (FK cascade), `title`, `note`, `accent`, `priority`, `position`, `created_at`, `updated_at`, `due_at`, `alert_dismissed`, `snooze_until` |
| `archived_cards` | `id`, `title`, `note`, `accent`, `priority`, `created_at`, `updated_at`, `due_at`, `completed_at`, `column_id`, `column_title` |
| `settings` | Key/value pairs (`theme`, `shortcut`, `layout`, `pinned`, `hide_on_blur`, plus internal migration flags) |

Schema migrations in `Database::init_schema` are idempotent (`ensure_column` + `archive_migration_v1` flag), upgrading databases from older versions automatically.

---

## Security & Privacy Notes

- **CSP:** `default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:` — no external network requests, fonts are bundled locally via `@fontsource/inter`.
- **Capabilities:** Scoped to `main` and `alert-*` in `src-tauri/capabilities/default.json` with only window, event, `global-shortcut`, and `autostart` permissions.
- **No external services:** Everything stays on disk inside `%APPDATA%\com.kanso.kanso\kanso.db`.

---

## Local Development & Builds

```bash
# Install dependencies
pnpm install

# Start Vite + Tauri in dev mode
pnpm tauri dev

# Type-check & build frontend only
pnpm build

# Run Rust database unit tests
cd src-tauri && cargo test

# Build release executable (no installer)
pnpm tauri build --no-bundle

# Build NSIS Windows installer
pnpm tauri build
```

Generated installers appear under `src-tauri/target/release/bundle/nsis/`. Release artifacts and local databases are git-ignored.
