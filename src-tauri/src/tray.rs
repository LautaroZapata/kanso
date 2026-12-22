use crate::db::Database;
use crate::window::{show_drawer, toggle_drawer, DrawerController};
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Wry};
use tauri_plugin_autostart::ManagerExt;

pub struct TrayHandles {
    pub toggle_item: MenuItem<Wry>,
    pub pin_item: CheckMenuItem<Wry>,
    pub autostart_item: CheckMenuItem<Wry>,
}

pub fn setup_tray(app: &AppHandle) -> Result<(), String> {
    let controller = app.state::<DrawerController>();
    let shortcut = controller.get_shortcut();
    let pinned = controller.is_pinned();
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);

    let toggle_label = format!("Mostrar / Ocultar ({shortcut})");
    let toggle_item = MenuItem::with_id(app, "tray_toggle", toggle_label, true, None::<&str>)
        .map_err(|e| format!("Error creando item toggle tray: {e}"))?;

    let pin_item = CheckMenuItem::with_id(
        app,
        "tray_pin",
        "Fijar en pantalla",
        true,
        pinned,
        None::<&str>,
    )
    .map_err(|e| format!("Error creando item pin tray: {e}"))?;

    let autostart_item = CheckMenuItem::with_id(
        app,
        "tray_autostart",
        "Iniciar con Windows",
        true,
        autostart_enabled,
        None::<&str>,
    )
    .map_err(|e| format!("Error creando item autostart tray: {e}"))?;

    let separator = PredefinedMenuItem::separator(app)
        .map_err(|e| format!("Error creando separador tray: {e}"))?;

    let quit_item = MenuItem::with_id(app, "tray_quit", "Salir de Kanso", true, None::<&str>)
        .map_err(|e| format!("Error creando item salir tray: {e}"))?;

    let menu = Menu::with_items(
        app,
        &[
            &toggle_item,
            &pin_item,
            &autostart_item,
            &separator,
            &quit_item,
        ],
    )
    .map_err(|e| format!("Error armando menú tray: {e}"))?;

    app.manage(TrayHandles {
        toggle_item,
        pin_item,
        autostart_item,
    });

    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or_else(|| "No se encontró el ícono por defecto".to_string())?;

    TrayIconBuilder::with_id("kanso-tray")
        .icon(icon)
        .tooltip(format!("Kanso — Kanban rápido ({shortcut})"))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_drawer(tray.app_handle(), true);
            }
        })
        .on_menu_event(|app, event| match event.id.as_ref() {
            "tray_toggle" => {
                toggle_drawer(app, false);
            }
            "tray_pin" => {
                let controller = app.state::<DrawerController>();
                let next = !controller.is_pinned();
                controller.set_pinned(next);
                let db = app.state::<Database>();
                let _ = db.set_raw_setting("pinned", if next { "true" } else { "false" });
                if let Some(handles) = app.try_state::<TrayHandles>() {
                    let _ = handles.pin_item.set_checked(next);
                }
                let _ = app.emit("settings:pinned", next);
                if next {
                    show_drawer(app);
                }
            }
            "tray_autostart" => {
                let currently = app.autolaunch().is_enabled().unwrap_or(false);
                let next = !currently;
                let res = if next {
                    app.autolaunch().enable()
                } else {
                    app.autolaunch().disable()
                };
                if res.is_ok() {
                    if let Some(handles) = app.try_state::<TrayHandles>() {
                        let _ = handles.autostart_item.set_checked(next);
                    }
                    let _ = app.emit("settings:autostart", next);
                }
            }
            "tray_quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .build(app)
        .map_err(|e| format!("Error inicializando System Tray: {e}"))?;

    Ok(())
}

pub fn sync_tray_pin(app: &AppHandle, pinned: bool) {
    if let Some(handles) = app.try_state::<TrayHandles>() {
        let _ = handles.pin_item.set_checked(pinned);
    }
}

pub fn sync_tray_autostart(app: &AppHandle, enabled: bool) {
    if let Some(handles) = app.try_state::<TrayHandles>() {
        let _ = handles.autostart_item.set_checked(enabled);
    }
}

pub fn sync_tray_shortcut(app: &AppHandle, shortcut: &str) {
    if let Some(handles) = app.try_state::<TrayHandles>() {
        let _ = handles
            .toggle_item
            .set_text(format!("Mostrar / Ocultar ({shortcut})"));
    }
    if let Some(tray) = app.tray_by_id("kanso-tray") {
        let _ = tray.set_tooltip(Some(format!("Kanso — Kanban rápido ({shortcut})")));
    }
}
