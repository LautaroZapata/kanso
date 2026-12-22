mod alerts;
mod commands;
mod db;
mod tray;
mod window;

use crate::alerts::AlertState;
use crate::db::Database;
use crate::tray::setup_tray;
use crate::window::{
    position_drawer_right_edge, request_hide_drawer, show_drawer, toggle_drawer, DrawerController,
};
use tauri::{Manager, WindowEvent};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let launched_from_autostart = std::env::args().any(|arg| arg == "--autostart");

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_drawer(app);
        }))
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .args(["--autostart"])
                .app_name("Kanso")
                .build(),
        )
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(move |app| {
            let app_handle = app.handle();

            // 1. Open local SQLite database inside %APPDATA%\com.kanso.kanso\kanso.db
            let data_dir = app_handle
                .path()
                .app_data_dir()
                .map_err(|e| format!("No se pudo resolver app_data_dir: {e}"))?;
            let db_path = data_dir.join("kanso.db");
            let database = Database::open(db_path)?;
            let settings = database.get_settings()?;

            // 2. Enable Windows autostart automatically on first non-debug launch (once)
            if !cfg!(debug_assertions) {
                let initialized = database
                    .get_raw_setting("autostart_initialized")
                    .ok()
                    .flatten()
                    .is_some();
                if !initialized {
                    let _ = app_handle.autolaunch().enable();
                    let _ = database.set_raw_setting("autostart_initialized", "true");
                }
            }

            // 3. Manage state
            let controller = DrawerController::new(
                settings.layout.clone(),
                settings.pinned,
                settings.hide_on_blur,
                settings.shortcut.clone(),
            );
            app.manage(database);
            app.manage(controller);
            app.manage(AlertState::default());

            // 4. Register global shortcut (default: Alt+K)
            let shortcut_str = settings.shortcut.clone();
            if let Ok(parsed) = shortcut_str.parse::<Shortcut>() {
                let _ =
                    app_handle
                        .global_shortcut()
                        .on_shortcut(parsed, |handle, _shortcut, event| {
                            if event.state == ShortcutState::Pressed {
                                toggle_drawer(handle, false);
                            }
                        });
            }

            // 5. Setup System Tray
            setup_tray(app_handle)?;

            // 6. Position window cleanly on right edge
            if let Some(main_win) = app.get_webview_window("main") {
                position_drawer_right_edge(app_handle, &main_win);
            }

            // 7. On manual launch, open smoothly; on Windows startup (--autostart), stay silent in tray
            if !launched_from_autostart {
                show_drawer(app_handle);
            }

            // 8. Watch deadlines against the system clock
            alerts::start_watcher(app_handle.clone());

            Ok(())
        })
        .on_window_event(|window, event| {
            if let Some(card_id) = alerts::card_id_from_label(window.label()) {
                match event {
                    WindowEvent::CloseRequested { .. } => {
                        alerts::on_native_close(window.app_handle(), card_id)
                    }
                    WindowEvent::Destroyed => alerts::on_destroyed(window.app_handle(), card_id),
                    _ => {}
                }
                return;
            }
            match event {
                WindowEvent::Focused(false) => {
                    let app = window.app_handle();
                    if let Some(controller) = app.try_state::<DrawerController>() {
                        if controller.should_hide_on_blur() {
                            request_hide_drawer(app);
                        }
                    }
                }
                WindowEvent::CloseRequested { api, .. } => {
                    // Keep Kanso alive in tray instead of terminating when Alt+F4 / close is triggered
                    api.prevent_close();
                    request_hide_drawer(window.app_handle());
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_board_state,
            commands::create_card,
            commands::update_card,
            commands::get_card,
            commands::delete_card,
            commands::move_card,
            commands::archive_card,
            commands::get_archived_cards,
            commands::restore_archived_card,
            commands::delete_archived_card,
            commands::clear_archived_cards,
            commands::create_column,
            commands::update_column,
            commands::delete_column,
            commands::clear_column_cards,
            commands::set_theme,
            commands::set_layout,
            commands::set_pinned,
            commands::set_hide_on_blur,
            commands::set_global_shortcut,
            commands::get_autostart_enabled,
            commands::set_autostart_enabled,
            commands::get_drawer_visible,
            commands::request_close_drawer,
            commands::complete_hide_drawer,
            commands::alert_dismiss,
            commands::alert_snooze,
            commands::alert_complete,
            commands::alert_open_board,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Kanso");
}
