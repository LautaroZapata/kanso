# Kanso

[English](README.md) · **Español** · [Docs (ES)](docs/es/README.md) · [Docs (EN)](docs/en/README.md)

Un panel Kanban de escritorio minimalista y no invasivo construido con **Tauri 2**, **React** y **SQLite**.  
Vive en la bandeja del sistema de Windows, se despliega desde el borde derecho con `Alt + K` y guarda todo localmente, sin cuentas ni nube.

> **Versión:** `0.4.0` · **Plataforma:** Windows 10/11 (64 bits) · **Idioma de la app:** Español · **Licencia:** [MIT](LICENSE)

---

## Características

- **Panel lateral instantáneo:** Mostralo u ocultalo desde cualquier lugar con `Alt + K` (personalizable). Se acopla al borde derecho del monitor donde está el cursor.
- **Dos modos de vista:** Alterná entre vista **Compacta** (`430 px`) y **Ancha** (`840 px` en múltiples columnas).
- **Arrastrar y soltar:** Mové tarjetas entre columnas, reordenalas o soltalas en **Hecho** para completarlas y archivarlas al instante.
- **Tarjetas completas:** Título, descripción multilínea opcional, 4 niveles de prioridad (`Baja`, `Media`, `Alta`, `Urgente`), 4 colores pastel y fecha límite opcional.
- **Copiado en un clic:** Al abrir la descripción de una tarea (en vista expandida, en edición o en el historial), podés copiar todo su contenido (`título` + `descripción`) al portapapeles.
- **Alertas persistentes de vencimiento:** Ventanas siempre visibles (hasta 4 simultáneas) con sonido breve, **Hecha**, **Posponer** (`10 min` / `1 h`) y **Cerrar**.
- **Archivado automático e historial:** Las tareas completadas pasan a un historial agrupado por día, con buscador, restauración y notificación para deshacer.
- **100% local:** Base de datos SQLite integrada en modo WAL (`%APPDATA%\com.kanso.kanso\kanso.db`). Sin telemetría, sin cuentas, sin conexión a servidores.
- **Integración con Windows:** Ícono en bandeja del sistema, inicio automático opcional con Windows (`--autostart`), opción de fijar en pantalla, ocultar al hacer clic afuera y tema oscuro/claro.

---

## Inicio rápido (Desarrollo)

### Requisitos previos

- **Node.js** 18+ y **pnpm**
- Toolchain de **Rust** (`stable`) y Cargo
- Requisitos de Tauri 2 en Windows: **Microsoft C++ Build Tools** y **WebView2** (preinstalado en Windows 11)

### Ejecutar en modo desarrollo

```bash
pnpm install
pnpm tauri dev
```

### Compilar

```bash
# Chequeo de tipos + build del frontend
pnpm build

# Ejecutable release sin instalador
pnpm tauri build --no-bundle

# Instalador NSIS completo para Windows (por usuario)
pnpm tauri build
```

### Ejecutar tests del backend

```bash
cd src-tauri
cargo test
```

---

## Atajos de teclado

| Atajo | Acción |
| --- | --- |
| `Alt + K` | Mostrar / ocultar el panel globalmente (configurable en Ajustes) |
| `N` | Crear una nueva tarea en la primera columna activa |
| `H` | Abrir / cerrar el historial de tareas completadas |
| `Esc` | Cerrar Ajustes, volver desde Historial u ocultar el panel |
| `Enter` / `Esc` | Sobre una tarjeta expandida: abrir edición / colapsar |
| `Enter` | En el campo de título: guardar tarea |
| `Ctrl + Enter` | En la descripción: guardar tarea |

---

## Documentación

- **Español:**
  - [Índice de documentación](docs/es/README.md)
  - [Guía de uso](docs/es/guia-de-uso.md) — instalación, flujo diario, alertas, historial, copiar tareas y ajustes
  - [Arquitectura y desarrollo](docs/es/arquitectura.md) — estructura del proyecto, comandos IPC, esquema SQLite y compilación
- **English:**
  - [Documentation index](docs/en/README.md)
  - [User guide](docs/en/user-guide.md) — installation, daily workflow, alerts, history, copy button, and settings
  - [Architecture & development](docs/en/architecture.md) — project structure, IPC commands, SQLite schema, and build guide

---

## Tecnologías

- **Runtime de escritorio:** [Tauri 2](https://tauri.app/) (Rust) con los plugins `global-shortcut`, `autostart` y `single-instance`
- **Frontend:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4
- **UI e interacciones:** `@dnd-kit/core`, `@dnd-kit/sortable`, `lucide-react`, `@fontsource/inter`
- **Base de datos:** SQLite vía `rusqlite` (integrado)

---

## Contribuir

Las contribuciones, reportes de bugs e ideas son bienvenidos. Revisá [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir un pull request.

## Licencia

Distribuido bajo la [Licencia MIT](LICENSE).
