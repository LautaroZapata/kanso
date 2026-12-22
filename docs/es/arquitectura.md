# Kanso — Arquitectura y desarrollo

[← Índice de docs](README.md) · [Architecture (EN)](../en/architecture.md)

---

## Stack tecnológico

| Capa | Tecnología |
| --- | --- |
| Runtime de escritorio | **Tauri 2** (Rust edición 2021) |
| Plugins de Tauri | `global-shortcut`, `autostart`, `single-instance` |
| Almacenamiento | **SQLite** vía `rusqlite` (`bundled`), modo WAL |
| Frontend | **React 19**, **TypeScript 5.8** (strict), **Vite 6** |
| Estilos | **Tailwind CSS v4** (`@tailwindcss/vite`) + variables CSS |
| Drag & drop | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` |
| Íconos y fuente | `lucide-react`, `@fontsource/inter` (empaquetada localmente) |
| Empaquetado | Instalador NSIS para Windows por usuario (`currentUser`) |

---

## Estructura del proyecto

```text
kanso/
├── src/                        # Frontend React + TypeScript
│   ├── main.tsx                # Punto de entrada (enruta panel principal vs ventanas alert-*)
│   ├── App.tsx                 # Ciclo de vida del panel, eventos Tauri, atajos, toast undo
│   ├── styles/index.css        # Tokens CSS oscuro/claro, paletas pastel y animaciones
│   ├── types/kanban.ts         # Tipos compartidos, prioridades y colores de tarjeta
│   ├── lib/
│   │   ├── api.ts              # Wrapper tipado sobre invoke() de Tauri
│   │   ├── clipboard.ts        # Formateo de tarea + Clipboard API con fallback
│   │   └── time.ts             # Hook de reloj compartido y formato de fechas en español
│   └── components/
│       ├── Header.tsx          # Marca, contador activo, controles de vista/pin/tema/ajustes/historial
│       ├── KanbanBoard.tsx     # DndContext, colisiones, foco, edición y arrastre
│       ├── KanbanColumn.tsx    # Encabezado, menú, formulario de nueva tarea, zona Hecho
│       ├── KanbanCard.tsx      # Tarjeta en vista/foco/edición, Priority*, CopyTaskButton, overlay
│       ├── Deadline.tsx        # DeadlineBadge, DeadlinePicker y presets
│       ├── WheelPicker.tsx     # Selector tipo rueda para día/hora/minutos
│       ├── ArchiveView.tsx     # Vista de historial agrupada por día con buscador
│       ├── SettingsPopover.tsx # Grabador de atajo, toggles, tema y ruta de SQLite
│       └── AlertWindow.tsx     # UI de ventana de alerta vencida + aviso sonoro WebAudio
└── src-tauri/                  # Backend Rust + Tauri
    ├── tauri.conf.json         # Configuración de ventana, CSP y bundle NSIS
    ├── capabilities/default.json
    └── src/
        ├── main.rs             # Entrada del ejecutable
        ├── lib.rs              # Plugins, init de DB, autostart, eventos y registro de comandos
        ├── db.rs               # Esquema SQLite, migraciones idempotentes, CRUD y tests unitarios
        ├── commands.rs         # Comandos IPC de Tauri
        ├── window.rs           # Máquina de estados DrawerController y posicionamiento multimonitor
        ├── tray.rs             # Menú de bandeja del sistema y sincronización de estado
        └── alerts.rs           # Watcher de vencimientos y ciclo de vida de ventanas alert-*
