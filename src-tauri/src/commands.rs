use crate::alerts;
use crate::db::{AppSettings, ArchivedCard, BoardState, Card, Column, Database};
use crate::tray::{sync_tray_autostart, sync_tray_pin, sync_tray_shortcut};
use crate::window::{
    apply_layout_resize, finish_hide_drawer, request_hide_drawer, show_drawer, toggle_drawer,
    DrawerController,
};
use tauri::{AppHandle, State};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[tauri::command]
pub fn get_board_state(db: State<'_, Database>) -> Result<BoardState, String> {
    db.get_board_state()
}

#[tauri::command]
pub fn create_card(
    app: AppHandle,
    db: State<'_, Database>,
    column_id: String,
    title: String,
    note: Option<String>,
    accent: Option<String>,
    priority: Option<String>,
    due_at: Option<i64>,
) -> Result<Card, String> {
    let card = db.create_card(
        &column_id,
        &title,
        note.as_deref().unwrap_or(""),
        accent,
        priority.as_deref(),
        due_at,
    )?;
    alerts::trigger_check(&app);
    Ok(card)
}

#[tauri::command]
pub fn update_card(
    app: AppHandle,
    db: State<'_, Database>,
    id: String,
    title: String,
    note: String,
    accent: Option<String>,
    priority: Option<String>,
    due_at: Option<i64>,
) -> Result<Card, String> {
    let card = db.update_card(&id, &title, &note, accent, priority.as_deref(), due_at)?;
    alerts::trigger_check(&app);
    Ok(card)
}

#[tauri::command]
pub fn get_card(db: State<'_, Database>, id: String) -> Result<Option<Card>, String> {
    db.get_card(&id)
}

#[tauri::command]
pub fn delete_card(app: AppHandle, db: State<'_, Database>, id: String) -> Result<(), String> {
    db.delete_card(&id)?;
    alerts::trigger_check(&app);
    Ok(())
}

#[tauri::command]
pub fn move_card(
    app: AppHandle,
    db: State<'_, Database>,
    card_id: String,
    target_column_id: String,
    target_index: usize,
) -> Result<(), String> {
    db.move_card(&card_id, &target_column_id, target_index)?;
    alerts::trigger_check(&app);
    Ok(())
}

#[tauri::command]
pub fn archive_card(
    app: AppHandle,
    db: State<'_, Database>,
    card_id: String,
) -> Result<ArchivedCard, String> {
    let archived = db.archive_card(&card_id)?;
    alerts::trigger_check(&app);
    Ok(archived)
}

#[tauri::command]
pub fn get_archived_cards(db: State<'_, Database>) -> Result<Vec<ArchivedCard>, String> {
    db.get_archived_cards()
}

#[tauri::command]
pub fn restore_archived_card(
    app: AppHandle,
    db: State<'_, Database>,
    id: String,
    target_column_id: Option<String>,
) -> Result<Card, String> {
    let card = db.restore_archived_card(&id, target_column_id.as_deref())?;
    alerts::trigger_check(&app);
    Ok(card)
}

#[tauri::command]
pub fn delete_archived_card(db: State<'_, Database>, id: String) -> Result<(), String> {
    db.delete_archived_card(&id)
}

#[tauri::command]
pub fn clear_archived_cards(db: State<'_, Database>) -> Result<usize, String> {
    db.clear_archived_cards()
}

#[tauri::command]
pub fn create_column(
    db: State<'_, Database>,
    title: String,
    color: Option<String>,
) -> Result<Column, String> {
    db.create_column(&title, color.as_deref().unwrap_or("slate"))
}

#[tauri::command]
pub fn update_column(
    db: State<'_, Database>,
    id: String,
    title: Option<String>,
    color: Option<String>,
    collapsed: Option<bool>,
) -> Result<Column, String> {
    db.update_column(&id, title, color, collapsed)
}

#[tauri::command]
pub fn delete_column(app: AppHandle, db: State<'_, Database>, id: String) -> Result<(), String> {
    db.delete_column(&id)?;
    alerts::trigger_check(&app);
    Ok(())
}

#[tauri::command]
pub fn clear_column_cards(
    app: AppHandle,
    db: State<'_, Database>,
    column_id: String,
) -> Result<usize, String> {
    let deleted = db.clear_column_cards(&column_id)?;
    alerts::trigger_check(&app);
    Ok(deleted)
}

#[tauri::command]
pub fn alert_dismiss(app: AppHandle, card_id: String) -> Result<(), String> {
    alerts::dismiss(&app, &card_id)
}

