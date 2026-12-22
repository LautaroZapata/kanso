use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Column {
    pub id: String,
    pub title: String,
    pub color: String,
    pub position: i64,
    pub collapsed: bool,
    pub is_done: bool,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    pub id: String,
    pub column_id: String,
    pub title: String,
    pub note: String,
    pub accent: Option<String>,
    pub priority: String,
    pub position: i64,
    pub created_at: i64,
    pub updated_at: i64,
    pub due_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchivedCard {
    pub id: String,
    pub title: String,
    pub note: String,
    pub accent: Option<String>,
    pub priority: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub due_at: Option<i64>,
    pub completed_at: i64,
    pub column_id: Option<String>,
    pub column_title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,
    pub shortcut: String,
    pub layout: String,
    pub pinned: bool,
    pub hide_on_blur: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BoardState {
    pub columns: Vec<Column>,
    pub cards: Vec<Card>,
    pub archived_count: i64,
    pub settings: AppSettings,
    pub db_path: String,
}

pub struct Database {
    conn: Mutex<Connection>,
    path: PathBuf,
}

const CARD_COLS: &str =
    "id, column_id, title, note, accent, priority, position, created_at, updated_at, due_at";

const ARCHIVED_CARD_COLS: &str =
    "id, title, note, accent, priority, created_at, updated_at, due_at, completed_at, column_id, column_title";

fn row_to_card(row: &rusqlite::Row<'_>) -> rusqlite::Result<Card> {
    Ok(Card {
        id: row.get(0)?,
        column_id: row.get(1)?,
        title: row.get(2)?,
        note: row.get(3)?,
        accent: row.get(4)?,
        priority: row.get(5)?,
        position: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
        due_at: row.get(9)?,
    })
}

fn row_to_archived_card(row: &rusqlite::Row<'_>) -> rusqlite::Result<ArchivedCard> {
    Ok(ArchivedCard {
        id: row.get(0)?,
        title: row.get(1)?,
        note: row.get(2)?,
        accent: row.get(3)?,
        priority: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
        due_at: row.get(7)?,
        completed_at: row.get(8)?,
        column_id: row.get(9)?,
        column_title: row.get(10)?,
    })
}

fn ensure_column(conn: &Connection, table: &str, column: &str, ddl: &str) -> Result<(), String> {
    let exists = {
        let mut stmt = conn
            .prepare(&format!("PRAGMA table_info({table})"))
            .map_err(|e| format!("Error inspeccionando tabla {table}: {e}"))?;
        let cols = stmt
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(|e| format!("Error leyendo columnas de {table}: {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("Error leyendo columna table_info: {e}"))?;
        cols.iter().any(|c| c == column)
    };
    if !exists {
        conn.execute(
            &format!("ALTER TABLE {table} ADD COLUMN {column} {ddl}"),
            [],
        )
        .map_err(|e| format!("Error migrando columna {column}: {e}"))?;
    }
    Ok(())
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn normalize_priority(raw: Option<&str>) -> String {
    match raw.map(|s| s.trim().to_ascii_lowercase()).as_deref() {
        Some("low") => "low".to_string(),
        Some("medium") => "medium".to_string(),
        Some("high") => "high".to_string(),
        Some("urgent") => "urgent".to_string(),
        _ => "none".to_string(),
    }
}

impl Database {
    pub fn open(path: PathBuf) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("No se pudo crear el directorio de datos: {e}"))?;
        }
        let conn = Connection::open(&path)
            .map_err(|e| format!("No se pudo abrir la base de datos SQLite: {e}"))?;
        Self::init_schema(&conn, true)?;
        Ok(Self {
            conn: Mutex::new(conn),
            path,
        })
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory()
            .map_err(|e| format!("No se pudo abrir SQLite en memoria: {e}"))?;
        Self::init_schema(&conn, false)?;
        Ok(Self {
            conn: Mutex::new(conn),
            path: PathBuf::from(":memory:"),
        })
    }

    fn init_schema(conn: &Connection, enable_wal: bool) -> Result<(), String> {
        if enable_wal {
            conn.pragma_update(None, "journal_mode", "WAL")
                .map_err(|e| format!("Error configurando WAL: {e}"))?;
        }
        conn.pragma_update(None, "foreign_keys", "ON")
            .map_err(|e| format!("Error activando foreign_keys: {e}"))?;
        conn.pragma_update(None, "synchronous", "NORMAL")
            .map_err(|e| format!("Error configurando synchronous: {e}"))?;

        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS columns (
                id         TEXT PRIMARY KEY,
                title      TEXT NOT NULL,
                color      TEXT NOT NULL DEFAULT 'slate',
                position   INTEGER NOT NULL,
                collapsed  INTEGER NOT NULL DEFAULT 0,
                is_done    INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS cards (
                id         TEXT PRIMARY KEY,
                column_id  TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
                title      TEXT NOT NULL,
                note       TEXT NOT NULL DEFAULT '',
                accent     TEXT,
                priority   TEXT NOT NULL DEFAULT 'none',
                position   INTEGER NOT NULL,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                due_at          INTEGER,
                alert_dismissed INTEGER NOT NULL DEFAULT 0,
                snooze_until    INTEGER
            );

            CREATE TABLE IF NOT EXISTS archived_cards (
                id           TEXT PRIMARY KEY,
                title        TEXT NOT NULL,
                note         TEXT NOT NULL DEFAULT '',
                accent       TEXT,
                priority     TEXT NOT NULL DEFAULT 'none',
                created_at   INTEGER NOT NULL,
                updated_at   INTEGER NOT NULL,
                due_at       INTEGER,
                completed_at INTEGER NOT NULL,
                column_id    TEXT,
                column_title TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS settings (
                key   TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_cards_column_pos ON cards(column_id, position);
            CREATE INDEX IF NOT EXISTS idx_archived_cards_completed ON archived_cards(completed_at DESC);
            ",
        )
        .map_err(|e| format!("Error creando esquema SQLite: {e}"))?;

        // Idempotent migrations for databases created by older versions
        ensure_column(conn, "columns", "is_done", "INTEGER NOT NULL DEFAULT 0")?;
        ensure_column(conn, "cards", "priority", "TEXT NOT NULL DEFAULT 'none'")?;
        ensure_column(conn, "cards", "due_at", "INTEGER")?;
        ensure_column(
            conn,
            "cards",
            "alert_dismissed",
            "INTEGER NOT NULL DEFAULT 0",
        )?;
        ensure_column(conn, "cards", "snooze_until", "INTEGER")?;
        conn.execute_batch("CREATE INDEX IF NOT EXISTS idx_cards_due ON cards(due_at)")
            .map_err(|e| format!("Error creando índice due_at: {e}"))?;

        // Default settings (only inserted if absent)
        let defaults = [
            ("theme", "dark"),
            ("shortcut", "Alt+K"),
            ("layout", "compact"),
            ("pinned", "false"),
            ("hide_on_blur", "true"),
        ];
        for (k, v) in defaults {
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES (?1, ?2)",
                params![k, v],
            )
            .map_err(|e| format!("Error guardando configuración inicial: {e}"))?;
        }

        // Seed initial columns & welcome cards only if empty
        let col_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM columns", [], |row| row.get(0))
            .map_err(|e| format!("Error leyendo columnas: {e}"))?;

        if col_count == 0 {
            let ts = now_ms();
            let todo_id = Uuid::new_v4().to_string();
            let doing_id = Uuid::new_v4().to_string();
            let done_id = Uuid::new_v4().to_string();

            let seed_cols = [
                (&todo_id, "Por hacer", "slate", 0_i64, 0_i64),
                (&doing_id, "En curso", "indigo", 1_i64, 0_i64),
                (&done_id, "Hecho", "emerald", 2_i64, 1_i64),
            ];
            for (id, title, color, pos, is_done) in seed_cols {
                conn.execute(
                    "INSERT INTO columns (id, title, color, position, collapsed, is_done, created_at) VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6)",
                    params![id, title, color, pos, is_done, ts],
                )
                .map_err(|e| format!("Error creando columna inicial: {e}"))?;
            }

            let starter_cards = [
                (
                    Uuid::new_v4().to_string(),
                    &todo_id,
                    "Presioná Alt + K para mostrar u ocultar Kanso",
                    "Podés personalizar el atajo o activar el modo ancho desde el encabezado.",
                    Some("indigo"),
                    "medium",
                    0_i64,
                ),
                (
                    Uuid::new_v4().to_string(),
                    &doing_id,
                    "Arrastrá esta tarjeta o hacé clic para editarla",
                    "Tus cambios se guardan al instante en SQLite local.",
                    None,
                    "none",
                    0_i64,
                ),
            ];
            for (id, col_id, title, note, accent, priority, pos) in starter_cards {
                conn.execute(
                    "INSERT INTO cards (id, column_id, title, note, accent, priority, position, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)",
                    params![id, col_id, title, note, accent, priority, pos, ts],
                )
                .map_err(|e| format!("Error creando tarjeta inicial: {e}"))?;
            }

            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES ('archive_migration_v1', 'done')",
                [],
            )
            .map_err(|e| format!("Error registrando migración de archivo: {e}"))?;
        } else {
            // One-time migration for existing databases: identify the done column and archive any cards already in it.
            let migrated: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM settings WHERE key = 'archive_migration_v1'",
                    [],
                    |row| row.get(0),
                )
                .map_err(|e| format!("Error verificando migración de archivo: {e}"))?;

            if migrated == 0 {
                let has_done: i64 = conn
                    .query_row(
                        "SELECT COUNT(*) FROM columns WHERE is_done = 1",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(|e| format!("Error consultando columna completada: {e}"))?;

                if has_done == 0 {
                    let named_done: Option<String> = {
                        let mut stmt = conn
                            .prepare(
                                "SELECT id FROM columns
                                 WHERE LOWER(TRIM(title)) IN ('hecho', 'completado', 'completadas', 'completada', 'terminado', 'terminadas', 'done', 'completed')
                                 ORDER BY position DESC LIMIT 1",
                            )
                            .map_err(|e| format!("Error buscando columna completada: {e}"))?;
                        let mut rows = stmt
                            .query([])
                            .map_err(|e| format!("Error ejecutando búsqueda columna completada: {e}"))?;
                        match rows
                            .next()
                            .map_err(|e| format!("Error leyendo columna completada: {e}"))?
                        {
                            Some(r) => Some(r.get(0).map_err(|e| format!("Error id columna completada: {e}"))?),
                            None => None,
                        }
                    };

                    let target_done = match named_done {
                        Some(id) => Some(id),
                        None if col_count > 1 => {
                            let id: String = conn
                                .query_row(
                                    "SELECT id FROM columns ORDER BY position DESC LIMIT 1",
                                    [],
                                    |row| row.get(0),
                                )
                                .map_err(|e| format!("Error leyendo última columna: {e}"))?;
                            Some(id)
                        }
                        None => None,
                    };

                    if let Some(done_id) = target_done {
                        conn.execute(
                            "UPDATE columns SET is_done = 1 WHERE id = ?1",
                            params![done_id],
                        )
                        .map_err(|e| format!("Error marcando columna completada: {e}"))?;
                    }
                }

                // Move any cards currently sitting in done columns into archived_cards
                conn.execute_batch(
                    "
                    INSERT OR IGNORE INTO archived_cards
                        (id, title, note, accent, priority, created_at, updated_at, due_at, completed_at, column_id, column_title)
                    SELECT c.id, c.title, c.note, c.accent, c.priority, c.created_at, c.updated_at, c.due_at,
                           c.updated_at, c.column_id, col.title
                    FROM cards c
                    JOIN columns col ON col.id = c.column_id
                    WHERE col.is_done = 1;

                    DELETE FROM cards WHERE column_id IN (SELECT id FROM columns WHERE is_done = 1);
                    ",
                )
                .map_err(|e| format!("Error archivando tarjetas completadas existentes: {e}"))?;

                conn.execute(
                    "INSERT OR REPLACE INTO settings (key, value) VALUES ('archive_migration_v1', 'done')",
                    [],
                )
                .map_err(|e| format!("Error guardando estado de migración: {e}"))?;
            }
        }

        Ok(())
    }

    pub fn get_board_state(&self) -> Result<BoardState, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;

        let mut col_stmt = conn
            .prepare(
                "SELECT id, title, color, position, collapsed, is_done, created_at FROM columns ORDER BY position ASC",
            )
            .map_err(|e| format!("Error consultando columnas: {e}"))?;
        let columns = col_stmt
            .query_map([], |row| {
                Ok(Column {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    color: row.get(2)?,
                    position: row.get(3)?,
                    collapsed: row.get::<_, i64>(4)? != 0,
                    is_done: row.get::<_, i64>(5)? != 0,
                    created_at: row.get(6)?,
                })
            })
            .map_err(|e| format!("Error mapeando columnas: {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("Error leyendo filas de columnas: {e}"))?;

        let mut card_stmt = conn
            .prepare(&format!(
                "SELECT {CARD_COLS} FROM cards ORDER BY column_id ASC, position ASC"
            ))
            .map_err(|e| format!("Error consultando tarjetas: {e}"))?;
        let cards = card_stmt
            .query_map([], row_to_card)
            .map_err(|e| format!("Error mapeando tarjetas: {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("Error leyendo filas de tarjetas: {e}"))?;

        let archived_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM archived_cards", [], |row| row.get(0))
            .map_err(|e| format!("Error contando archivadas: {e}"))?;

        let settings = Self::read_settings_from_conn(&conn)?;

        Ok(BoardState {
            columns,
            cards,
            archived_count,
            settings,
            db_path: self.path.to_string_lossy().to_string(),
        })
    }

    fn read_settings_from_conn(conn: &Connection) -> Result<AppSettings, String> {
        let mut settings = AppSettings {
            theme: "dark".to_string(),
            shortcut: "Alt+K".to_string(),
            layout: "compact".to_string(),
            pinned: false,
            hide_on_blur: true,
        };

        let mut stmt = conn
            .prepare("SELECT key, value FROM settings")
            .map_err(|e| format!("Error leyendo settings: {e}"))?;
        let rows = stmt
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .map_err(|e| format!("Error iterando settings: {e}"))?;

        for row in rows {
            let (k, v) = row.map_err(|e| format!("Error leyendo fila setting: {e}"))?;
            match k.as_str() {
                "theme" => settings.theme = v,
                "shortcut" => settings.shortcut = v,
                "layout" => settings.layout = v,
                "pinned" => settings.pinned = v == "true",
                "hide_on_blur" => settings.hide_on_blur = v != "false",
                _ => {}
            }
        }
        Ok(settings)
    }

    pub fn get_settings(&self) -> Result<AppSettings, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        Self::read_settings_from_conn(&conn)
    }

    pub fn get_raw_setting(&self, key: &str) -> Result<Option<String>, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let mut stmt = conn
            .prepare("SELECT value FROM settings WHERE key = ?1")
            .map_err(|e| format!("Error consultando setting: {e}"))?;
        let mut rows = stmt
            .query(params![key])
            .map_err(|e| format!("Error ejecutando consulta setting: {e}"))?;
        if let Some(row) = rows
            .next()
            .map_err(|e| format!("Error leyendo fila setting: {e}"))?
        {
            let val: String = row
                .get(0)
                .map_err(|e| format!("Error valor setting: {e}"))?;
            Ok(Some(val))
        } else {
            Ok(None)
        }
    }

    pub fn set_raw_setting(&self, key: &str, value: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )
        .map_err(|e| format!("Error actualizando setting: {e}"))?;
        Ok(())
    }

    pub fn create_card(
        &self,
        column_id: &str,
        title: &str,
        note: &str,
        accent: Option<String>,
        priority: Option<&str>,
        due_at: Option<i64>,
    ) -> Result<Card, String> {
        let trimmed_title = title.trim();
        if trimmed_title.is_empty() {
            return Err("El título de la tarjeta no puede estar vacío".to_string());
        }
        let clean_accent = accent.and_then(|a| {
            let t = a.trim().to_string();
            if t.is_empty() {
                None
            } else {
                Some(t)
            }
        });
        let clean_priority = normalize_priority(priority);

        let mut conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("Error iniciando transacción: {e}"))?;

        let target_is_done: i64 = tx
            .query_row(
                "SELECT is_done FROM columns WHERE id = ?1",
                params![column_id],
                |row| row.get(0),
            )
            .map_err(|_| "La columna especificada no existe".to_string())?;
        if target_is_done != 0 {
            return Err("No se pueden crear tareas pendientes en la columna completada".to_string());
        }

        let next_pos: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM cards WHERE column_id = ?1",
                params![column_id],
                |row| row.get(0),
            )
            .map_err(|e| format!("Error calculando posición: {e}"))?;

        let id = Uuid::new_v4().to_string();
        let ts = now_ms();
        let trimmed_note = note.trim();

        tx.execute(
            "INSERT INTO cards (id, column_id, title, note, accent, priority, position, created_at, updated_at, due_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?9)",
            params![id, column_id, trimmed_title, trimmed_note, clean_accent, clean_priority, next_pos, ts, due_at],
        )
        .map_err(|e| format!("Error insertando tarjeta: {e}"))?;

        tx.commit()
            .map_err(|e| format!("Error confirmando transacción: {e}"))?;

        Ok(Card {
            id,
            column_id: column_id.to_string(),
            title: trimmed_title.to_string(),
            note: trimmed_note.to_string(),
            accent: clean_accent,
            priority: clean_priority,
            position: next_pos,
            created_at: ts,
            updated_at: ts,
            due_at,
        })
    }

    pub fn update_card(
        &self,
        id: &str,
        title: &str,
        note: &str,
        accent: Option<String>,
        priority: Option<&str>,
        due_at: Option<i64>,
    ) -> Result<Card, String> {
        let trimmed_title = title.trim();
        if trimmed_title.is_empty() {
            return Err("El título de la tarjeta no puede estar vacío".to_string());
        }
        let clean_accent = accent.and_then(|a| {
            let t = a.trim().to_string();
            if t.is_empty() {
                None
            } else {
                Some(t)
            }
        });
        let clean_priority = normalize_priority(priority);
        let trimmed_note = note.trim();
        let ts = now_ms();

        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let previous_due: Option<i64> = conn
            .query_row(
                "SELECT due_at FROM cards WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .map_err(|_| "Tarjeta no encontrada".to_string())?;

        conn.execute(
            "UPDATE cards SET title = ?1, note = ?2, accent = ?3, priority = ?4, updated_at = ?5, due_at = ?6 WHERE id = ?7",
            params![trimmed_title, trimmed_note, clean_accent, clean_priority, ts, due_at, id],
        )
        .map_err(|e| format!("Error actualizando tarjeta: {e}"))?;

        // A new deadline re-arms the alert
        if previous_due != due_at {
            conn.execute(
                "UPDATE cards SET alert_dismissed = 0, snooze_until = NULL WHERE id = ?1",
                params![id],
            )
            .map_err(|e| format!("Error reiniciando alerta: {e}"))?;
        }

        conn.query_row(
            &format!("SELECT {CARD_COLS} FROM cards WHERE id = ?1"),
            params![id],
            row_to_card,
        )
        .map_err(|e| format!("Error recuperando tarjeta actualizada: {e}"))
    }

    pub fn get_card(&self, id: &str) -> Result<Option<Card>, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let mut stmt = conn
            .prepare(&format!("SELECT {CARD_COLS} FROM cards WHERE id = ?1"))
            .map_err(|e| format!("Error consultando tarjeta: {e}"))?;
        let mut rows = stmt
            .query_map(params![id], row_to_card)
            .map_err(|e| format!("Error mapeando tarjeta: {e}"))?;
        rows.next()
            .transpose()
            .map_err(|e| format!("Error leyendo tarjeta: {e}"))
    }

    /// Returns the column marked as done/auto-archive, if present.
    #[allow(dead_code)]
    pub fn done_column_id(&self) -> Result<Option<String>, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        Self::done_column_id_conn(&conn)
    }

    #[allow(dead_code)]
    fn done_column_id_conn(conn: &Connection) -> Result<Option<String>, String> {
        let mut stmt = conn
            .prepare("SELECT id FROM columns WHERE is_done = 1 ORDER BY position DESC LIMIT 1")
            .map_err(|e| format!("Error leyendo columna completada: {e}"))?;
        let mut rows = stmt
            .query([])
            .map_err(|e| format!("Error consultando columna completada: {e}"))?;
        match rows
            .next()
            .map_err(|e| format!("Error fila columna completada: {e}"))?
        {
            Some(row) => Ok(Some(
                row.get(0)
                    .map_err(|e| format!("Error id columna completada: {e}"))?,
            )),
            None => Ok(None),
        }
    }

    /// Cards whose deadline has passed and whose alert must be on screen right now.
    pub fn due_alert_cards(&self, now: i64) -> Result<Vec<Card>, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let mut stmt = conn
            .prepare(
                "SELECT c.id, c.column_id, c.title, c.note, c.accent, c.priority,
                        c.position, c.created_at, c.updated_at, c.due_at
                 FROM cards c
                 JOIN columns col ON col.id = c.column_id
                 WHERE c.due_at IS NOT NULL AND c.due_at <= ?1
                   AND c.alert_dismissed = 0
                   AND (c.snooze_until IS NULL OR c.snooze_until <= ?1)
                   AND col.is_done = 0
                 ORDER BY c.due_at ASC",
            )
            .map_err(|e| format!("Error consultando vencimientos: {e}"))?;
        let rows = stmt
            .query_map(params![now], row_to_card)
            .map_err(|e| format!("Error mapeando vencimientos: {e}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("Error leyendo vencimientos: {e}"))
    }

    pub fn dismiss_alert(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        conn.execute(
            "UPDATE cards SET alert_dismissed = 1, snooze_until = NULL WHERE id = ?1",
            params![id],
        )
        .map_err(|e| format!("Error descartando alerta: {e}"))?;
        Ok(())
    }

    pub fn snooze_alert(&self, id: &str, until: i64) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        conn.execute(
            "UPDATE cards SET snooze_until = ?1 WHERE id = ?2",
            params![until, id],
        )
        .map_err(|e| format!("Error posponiendo alerta: {e}"))?;
        Ok(())
    }

    pub fn archive_card(&self, card_id: &str) -> Result<ArchivedCard, String> {
        let mut conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("Error iniciando transacción archive_card: {e}"))?;
        let archived = Self::archive_card_tx(&tx, card_id)?;
        tx.commit()
            .map_err(|e| format!("Error confirmando archivado: {e}"))?;
        Ok(archived)
    }

    fn archive_card_tx(
        tx: &rusqlite::Transaction<'_>,
        card_id: &str,
    ) -> Result<ArchivedCard, String> {
        let (card, column_title): (Card, String) = tx
            .query_row(
                "SELECT c.id, c.column_id, c.title, c.note, c.accent, c.priority,
                        c.position, c.created_at, c.updated_at, c.due_at, col.title
                 FROM cards c
                 JOIN columns col ON col.id = c.column_id
                 WHERE c.id = ?1",
                params![card_id],
                |row| Ok((row_to_card(row)?, row.get(10)?)),
            )
            .map_err(|_| "La tarjeta a archivar no existe".to_string())?;

        let ts = now_ms();
        let archived = ArchivedCard {
            id: card.id.clone(),
            title: card.title,
            note: card.note,
            accent: card.accent,
            priority: card.priority,
            created_at: card.created_at,
            updated_at: ts,
            due_at: card.due_at,
            completed_at: ts,
            column_id: Some(card.column_id.clone()),
            column_title,
        };

        tx.execute(
            "INSERT OR REPLACE INTO archived_cards
                (id, title, note, accent, priority, created_at, updated_at, due_at, completed_at, column_id, column_title)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                archived.id,
                archived.title,
                archived.note,
                archived.accent,
                archived.priority,
                archived.created_at,
                archived.updated_at,
                archived.due_at,
                archived.completed_at,
                archived.column_id,
                archived.column_title,
            ],
        )
        .map_err(|e| format!("Error archivando tarjeta: {e}"))?;

        tx.execute("DELETE FROM cards WHERE id = ?1", params![card_id])
            .map_err(|e| format!("Error removiendo tarjeta activa: {e}"))?;

        Self::reindex_column_tx(tx, &card.column_id)?;
        Ok(archived)
    }

    pub fn get_archived_cards(&self) -> Result<Vec<ArchivedCard>, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let mut stmt = conn
            .prepare(&format!(
                "SELECT {ARCHIVED_CARD_COLS} FROM archived_cards ORDER BY completed_at DESC, rowid DESC"
            ))
            .map_err(|e| format!("Error consultando historial: {e}"))?;
        let rows = stmt
            .query_map([], row_to_archived_card)
            .map_err(|e| format!("Error mapeando historial: {e}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("Error leyendo historial: {e}"))
    }

    pub fn restore_archived_card(
        &self,
        id: &str,
        target_column_id: Option<&str>,
    ) -> Result<Card, String> {
        let mut conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("Error iniciando transacción restore_archived_card: {e}"))?;

        let archived: ArchivedCard = tx
            .query_row(
                &format!("SELECT {ARCHIVED_CARD_COLS} FROM archived_cards WHERE id = ?1"),
                params![id],
                row_to_archived_card,
            )
            .map_err(|_| "La tarjeta archivada no existe".to_string())?;

        // Resolve destination active column: explicit target -> original column (if active) -> first active column -> any column
        let resolve_active = |candidate: Option<&str>| -> Result<Option<String>, String> {
            let Some(cid) = candidate else {
                return Ok(None);
            };
            let mut stmt = tx
                .prepare("SELECT id FROM columns WHERE id = ?1 AND is_done = 0")
                .map_err(|e| format!("Error verificando columna destino: {e}"))?;
            let mut rows = stmt
                .query(params![cid])
                .map_err(|e| format!("Error consultando columna destino: {e}"))?;
            match rows
                .next()
                .map_err(|e| format!("Error fila columna destino: {e}"))?
            {
                Some(r) => Ok(Some(r.get(0).map_err(|e| format!("Error id destino: {e}"))?)),
                None => Ok(None),
            }
        };

        let dest_col_id = if let Some(cid) = resolve_active(target_column_id)? {
            cid
        } else if let Some(cid) = resolve_active(archived.column_id.as_deref())? {
            cid
        } else {
            let mut stmt = tx
                .prepare("SELECT id FROM columns ORDER BY is_done ASC, position ASC LIMIT 1")
                .map_err(|e| format!("Error buscando columna para restaurar: {e}"))?;
            let mut rows = stmt
                .query([])
                .map_err(|e| format!("Error consultando columna para restaurar: {e}"))?;
            match rows
                .next()
                .map_err(|e| format!("Error fila columna para restaurar: {e}"))?
            {
                Some(r) => r
                    .get(0)
                    .map_err(|e| format!("Error id columna para restaurar: {e}"))?,
                None => {
                    return Err("No hay columnas disponibles para restaurar la tarjeta".to_string())
                }
            }
        };

        // Shift existing cards down so restored card appears cleanly at the top
        tx.execute(
            "UPDATE cards SET position = position + 1 WHERE column_id = ?1",
            params![dest_col_id],
        )
        .map_err(|e| format!("Error reindexando columna al restaurar: {e}"))?;

        let ts = now_ms();
        let alert_dismissed: i64 = match archived.due_at {
            Some(due) if due <= ts => 1,
            _ => 0,
        };

        tx.execute(
            "INSERT INTO cards (id, column_id, title, note, accent, priority, position, created_at, updated_at, due_at, alert_dismissed, snooze_until)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7, ?8, ?9, ?10, NULL)",
            params![
                archived.id,
                dest_col_id,
                archived.title,
                archived.note,
                archived.accent,
                archived.priority,
                archived.created_at,
                ts,
                archived.due_at,
                alert_dismissed,
            ],
        )
        .map_err(|e| format!("Error restaurando tarjeta: {e}"))?;

        tx.execute("DELETE FROM archived_cards WHERE id = ?1", params![id])
            .map_err(|e| format!("Error limpiando tarjeta restaurada del historial: {e}"))?;

        tx.commit()
            .map_err(|e| format!("Error confirmando restauración: {e}"))?;

        Ok(Card {
            id: archived.id,
            column_id: dest_col_id,
            title: archived.title,
            note: archived.note,
            accent: archived.accent,
            priority: archived.priority,
            position: 0,
            created_at: archived.created_at,
            updated_at: ts,
            due_at: archived.due_at,
        })
    }

    pub fn delete_archived_card(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        conn.execute("DELETE FROM archived_cards WHERE id = ?1", params![id])
            .map_err(|e| format!("Error eliminando del historial: {e}"))?;
        Ok(())
    }

    pub fn clear_archived_cards(&self) -> Result<usize, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let deleted = conn
            .execute("DELETE FROM archived_cards", [])
            .map_err(|e| format!("Error vaciando historial: {e}"))?;
        Ok(deleted)
    }

    pub fn delete_card(&self, id: &str) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("Error iniciando transacción: {e}"))?;

        let col_id: Option<String> = {
            let mut stmt = tx
                .prepare("SELECT column_id FROM cards WHERE id = ?1")
                .map_err(|e| format!("Error buscando tarjeta: {e}"))?;
            let mut rows = stmt
                .query(params![id])
                .map_err(|e| format!("Error consultando tarjeta: {e}"))?;
            match rows
                .next()
                .map_err(|e| format!("Error fila tarjeta: {e}"))?
            {
                Some(row) => Some(row.get(0).map_err(|e| format!("Error column_id: {e}"))?),
                None => None,
            }
        };

        let Some(column_id) = col_id else {
            return Ok(());
        };

        tx.execute("DELETE FROM cards WHERE id = ?1", params![id])
            .map_err(|e| format!("Error eliminando tarjeta: {e}"))?;

        Self::reindex_column_tx(&tx, &column_id)?;
        tx.commit()
            .map_err(|e| format!("Error confirmando eliminación: {e}"))?;
        Ok(())
    }

    pub fn move_card(
        &self,
        card_id: &str,
        target_column_id: &str,
        target_index: usize,
    ) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("Error iniciando transacción move_card: {e}"))?;

        let source_column_id: String = tx
            .query_row(
                "SELECT column_id FROM cards WHERE id = ?1",
                params![card_id],
                |row| row.get(0),
            )
            .map_err(|_| "La tarjeta a mover no existe".to_string())?;

        let target_is_done: i64 = tx
            .query_row(
                "SELECT is_done FROM columns WHERE id = ?1",
                params![target_column_id],
                |row| row.get(0),
            )
            .map_err(|_| "La columna destino no existe".to_string())?;

        // Moving any card into a done column automatically archives it
        if target_is_done != 0 {
            Self::archive_card_tx(&tx, card_id)?;
            tx.commit()
                .map_err(|e| format!("Error confirmando archivado en move_card: {e}"))?;
            return Ok(());
        }

        let ts = now_ms();

        if source_column_id == target_column_id {
            let mut ids = Self::load_column_card_ids_tx(&tx, &source_column_id)?;
            ids.retain(|id| id != card_id);
            let idx = target_index.min(ids.len());
            ids.insert(idx, card_id.to_string());

            for (pos, id) in ids.iter().enumerate() {
                tx.execute(
                    "UPDATE cards SET position = ?1 WHERE id = ?2",
                    params![pos as i64, id],
                )
                .map_err(|e| format!("Error reordenando tarjetas: {e}"))?;
            }
            tx.execute(
                "UPDATE cards SET updated_at = ?1 WHERE id = ?2",
                params![ts, card_id],
            )
            .map_err(|e| format!("Error actualizando timestamp: {e}"))?;
        } else {
            // Reindex source column without card_id
            let mut source_ids = Self::load_column_card_ids_tx(&tx, &source_column_id)?;
            source_ids.retain(|id| id != card_id);
            for (pos, id) in source_ids.iter().enumerate() {
                tx.execute(
                    "UPDATE cards SET position = ?1 WHERE id = ?2",
                    params![pos as i64, id],
                )
                .map_err(|e| format!("Error reindexando origen: {e}"))?;
            }

            // Insert card_id into target column at target_index
            let mut target_ids = Self::load_column_card_ids_tx(&tx, target_column_id)?;
            target_ids.retain(|id| id != card_id);
            let idx = target_index.min(target_ids.len());
            target_ids.insert(idx, card_id.to_string());

            tx.execute(
                "UPDATE cards SET column_id = ?1, updated_at = ?2 WHERE id = ?3",
                params![target_column_id, ts, card_id],
            )
            .map_err(|e| format!("Error cambiando columna de tarjeta: {e}"))?;

            for (pos, id) in target_ids.iter().enumerate() {
                tx.execute(
                    "UPDATE cards SET position = ?1 WHERE id = ?2",
                    params![pos as i64, id],
                )
                .map_err(|e| format!("Error reindexando destino: {e}"))?;
            }
        }

        tx.commit()
            .map_err(|e| format!("Error confirmando move_card: {e}"))?;
        Ok(())
    }

    pub fn create_column(&self, title: &str, color: &str) -> Result<Column, String> {
        let trimmed = title.trim();
        if trimmed.is_empty() {
            return Err("El nombre de la columna no puede estar vacío".to_string());
        }
        let clean_color = if color.trim().is_empty() {
            "slate"
        } else {
            color.trim()
        };

        let mut conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("Error iniciando transacción: {e}"))?;

        // Insert new active columns before any trailing done column so "Hecho" stays at the end
        let first_done_pos: Option<i64> = {
            let mut stmt = tx
                .prepare("SELECT position FROM columns WHERE is_done = 1 ORDER BY position ASC LIMIT 1")
                .map_err(|e| format!("Error consultando posición columna completada: {e}"))?;
            let mut rows = stmt
                .query([])
                .map_err(|e| format!("Error ejecutando consulta columna completada: {e}"))?;
            match rows
                .next()
                .map_err(|e| format!("Error fila columna completada: {e}"))?
            {
                Some(r) => Some(r.get(0).map_err(|e| format!("Error pos done: {e}"))?),
                None => None,
            }
        };

        let insert_pos: i64 = if let Some(done_pos) = first_done_pos {
            tx.execute(
                "UPDATE columns SET position = position + 1 WHERE position >= ?1",
                params![done_pos],
            )
            .map_err(|e| format!("Error desplazando columna completada: {e}"))?;
            done_pos
        } else {
            tx.query_row(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM columns",
                [],
                |row| row.get(0),
            )
            .map_err(|e| format!("Error calculando posición de columna: {e}"))?
        };

        let id = Uuid::new_v4().to_string();
        let ts = now_ms();

        tx.execute(
            "INSERT INTO columns (id, title, color, position, collapsed, is_done, created_at) VALUES (?1, ?2, ?3, ?4, 0, 0, ?5)",
            params![id, trimmed, clean_color, insert_pos, ts],
        )
        .map_err(|e| format!("Error creando columna: {e}"))?;

        tx.commit()
            .map_err(|e| format!("Error confirmando creación de columna: {e}"))?;

        Ok(Column {
            id,
            title: trimmed.to_string(),
            color: clean_color.to_string(),
            position: insert_pos,
            collapsed: false,
            is_done: false,
            created_at: ts,
        })
    }

    pub fn update_column(
        &self,
        id: &str,
        title: Option<String>,
        color: Option<String>,
        collapsed: Option<bool>,
    ) -> Result<Column, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let mut current = conn
            .query_row(
                "SELECT id, title, color, position, collapsed, is_done, created_at FROM columns WHERE id = ?1",
                params![id],
                |row| {
                    Ok(Column {
                        id: row.get(0)?,
                        title: row.get(1)?,
                        color: row.get(2)?,
                        position: row.get(3)?,
                        collapsed: row.get::<_, i64>(4)? != 0,
                        is_done: row.get::<_, i64>(5)? != 0,
                        created_at: row.get(6)?,
                    })
                },
            )
            .map_err(|_| "Columna no encontrada".to_string())?;

        if let Some(new_title) = title {
            let t = new_title.trim();
            if t.is_empty() {
                return Err("El nombre de la columna no puede estar vacío".to_string());
            }
            current.title = t.to_string();
        }
        if let Some(new_color) = color {
            let c = new_color.trim();
            if !c.is_empty() {
                current.color = c.to_string();
            }
        }
        if let Some(new_collapsed) = collapsed {
            current.collapsed = new_collapsed;
        }

        conn.execute(
            "UPDATE columns SET title = ?1, color = ?2, collapsed = ?3 WHERE id = ?4",
            params![
                current.title,
                current.color,
                if current.collapsed { 1_i64 } else { 0_i64 },
                id
            ],
        )
        .map_err(|e| format!("Error actualizando columna: {e}"))?;

        Ok(current)
    }

    pub fn delete_column(&self, id: &str) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let tx = conn
            .transaction()
            .map_err(|e| format!("Error iniciando transacción: {e}"))?;

        let count: i64 = tx
            .query_row("SELECT COUNT(*) FROM columns", [], |row| row.get(0))
            .map_err(|e| format!("Error contando columnas: {e}"))?;
        if count <= 1 {
            return Err("Debe quedar al menos una columna en el tablero".to_string());
        }

        let target_is_done: Option<i64> = {
            let mut stmt = tx
                .prepare("SELECT is_done FROM columns WHERE id = ?1")
                .map_err(|e| format!("Error consultando columna a eliminar: {e}"))?;
            let mut rows = stmt
                .query(params![id])
                .map_err(|e| format!("Error ejecutando consulta columna: {e}"))?;
            match rows
                .next()
                .map_err(|e| format!("Error leyendo columna a eliminar: {e}"))?
            {
                Some(r) => Some(r.get(0).map_err(|e| format!("Error is_done: {e}"))?),
                None => None,
            }
        };

        if target_is_done == Some(0) {
            let active_count: i64 = tx
                .query_row(
                    "SELECT COUNT(*) FROM columns WHERE is_done = 0",
                    [],
                    |row| row.get(0),
                )
                .map_err(|e| format!("Error contando columnas activas: {e}"))?;
            if active_count <= 1 {
                return Err("Debe quedar al menos una columna activa en el tablero".to_string());
            }
        }

        tx.execute("DELETE FROM columns WHERE id = ?1", params![id])
            .map_err(|e| format!("Error eliminando columna: {e}"))?;

        let remaining_ids: Vec<String> = {
            let mut stmt = tx
                .prepare("SELECT id FROM columns ORDER BY position ASC")
                .map_err(|e| format!("Error leyendo columnas restantes: {e}"))?;
            let rows = stmt
                .query_map([], |row| row.get(0))
                .map_err(|e| format!("Error mapeando columnas restantes: {e}"))?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| format!("Error recolectando columnas restantes: {e}"))?
        };

        for (pos, col_id) in remaining_ids.iter().enumerate() {
            tx.execute(
                "UPDATE columns SET position = ?1 WHERE id = ?2",
                params![pos as i64, col_id],
            )
            .map_err(|e| format!("Error reindexando columnas: {e}"))?;
        }

        tx.commit()
            .map_err(|e| format!("Error confirmando eliminación de columna: {e}"))?;
        Ok(())
    }

    pub fn clear_column_cards(&self, column_id: &str) -> Result<usize, String> {
        let conn = self.conn.lock().map_err(|_| "Error de bloqueo de DB")?;
        let deleted = conn
            .execute("DELETE FROM cards WHERE column_id = ?1", params![column_id])
            .map_err(|e| format!("Error limpiando tarjetas: {e}"))?;
        Ok(deleted)
    }

    fn load_column_card_ids_tx(
        tx: &rusqlite::Transaction<'_>,
        column_id: &str,
    ) -> Result<Vec<String>, String> {
        let mut stmt = tx
            .prepare("SELECT id FROM cards WHERE column_id = ?1 ORDER BY position ASC")
            .map_err(|e| format!("Error consultando orden de tarjetas: {e}"))?;
        let rows = stmt
            .query_map(params![column_id], |row| row.get(0))
            .map_err(|e| format!("Error mapeando orden de tarjetas: {e}"))?;
        rows.collect::<Result<Vec<String>, _>>()
            .map_err(|e| format!("Error recolectando IDs de tarjetas: {e}"))
    }

    fn reindex_column_tx(tx: &rusqlite::Transaction<'_>, column_id: &str) -> Result<(), String> {
        let ids = Self::load_column_card_ids_tx(tx, column_id)?;
        for (pos, id) in ids.iter().enumerate() {
            tx.execute(
                "UPDATE cards SET position = ?1 WHERE id = ?2",
                params![pos as i64, id],
            )
            .map_err(|e| format!("Error reindexando columna: {e}"))?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seeds_initial_columns_and_settings() {
        let db = Database::open_in_memory().unwrap();
        let state = db.get_board_state().unwrap();
        assert_eq!(state.columns.len(), 3);
        assert_eq!(state.columns[0].title, "Por hacer");
        assert!(!state.columns[0].is_done);
        assert_eq!(state.columns[1].title, "En curso");
        assert!(!state.columns[1].is_done);
        assert_eq!(state.columns[2].title, "Hecho");
        assert!(state.columns[2].is_done);
        assert_eq!(state.cards.len(), 2);
        assert_eq!(state.archived_count, 0);
        assert_eq!(state.settings.theme, "dark");
        assert_eq!(state.settings.shortcut, "Alt+K");
        assert_eq!(state.settings.layout, "compact");
        assert!(!state.settings.pinned);
        assert!(state.settings.hide_on_blur);
    }

    #[test]
    fn crud_and_move_cards_maintain_contiguous_positions() {
        let db = Database::open_in_memory().unwrap();
        let state = db.get_board_state().unwrap();
        let col0 = state.columns[0].id.clone();
        let col1 = state.columns[1].id.clone();

        db.clear_column_cards(&col0).unwrap();
        db.clear_column_cards(&col1).unwrap();
        let a = db
            .create_card(
                &col0,
                "Tarea A",
                "Nota A",
                Some("red".into()),
                Some("high"),
                None,
            )
            .unwrap();
        let b = db
            .create_card(&col0, "Tarea B", "", None, None, None)
            .unwrap();
        let c = db
            .create_card(
                &col0,
                "Tarea C",
                "",
                Some("emerald".into()),
                Some("urgent"),
                None,
            )
            .unwrap();

        assert_eq!((a.position, b.position, c.position), (0, 1, 2));
        assert_eq!(a.note, "Nota A");
        assert_eq!(a.priority, "high");
        assert_eq!(b.priority, "none");
        assert_eq!(c.priority, "urgent");

        // Reorder within same column: move C to index 0 -> [C, A, B]
        db.move_card(&c.id, &col0, 0).unwrap();
        let after_reorder: Vec<_> = db
            .get_board_state()
            .unwrap()
            .cards
            .into_iter()
            .filter(|card| card.column_id == col0)
            .collect();
        let titles: Vec<_> = after_reorder.iter().map(|x| x.title.as_str()).collect();
        let positions: Vec<_> = after_reorder.iter().map(|x| x.position).collect();
        assert_eq!(titles, vec!["Tarea C", "Tarea A", "Tarea B"]);
        assert_eq!(positions, vec![0, 1, 2]);

        // Move A across active columns into col1
        db.move_card(&a.id, &col1, 0).unwrap();
        let s2 = db.get_board_state().unwrap();
        let col0_cards: Vec<_> = s2.cards.iter().filter(|x| x.column_id == col0).collect();
        let col1_cards: Vec<_> = s2.cards.iter().filter(|x| x.column_id == col1).collect();
        assert_eq!(
            col0_cards
                .iter()
                .map(|x| (x.title.as_str(), x.position))
                .collect::<Vec<_>>(),
            vec![("Tarea C", 0), ("Tarea B", 1)]
        );
        assert_eq!(
            col1_cards
                .iter()
                .map(|x| (x.title.as_str(), x.position))
                .collect::<Vec<_>>(),
            vec![("Tarea A", 0)]
        );

        // Update and delete card
        let updated = db
            .update_card(
                &a.id,
                "Tarea A editada",
                "Nueva nota",
                None,
                Some("low"),
                None,
            )
            .unwrap();
        assert_eq!(updated.title, "Tarea A editada");
        assert_eq!(updated.note, "Nueva nota");
        assert_eq!(updated.accent, None);
        assert_eq!(updated.priority, "low");

        db.delete_card(&c.id).unwrap();
        let col0_final: Vec<_> = db
            .get_board_state()
            .unwrap()
            .cards
            .into_iter()
            .filter(|x| x.column_id == col0)
            .collect();
        assert_eq!(col0_final.len(), 1);
        assert_eq!(col0_final[0].title, "Tarea B");
        assert_eq!(col0_final[0].position, 0);
    }

    #[test]
    fn columns_crud_and_cascade_delete() {
        let db = Database::open_in_memory().unwrap();
        let col = db.create_column("Ideas", "amber").unwrap();
        // Inserted right before "Hecho" so the done column remains last
        assert_eq!(col.position, 2);
        assert!(!col.is_done);
        let state_after_add = db.get_board_state().unwrap();
        assert_eq!(state_after_add.columns[3].title, "Hecho");
        assert!(state_after_add.columns[3].is_done);

        let card = db
            .create_card(&col.id, "Probar Kanso", "", None, Some("medium"), None)
            .unwrap();
        let updated = db
            .update_column(&col.id, Some("Backlog".into()), None, Some(true))
            .unwrap();
        assert_eq!(updated.title, "Backlog");
        assert!(updated.collapsed);

        db.delete_column(&col.id).unwrap();
        let state = db.get_board_state().unwrap();
        assert_eq!(state.columns.len(), 3);
        assert!(!state.cards.iter().any(|c| c.id == card.id));
    }

    #[test]
    fn auto_archives_on_completion_and_supports_history_restore_and_cleanup() {
        let db = Database::open_in_memory().unwrap();
        let state = db.get_board_state().unwrap();
        let todo = state.columns[0].id.clone();
        let doing = state.columns[1].id.clone();
        let done = state.columns[2].id.clone();
        db.clear_column_cards(&todo).unwrap();
        db.clear_column_cards(&doing).unwrap();

        let c1 = db
            .create_card(&todo, "Enviar reporte", "Con métricas Q4", Some("indigo".into()), Some("high"), None)
            .unwrap();
        let c2 = db
            .create_card(&doing, "Revisar PR", "Detalles de auth", None, Some("medium"), None)
            .unwrap();

        // Moving into done column auto-archives and leaves done empty
        db.move_card(&c1.id, &done, 0).unwrap();
        let s1 = db.get_board_state().unwrap();
        assert!(s1.cards.iter().all(|c| c.column_id != done));
        assert!(!s1.cards.iter().any(|c| c.id == c1.id));
        assert_eq!(s1.archived_count, 1);

        // Archiving directly works too (and survives deleting its original column!)
        let archived_c2 = db.archive_card(&c2.id).unwrap();
        assert_eq!(archived_c2.title, "Revisar PR");
        assert_eq!(archived_c2.note, "Detalles de auth");
        assert_eq!(archived_c2.column_title, "En curso");

        let history = db.get_archived_cards().unwrap();
        assert_eq!(history.len(), 2);
        assert_eq!(history[0].id, c2.id);
        assert_eq!(history[1].id, c1.id);

        // Deleting "En curso" must NOT wipe archived history
        db.delete_column(&doing).unwrap();
        assert_eq!(db.get_archived_cards().unwrap().len(), 2);

        // Restoring c2 when "En curso" no longer exists falls back to first active column ("Por hacer")
        let restored_c2 = db.restore_archived_card(&c2.id, None).unwrap();
        assert_eq!(restored_c2.column_id, todo);
        assert_eq!(restored_c2.title, "Revisar PR");
        assert_eq!(restored_c2.note, "Detalles de auth");
        assert_eq!(restored_c2.position, 0);
        assert_eq!(db.get_board_state().unwrap().archived_count, 1);

        // Restoring c1 goes back to its original still-existing column ("Por hacer")
        let restored_c1 = db.restore_archived_card(&c1.id, None).unwrap();
        assert_eq!(restored_c1.column_id, todo);
        assert_eq!(restored_c1.position, 0);

        // Archive both again, then delete one and clear the rest
        db.archive_card(&restored_c1.id).unwrap();
        db.archive_card(&restored_c2.id).unwrap();
        db.delete_archived_card(&restored_c1.id).unwrap();
        assert_eq!(db.get_archived_cards().unwrap().len(), 1);

        let cleared = db.clear_archived_cards().unwrap();
        assert_eq!(cleared, 1);
        assert!(db.get_archived_cards().unwrap().is_empty());
    }

    #[test]
    fn migrates_legacy_database_without_priority_column() {
        let conn = Connection::open_in_memory().unwrap();
        // Simulate v0.1.0 schema prior to priority column
        conn.execute_batch(
            "
            CREATE TABLE columns (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                color TEXT NOT NULL DEFAULT 'slate',
                position INTEGER NOT NULL,
                collapsed INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL
            );
            CREATE TABLE cards (
                id TEXT PRIMARY KEY,
                column_id TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                note TEXT NOT NULL DEFAULT '',
                accent TEXT,
                position INTEGER NOT NULL,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );
            INSERT INTO columns VALUES ('c1', 'Por hacer', 'slate', 0, 0, 1000);
            INSERT INTO cards VALUES ('k1', 'c1', 'Tarea existente', 'Nota', NULL, 0, 1000, 1000);
            ",
        )
        .unwrap();

        Database::init_schema(&conn, false).unwrap();
        let db = Database {
            conn: Mutex::new(conn),
            path: PathBuf::from(":memory:"),
        };

        let state = db.get_board_state().unwrap();
        assert_eq!(state.cards.len(), 1);
        assert_eq!(state.cards[0].title, "Tarea existente");
        assert_eq!(state.cards[0].priority, "none");
        assert!(!state.columns[0].is_done);

        let updated = db
            .update_card("k1", "Tarea existente", "Nota", None, Some("urgent"), None)
            .unwrap();
        assert_eq!(updated.priority, "urgent");
    }

    #[test]
    fn migrates_v03_done_column_cards_into_archive() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "
            CREATE TABLE columns (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                color TEXT NOT NULL DEFAULT 'slate',
                position INTEGER NOT NULL,
                collapsed INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL
            );
            CREATE TABLE cards (
                id TEXT PRIMARY KEY,
                column_id TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                note TEXT NOT NULL DEFAULT '',
                accent TEXT,
                priority TEXT NOT NULL DEFAULT 'none',
                position INTEGER NOT NULL,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                due_at INTEGER,
                alert_dismissed INTEGER NOT NULL DEFAULT 0,
                snooze_until INTEGER
            );
            INSERT INTO columns VALUES ('todo', 'Por hacer', 'slate', 0, 0, 1000);
            INSERT INTO columns VALUES ('done', 'Hecho', 'emerald', 1, 0, 1000);
            INSERT INTO cards VALUES ('k_active', 'todo', 'Pendiente', 'Desc', NULL, 'none', 0, 1000, 1000, NULL, 0, NULL);
            INSERT INTO cards VALUES ('k_done', 'done', 'Ya terminada', 'Detalle', 'emerald', 'low', 0, 1000, 2500, NULL, 0, NULL);
            ",
        )
        .unwrap();

        Database::init_schema(&conn, false).unwrap();
        let db = Database {
            conn: Mutex::new(conn),
            path: PathBuf::from(":memory:"),
        };

        let state = db.get_board_state().unwrap();
        assert!(!state.columns[0].is_done);
        assert!(state.columns[1].is_done);
        assert_eq!(state.cards.len(), 1);
        assert_eq!(state.cards[0].id, "k_active");
        assert_eq!(state.archived_count, 1);

        let archived = db.get_archived_cards().unwrap();
        assert_eq!(archived.len(), 1);
        assert_eq!(archived[0].id, "k_done");
        assert_eq!(archived[0].title, "Ya terminada");
        assert_eq!(archived[0].note, "Detalle");
        assert_eq!(archived[0].completed_at, 2500);
    }

    #[test]
    fn prevents_deleting_last_active_or_only_column() {
        let db = Database::open_in_memory().unwrap();
        let state = db.get_board_state().unwrap();
        // Can delete one active column (leaving 1 active + 1 done)
        db.delete_column(&state.columns[0].id).unwrap();
        // Cannot delete the last remaining active column while done exists
        assert!(db.delete_column(&state.columns[1].id).is_err());
        // Can delete the done column (leaving 1 active)
        db.delete_column(&state.columns[2].id).unwrap();
        // Cannot delete the sole remaining column
        assert!(db.delete_column(&state.columns[1].id).is_err());
    }

    #[test]
    fn persists_custom_settings() {
        let db = Database::open_in_memory().unwrap();
        db.set_raw_setting("theme", "light").unwrap();
        db.set_raw_setting("layout", "wide").unwrap();
        db.set_raw_setting("pinned", "true").unwrap();
        db.set_raw_setting("shortcut", "Ctrl+Alt+K").unwrap();
        db.set_raw_setting("hide_on_blur", "false").unwrap();

        let s = db.get_settings().unwrap();
        assert_eq!(s.theme, "light");
        assert_eq!(s.layout, "wide");
        assert!(s.pinned);
        assert_eq!(s.shortcut, "Ctrl+Alt+K");
        assert!(!s.hide_on_blur);
    }

    #[test]
    fn deadline_alerts_lifecycle() {
        let db = Database::open_in_memory().unwrap();
        let state = db.get_board_state().unwrap();
        let todo = state.columns[0].id.clone();
        let done = state.columns[2].id.clone();

        let card = db
            .create_card(&todo, "Entregar informe", "", None, None, Some(1_000))
            .unwrap();
        db.create_card(&todo, "Más tarde", "", None, None, Some(10_000))
            .unwrap();

        assert!(db.due_alert_cards(999).unwrap().is_empty());
        let due = db.due_alert_cards(1_000).unwrap();
        assert_eq!(due.len(), 1);
        assert_eq!(due[0].id, card.id);

        // Snooze hides it until the snooze expires
        db.snooze_alert(&card.id, 5_000).unwrap();
        assert!(db.due_alert_cards(4_999).unwrap().is_empty());
        assert_eq!(db.due_alert_cards(5_000).unwrap().len(), 1);

        // Dismiss is permanent for this deadline
        db.dismiss_alert(&card.id).unwrap();
        assert!(db.due_alert_cards(9_000).unwrap().is_empty());

        // Changing the deadline re-arms it
        db.update_card(&card.id, "Entregar informe", "", None, None, Some(2_000))
            .unwrap();
        assert_eq!(db.due_alert_cards(9_000).unwrap().len(), 1);

        // Completing (moving to done -> auto-archived) stops alerting
        db.move_card(&card.id, &done, 0).unwrap();
        assert!(db.due_alert_cards(9_000).unwrap().is_empty());
        assert_eq!(db.due_alert_cards(10_000).unwrap().len(), 1);
        assert_eq!(db.get_board_state().unwrap().archived_count, 1);
    }
}
