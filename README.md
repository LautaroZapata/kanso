# Kanso

**English** · [Español](README.es.md) · [Docs (EN)](docs/en/README.md) · [Docs (ES)](docs/es/README.md)

A minimalist, non-intrusive desktop Kanban drawer built with **Tauri 2**, **React**, and **SQLite**.  
It lives in your Windows system tray, slides in from the right edge with `Alt + K`, and stores everything locally with zero accounts or cloud sync.

> **Version:** `0.4.0` · **Platform:** Windows 10/11 (64-bit) · **App UI language:** Spanish · **License:** [MIT](LICENSE)

---

## Features

- **Instant slide-over drawer:** Toggle with `Alt + K` (customizable) from anywhere. Docks to the right edge of the monitor under your cursor.
- **Two layouts:** Switch between **Compact** (`430 px`) and **Wide** (`840 px` multi-column) views.
- **Drag & drop:** Move cards between columns, reorder within a column, or drop onto **Hecho** to complete and archive immediately.
- **Rich task cards:** Title, optional multi-line description, 4 priority levels (`Baja`, `Media`, `Alta`, `Urgente`), 4 pastel card accents, and optional deadlines.
- **One-click copy:** Open any task description (or edit mode / archived task) and copy its full content (`title` + `description`) to the clipboard.
- **Persistent deadline alerts:** Always-on-top alert windows (up to 4 visible) with sound chime, **Mark done**, **Snooze** (`10 min` / `1 h`), and **Dismiss**.
- **Auto-archive & history:** Completed tasks move out of the board into a searchable, day-grouped history view with one-click restore and undo toast.
- **Local-first storage:** Embedded SQLite database in WAL mode (`%APPDATA%\com.kanso.kanso\kanso.db`). No telemetry, no accounts, no network calls.
- **Desktop integration:** System tray menu, optional launch on Windows startup (`--autostart`), pin-on-screen mode, auto-hide on blur, dark & light themes.

---

## Quick Start (Development)

### Prerequisites

- **Node.js** 18+ and **pnpm**
- **Rust** toolchain (`stable`) + Cargo
- Windows build prerequisites for Tauri 2: **Microsoft C++ Build Tools** and **WebView2** (preinstalled on Windows 11)

### Run locally

```bash
pnpm install
pnpm tauri dev
```

### Build

```bash
# Frontend type-check + bundle
pnpm build

# Release binary without installer
pnpm tauri build --no-bundle

# Full Windows NSIS installer (per-user)
pnpm tauri build
```

### Run backend tests

```bash
cd src-tauri
cargo test
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt + K` | Show / hide the drawer globally (configurable in Settings) |
| `N` | Create a new task in the first active column |
| `H` | Open / close the completed tasks history |
| `Esc` | Close Settings, return from History, or hide the drawer |
| `Enter` / `Esc` | On a focused card: open edit mode / collapse description |
| `Enter` | In title input: save task |
| `Ctrl + Enter` | In description textarea: save task |

---

## Documentation

- **English:**
  - [Documentation index](docs/en/README.md)
  - [User guide](docs/en/user-guide.md) — installation, daily workflow, alerts, history, copy button, and settings
  - [Architecture & development](docs/en/architecture.md) — project structure, IPC commands, SQLite schema, and build guide
- **Español:**
  - [Índice de documentación](docs/es/README.md)
  - [Guía de uso](docs/es/guia-de-uso.md) — instalación, flujo diario, alertas, historial, copiar tareas y ajustes
  - [Arquitectura y desarrollo](docs/es/arquitectura.md) — estructura del proyecto, comandos IPC, esquema SQLite y compilación

---

## Tech Stack

- **Desktop runtime:** [Tauri 2](https://tauri.app/) (Rust) with `global-shortcut`, `autostart`, and `single-instance` plugins
- **Frontend:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4
- **UI & interactions:** `@dnd-kit/core`, `@dnd-kit/sortable`, `lucide-react`, `@fontsource/inter`
- **Database:** SQLite via `rusqlite` (bundled)

---

## Contributing

Contributions, bug reports, and ideas are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Released under the [MIT License](LICENSE).
