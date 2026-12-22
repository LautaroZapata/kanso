use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Size, WebviewWindow,
};

const COMPACT_PANEL_WIDTH: f64 = 430.0;
const WIDE_PANEL_WIDTH: f64 = 840.0;
const HORIZONTAL_GUTTER: f64 = 40.0; // 28px transparent shadow left + 12px right inset

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DrawerPhase {
    Hidden,
    Opening,
    Visible,
    Closing,
}

pub struct DrawerController {
    phase: Mutex<DrawerPhase>,
    last_opened_at: Mutex<Option<Instant>>,
    last_hidden_at: Mutex<Option<Instant>>,
    pinned: AtomicBool,
    hide_on_blur: AtomicBool,
    layout: Mutex<String>,
    shortcut: Mutex<String>,
}

impl DrawerController {
    pub fn new(layout: String, pinned: bool, hide_on_blur: bool, shortcut: String) -> Self {
        Self {
            phase: Mutex::new(DrawerPhase::Hidden),
            last_opened_at: Mutex::new(None),
            last_hidden_at: Mutex::new(None),
            pinned: AtomicBool::new(pinned),
            hide_on_blur: AtomicBool::new(hide_on_blur),
            layout: Mutex::new(layout),
            shortcut: Mutex::new(shortcut),
        }
    }

    pub fn is_pinned(&self) -> bool {
        self.pinned.load(Ordering::Relaxed)
    }

    pub fn set_pinned(&self, pinned: bool) {
        self.pinned.store(pinned, Ordering::Relaxed);
    }

    pub fn should_hide_on_blur(&self) -> bool {
        if !self.hide_on_blur.load(Ordering::Relaxed) || self.is_pinned() {
            return false;
        }
        // Ignore spurious Windows focus-loss within 220ms of opening
        !self.opened_within(Duration::from_millis(220))
    }

    pub fn is_visible(&self) -> bool {
        matches!(self.phase(), DrawerPhase::Opening | DrawerPhase::Visible)
    }

    fn mark_opened_now(&self) {
        if let Ok(mut guard) = self.last_opened_at.lock() {
            *guard = Some(Instant::now());
        }
    }

    fn opened_within(&self, duration: Duration) -> bool {
        self.last_opened_at
            .lock()
            .ok()
            .and_then(|g| *g)
            .map(|t| t.elapsed() < duration)
            .unwrap_or(false)
    }

    pub fn set_hide_on_blur(&self, enabled: bool) {
        self.hide_on_blur.store(enabled, Ordering::Relaxed);
    }

    pub fn get_layout(&self) -> String {
        self.layout
            .lock()
            .map(|l| l.clone())
            .unwrap_or_else(|_| "compact".to_string())
    }

    pub fn set_layout(&self, layout: &str) {
        if let Ok(mut guard) = self.layout.lock() {
            *guard = if layout == "wide" {
                "wide".to_string()
            } else {
                "compact".to_string()
            };
        }
    }

    pub fn get_shortcut(&self) -> String {
        self.shortcut
            .lock()
            .map(|s| s.clone())
            .unwrap_or_else(|_| "Alt+K".to_string())
    }

    pub fn set_shortcut(&self, shortcut: &str) {
        if let Ok(mut guard) = self.shortcut.lock() {
            *guard = shortcut.to_string();
        }
    }

    pub fn phase(&self) -> DrawerPhase {
        self.phase.lock().map(|p| *p).unwrap_or(DrawerPhase::Hidden)
    }

    fn set_phase(&self, new_phase: DrawerPhase) {
        if let Ok(mut guard) = self.phase.lock() {
            *guard = new_phase;
        }
    }

    fn mark_hidden_now(&self) {
        if let Ok(mut guard) = self.last_hidden_at.lock() {
            *guard = Some(Instant::now());
        }
    }

    fn hidden_within(&self, duration: Duration) -> bool {
        self.last_hidden_at
            .lock()
            .ok()
            .and_then(|g| *g)
            .map(|t| t.elapsed() < duration)
            .unwrap_or(false)
    }
}

pub fn position_drawer_right_edge(app: &AppHandle, window: &WebviewWindow) {
    let controller = app.state::<DrawerController>();
    let layout = controller.get_layout();
    let logical_panel_width = if layout == "wide" {
        WIDE_PANEL_WIDTH
    } else {
        COMPACT_PANEL_WIDTH
    };
    let logical_window_width = logical_panel_width + HORIZONTAL_GUTTER;

    // Pick monitor containing cursor, falling back to current or primary monitor
    let target_monitor = app
        .cursor_position()
        .ok()
        .and_then(|pos| app.monitor_from_point(pos.x, pos.y).ok().flatten())
        .or_else(|| window.current_monitor().ok().flatten())
        .or_else(|| window.primary_monitor().ok().flatten());

    if let Some(monitor) = target_monitor {
        let work_area = monitor.work_area();
        let scale = monitor.scale_factor();

        let desired_phys_width = (logical_window_width * scale).round() as u32;
        let phys_width = desired_phys_width.min(work_area.size.width);
        let phys_height = work_area.size.height;

        let x = work_area.position.x + work_area.size.width as i32 - phys_width as i32;
        let y = work_area.position.y;

        let _ = window.set_size(Size::Physical(PhysicalSize::new(phys_width, phys_height)));
        let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
    }
}

pub fn show_drawer(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let controller = app.state::<DrawerController>();
    controller.set_phase(DrawerPhase::Opening);
    controller.mark_opened_now();

    position_drawer_right_edge(app, &window);
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
    let _ = window.emit("drawer:open", ());

    controller.set_phase(DrawerPhase::Visible);
}

pub fn request_hide_drawer(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let controller = app.state::<DrawerController>();
    match controller.phase() {
        DrawerPhase::Hidden | DrawerPhase::Closing => return,
        DrawerPhase::Opening | DrawerPhase::Visible => {}
    }

    controller.set_phase(DrawerPhase::Closing);
    controller.mark_hidden_now();
    let _ = window.emit("drawer:close", ());

    // Safety fallback: ensure native window hides even if animation callback is missed
    let app_handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(240));
        finish_hide_drawer(&app_handle);
    });
}

pub fn finish_hide_drawer(app: &AppHandle) {
    let controller = app.state::<DrawerController>();
    if controller.phase() != DrawerPhase::Closing {
        return;
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
    controller.set_phase(DrawerPhase::Hidden);
    controller.mark_hidden_now();
}

pub fn toggle_drawer(app: &AppHandle, from_tray: bool) {
    let controller = app.state::<DrawerController>();
    match controller.phase() {
        DrawerPhase::Visible | DrawerPhase::Opening => {
            request_hide_drawer(app);
        }
        DrawerPhase::Closing => {
            // Already animating closed; do not bounce back open
        }
        DrawerPhase::Hidden => {
            let debounce = if from_tray {
                Duration::from_millis(300)
            } else {
                Duration::from_millis(90)
            };
            if controller.hidden_within(debounce) {
                return;
            }
            show_drawer(app);
        }
    }
}

pub fn apply_layout_resize(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    position_drawer_right_edge(app, &window);
}
