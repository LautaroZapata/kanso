# Contributing to Kanso / Contribuir a Kanso

[English](#english) · [Español](#español)

---

## English

Thanks for your interest in contributing to Kanso!

### Before you start

1. Fork the repository and create a branch from `main`.
2. Make sure you can run the app locally (`pnpm install && pnpm tauri dev`).
3. Read [docs/en/architecture.md](docs/en/architecture.md) to understand the IPC commands, SQLite schema, and windowing behavior.

### Making changes

- Keep changes focused and minimal.
- Follow existing UI and code conventions (Spanish UI strings, CSS custom properties for dark/light themes and pastel card accents, TypeScript strict mode).
- If you modify the SQLite schema in `src-tauri/src/db.rs`, make sure migrations are **idempotent** so existing user databases upgrade cleanly.
- Do not commit generated installers, `release/`, `dist/`, `node_modules/`, `src-tauri/target/`, or local `.db` files.

### Checks before opening a PR

```bash
# TypeScript + Vite build
pnpm build

# Rust database unit tests
cd src-tauri && cargo test
```

If your change affects the Tauri windowing, tray, or alert behavior on Windows, briefly describe how you verified it manually in the PR description.

### Reporting issues

Please include:
- Windows version (10/11) and Kanso version
- Steps to reproduce
- Expected vs. actual behavior
- Screenshots or console output if relevant

---

## Español

¡Gracias por interesarte en contribuir a Kanso!

### Antes de empezar

1. Hacé un fork del repositorio y creá una rama desde `main`.
2. Verificá que podés correr la app localmente (`pnpm install && pnpm tauri dev`).
3. Leé [docs/es/arquitectura.md](docs/es/arquitectura.md) para entender los comandos IPC, el esquema SQLite y el manejo de ventanas.

### Al hacer cambios

- Mantené los cambios acotados y simples.
- Seguí las convenciones actuales (textos de UI en español, variables CSS para temas oscuro/claro y colores pastel de tarjetas, TypeScript en modo estricto).
- Si modificás el esquema SQLite en `src-tauri/src/db.rs`, asegurate de que las migraciones sean **idempotentes** para no romper bases de datos existentes.
- No commitees instaladores generados, `release/`, `dist/`, `node_modules/`, `src-tauri/target/` ni archivos `.db` locales.

### Verificaciones antes de abrir un PR

```bash
# Chequeo de tipos + build de Vite
pnpm build

# Tests unitarios de la base de datos en Rust
cd src-tauri && cargo test
```

Si tu cambio afecta ventanas, bandeja del sistema o alertas en Windows, indicá brevemente cómo lo probaste manualmente en la descripción del PR.

### Reportar problemas

Incluí, en lo posible:
- Versión de Windows (10/11) y versión de Kanso
- Pasos para reproducir
- Comportamiento esperado vs. actual
- Capturas o logs si ayudan a diagnosticar