```

---

## Arquitectura de ventanas

- **Ventana `main`:** Transparente, sin bordes, `alwaysOnTop`, `skipTaskbar`, oculta hasta que se abre.
  - Anchos del panel: **Compacta** `430 px` (`+ 40 px` de margen transparente = `470 px`), **Ancha** `840 px` (`+ 40 px` = `880 px`).
  - El margen deja `28 px` a la izquierda para la sombra y `12 px` a la derecha.
  - `DrawerController` maneja cuatro fases (`Hidden`, `Opening`, `Visible`, `Closing`) e ignora pérdidas de foco espurias de Windows dentro de los primeros `220 ms` al abrir.
  - Cerrar nativamente (`Alt + F4`) oculta el panel en la bandeja en lugar de cerrar el proceso.
- **Ventanas `alert-<cardId>`:** Se crean dinámicamente (`400 × 216 px`, apiladas abajo a la derecha, máximo `4` visibles) desde `src-tauri/src/alerts.rs`.
  - Tanto `main` como `alert-*` cargan `index.html`; `src/main.tsx` inspecciona `getCurrentWebviewWindow().label` y monta `AlertWindow` cuando el label empieza con `alert-`.
- **Instancia única:** `tauri-plugin-single-instance` hace que abrir Kanso una segunda vez simplemente muestre el panel ya existente.

---

## Comandos IPC del backend

Definidos en `src-tauri/src/commands.rs` y expuestos en `src/lib/api.ts`:

- **Tablero y tarjetas:** `get_board_state`, `get_card`, `create_card`, `update_card`, `delete_card`, `move_card`
- **Archivo:** `archive_card`, `get_archived_cards`, `restore_archived_card`, `delete_archived_card`, `clear_archived_cards`
- **Columnas:** `create_column`, `update_column`, `delete_column`, `clear_column_cards`
- **Alertas:** `alert_dismiss`, `alert_snooze`, `alert_complete`, `alert_open_board`
- **Ajustes e inicio automático:** `set_theme`, `set_layout`, `set_pinned`, `set_hide_on_blur`, `set_global_shortcut`, `get_autostart_enabled`, `set_autostart_enabled`
- **Ciclo de vida del panel:** `get_drawer_visible`, `request_close_drawer`, `complete_hide_drawer`

Eventos de Rust hacia el frontend:
- `drawer:open` / `drawer:close` — disparan la animación CSS antes de ocultar la ventana nativa
- `board:changed` — refresca tablero e historial tras acciones desde alertas
- `settings:pinned` / `settings:autostart` — sincroniza la UI al cambiar opciones desde la bandeja

---

## Esquema SQLite

Ubicación: `%APPDATA%\com.kanso.kanso\kanso.db` (modo `WAL`, `foreign_keys = ON`, `synchronous = NORMAL`).

| Tabla | Propósito |
| --- | --- |
| `columns` | `id`, `title`, `color`, `position`, `collapsed`, `is_done`, `created_at` |
| `cards` | `id`, `column_id` (FK cascade), `title`, `note`, `accent`, `priority`, `position`, `created_at`, `updated_at`, `due_at`, `alert_dismissed`, `snooze_until` |
| `archived_cards` | `id`, `title`, `note`, `accent`, `priority`, `created_at`, `updated_at`, `due_at`, `completed_at`, `column_id`, `column_title` |
| `settings` | Pares clave/valor (`theme`, `shortcut`, `layout`, `pinned`, `hide_on_blur` y marcas internas de migración) |

Las migraciones en `Database::init_schema` son idempotentes (`ensure_column` + flag `archive_migration_v1`), por lo que bases de versiones anteriores se actualizan sin perder datos.

---

## Seguridad y privacidad

- **CSP:** `default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:` — sin llamadas externas; la tipografía Inter está empaquetada localmente con `@fontsource/inter`.
- **Capabilities:** Limitadas a `main` y `alert-*` en `src-tauri/capabilities/default.json` con los permisos mínimos de ventana, eventos, `global-shortcut` y `autostart`.
- **Sin servicios externos:** Todo queda guardado en el disco local en `%APPDATA%\com.kanso.kanso\kanso.db`.

---

## Desarrollo local y compilación

```bash
# Instalar dependencias
pnpm install

# Ejecutar Vite + Tauri en modo desarrollo
pnpm tauri dev

# Chequear tipos y compilar solo el frontend
pnpm build

# Ejecutar tests unitarios de SQLite en Rust
cd src-tauri && cargo test

# Compilar ejecutable release sin instalador
pnpm tauri build --no-bundle

# Compilar instalador NSIS para Windows
pnpm tauri build
```

Los instaladores generados se guardan en `src-tauri/target/release/bundle/nsis/`. Tanto los binarios como las bases locales están ignorados en `.gitignore`.