#[tauri::command]
pub fn alert_snooze(app: AppHandle, card_id: String, minutes: u32) -> Result<(), String> {
    alerts::snooze(&app, &card_id, minutes)
}

#[tauri::command]
pub fn alert_complete(app: AppHandle, card_id: String) -> Result<(), String> {
    alerts::complete(&app, &card_id)
}

#[tauri::command]
pub fn alert_open_board(app: AppHandle) {
    show_drawer(&app);
}

#[tauri::command]
pub fn set_theme(db: State<'_, Database>, theme: String) -> Result<AppSettings, String> {
    let clean = if theme == "light" { "light" } else { "dark" };
    db.set_raw_setting("theme", clean)?;
    db.get_settings()
}

#[tauri::command]
pub fn set_layout(
    app: AppHandle,
    db: State<'_, Database>,
    controller: State<'_, DrawerController>,
    layout: String,
) -> Result<AppSettings, String> {
    let clean = if layout == "wide" { "wide" } else { "compact" };
    db.set_raw_setting("layout", clean)?;
    controller.set_layout(clean);
    apply_layout_resize(&app);
    db.get_settings()
}

#[tauri::command]
pub fn set_pinned(
    app: AppHandle,
    db: State<'_, Database>,
    controller: State<'_, DrawerController>,
    pinned: bool,
) -> Result<AppSettings, String> {
    db.set_raw_setting("pinned", if pinned { "true" } else { "false" })?;
    controller.set_pinned(pinned);
    sync_tray_pin(&app, pinned);
    db.get_settings()
}

#[tauri::command]
pub fn set_hide_on_blur(
    db: State<'_, Database>,
    controller: State<'_, DrawerController>,
    hide_on_blur: bool,
) -> Result<AppSettings, String> {
    db.set_raw_setting("hide_on_blur", if hide_on_blur { "true" } else { "false" })?;
    controller.set_hide_on_blur(hide_on_blur);
    db.get_settings()
}

#[tauri::command]
pub fn set_global_shortcut(
    app: AppHandle,
    db: State<'_, Database>,
    controller: State<'_, DrawerController>,
    shortcut: String,
) -> Result<AppSettings, String> {
    let trimmed = shortcut.trim();
    let parsed_new: Shortcut = trimmed
        .parse()
        .map_err(|_| format!("Atajo inválido: '{trimmed}'. Ejemplo válido: Alt+K o Ctrl+Alt+K"))?;

    let previous = controller.get_shortcut();
    if previous.eq_ignore_ascii_case(trimmed) {
        return db.get_settings();
    }

    // Unregister previous shortcut if registered
    let _ = app.global_shortcut().unregister_all();

    // Attempt registering new shortcut
    if let Err(err) = app
        .global_shortcut()
        .on_shortcut(parsed_new, |app_handle, _, event| {
            if event.state == ShortcutState::Pressed {
                toggle_drawer(app_handle, false);
            }
        })
    {
        // Rollback to previous shortcut
        if let Ok(parsed_prev) = previous.parse::<Shortcut>() {
            let _ = app
                .global_shortcut()
                .on_shortcut(parsed_prev, |app_handle, _, event| {
                    if event.state == ShortcutState::Pressed {
                        toggle_drawer(app_handle, false);
                    }
                });
        }
        return Err(format!(
            "No se pudo registrar '{trimmed}' (puede estar ocupado por otra app): {err}"
        ));
    }

    db.set_raw_setting("shortcut", trimmed)?;
    controller.set_shortcut(trimmed);
    sync_tray_shortcut(&app, trimmed);
    db.get_settings()
}

#[tauri::command]
pub fn get_autostart_enabled(app: AppHandle) -> Result<bool, String> {
    app.autolaunch()
        .is_enabled()
        .map_err(|e| format!("No se pudo consultar el inicio automático: {e}"))
}

#[tauri::command]
pub fn set_autostart_enabled(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let res = if enabled {
        app.autolaunch().enable()
    } else {
        app.autolaunch().disable()
    };
    res.map_err(|e| format!("No se pudo modificar el inicio automático: {e}"))?;
    let current = app.autolaunch().is_enabled().unwrap_or(enabled);
    sync_tray_autostart(&app, current);
    Ok(current)
}

#[tauri::command]
pub fn get_drawer_visible(controller: State<'_, DrawerController>) -> bool {
    controller.is_visible()
}

#[tauri::command]
pub fn request_close_drawer(app: AppHandle) {
    request_hide_drawer(&app);
}

#[tauri::command]
pub fn complete_hide_drawer(app: AppHandle) {
    finish_hide_drawer(&app);
}
