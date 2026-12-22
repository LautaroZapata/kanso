//! Deadline watcher: compares card deadlines against the system clock and keeps
//! a persistent, always-on-top alert window open for every overdue card until
//! the user dismisses it, snoozes it, or completes the task.

use crate::db::{now_ms, Card, Database};
use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, UserAttentionType, WebviewUrl, WebviewWindowBuilder};

pub const ALERT_PREFIX: &str = "alert-";
const TICK: Duration = Duration::from_secs(2);
const MAX_VISIBLE: usize = 4;
const ALERT_W: f64 = 400.0;
const ALERT_H: f64 = 216.0;
const EDGE_MARGIN: f64 = 8.0;

/// Serialises checks and remembers which vertical slot each alert occupies.
#[derive(Default)]
pub struct AlertState {
    slots: Mutex<HashMap<String, usize>>,
}

pub fn alert_label(card_id: &str) -> String {
    format!("{ALERT_PREFIX}{card_id}")
}

pub fn card_id_from_label(label: &str) -> Option<&str> {
    label.strip_prefix(ALERT_PREFIX)
}

pub fn start_watcher(app: AppHandle) {
    std::thread::spawn(move || loop {
        check_alerts(&app);
        std::thread::sleep(TICK);
    });
}

/// Run a check off the calling thread (window creation from the main thread
/// inside a sync command would deadlock on Windows).
pub fn trigger_check(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || check_alerts(&app));
}

pub fn check_alerts(app: &AppHandle) {
    let (Some(state), Some(db)) = (app.try_state::<AlertState>(), app.try_state::<Database>())
    else {
        return;
    };
    let Ok(mut slots) = state.slots.lock() else {
        return;
    };

    let due = match db.due_alert_cards(now_ms()) {
        Ok(cards) => cards,
        Err(err) => {
            eprintln!("[kanso] error consultando vencimientos: {err}");
            return;
        }
    };
    let due_ids: HashSet<&str> = due.iter().map(|c| c.id.as_str()).collect();

    // Close alerts whose card was completed, deleted, rescheduled or dismissed elsewhere
    for (label, window) in app.webview_windows() {
        if let Some(card_id) = card_id_from_label(&label) {
            if !due_ids.contains(card_id) {
                let _ = window.destroy();
                slots.remove(card_id);
            }
        }
    }
    slots.retain(|id, _| app.get_webview_window(&alert_label(id)).is_some());

    for card in &due {
        if slots.len() >= MAX_VISIBLE {
            break;
        }
        if slots.contains_key(&card.id) {
            continue;
        }
        let slot = (0..MAX_VISIBLE)
            .find(|s| !slots.values().any(|used| used == s))
            .unwrap_or(0);
        match open_alert_window(app, card, slot) {
            Ok(()) => {
                slots.insert(card.id.clone(), slot);
            }
            Err(err) => eprintln!("[kanso] no se pudo abrir la alerta: {err}"),
        }
    }
}

fn open_alert_window(app: &AppHandle, card: &Card, slot: usize) -> Result<(), String> {
    let label = alert_label(&card.id);
    if app.get_webview_window(&label).is_some() {
        return Ok(());
    }

    let (x, y) = app
        .primary_monitor()
        .ok()
        .flatten()
        .map(|m| {
            let scale = m.scale_factor();
            let wa = m.work_area();
            let left = wa.position.x as f64 / scale;
            let top = wa.position.y as f64 / scale;
            let right = left + wa.size.width as f64 / scale;
            let bottom = top + wa.size.height as f64 / scale;
            (
                right - ALERT_W - EDGE_MARGIN,
                (bottom - EDGE_MARGIN - ALERT_H * (slot as f64 + 1.0)).max(top),
            )
        })
        .unwrap_or((80.0, 80.0 + ALERT_H * slot as f64));

    let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::App("index.html".into()))
        .title(format!("Kanso · Venció: {}", card.title))
        .inner_size(ALERT_W, ALERT_H)
        .position(x, y)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .skip_taskbar(false)
        .focused(false)
        .build()
        .map_err(|e| e.to_string())?;

    let _ = window.request_user_attention(Some(UserAttentionType::Critical));
    Ok(())
}

fn close_alert_window(app: &AppHandle, card_id: &str) {
    if let Some(window) = app.get_webview_window(&alert_label(card_id)) {
        // destroy() skips CloseRequested, so it is not treated as a user dismissal
        let _ = window.destroy();
    }
    release_slot(app, card_id);
}

/// Non-blocking: the watcher may hold the lock while it waits on the main
/// thread to build a window; stale slots are pruned on its next tick anyway.
fn release_slot(app: &AppHandle, card_id: &str) {
    if let Some(state) = app.try_state::<AlertState>() {
        if let Ok(mut slots) = state.slots.try_lock() {
            slots.remove(card_id);
        }
    }
}

fn notify_board_changed(app: &AppHandle) {
    let _ = app.emit_to("main", "board:changed", ());
}

pub fn dismiss(app: &AppHandle, card_id: &str) -> Result<(), String> {
    app.state::<Database>().dismiss_alert(card_id)?;
    close_alert_window(app, card_id);
    notify_board_changed(app);
    trigger_check(app);
    Ok(())
}

pub fn snooze(app: &AppHandle, card_id: &str, minutes: u32) -> Result<(), String> {
    let minutes = minutes.clamp(1, 24 * 60) as i64;
    app.state::<Database>()
        .snooze_alert(card_id, now_ms() + minutes * 60_000)?;
    close_alert_window(app, card_id);
    trigger_check(app);
    Ok(())
}

pub fn complete(app: &AppHandle, card_id: &str) -> Result<(), String> {
    let db = app.state::<Database>();
    let _ = db.archive_card(card_id)?;
    close_alert_window(app, card_id);
    notify_board_changed(app);
    trigger_check(app);
    Ok(())
}

/// Called when the user closes an alert window natively (e.g. Alt+F4).
pub fn on_native_close(app: &AppHandle, card_id: &str) {
    let _ = app.state::<Database>().dismiss_alert(card_id);
    notify_board_changed(app);
}

pub fn on_destroyed(app: &AppHandle, card_id: &str) {
    release_slot(app, card_id);
}
