// Closing the window. The page writes a change only a moment after it was made, so it gets the
// chance to write the last one first.

use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;
use tauri::{Emitter, Manager, Window, WindowEvent};

/// A page that hangs, or failed to load, must not keep the window open.
const LONGEST_WAIT: Duration = Duration::from_secs(2);

#[derive(Default)]
pub struct Closing(AtomicBool);

/// Tells the page, which answers with `close_window`.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let WindowEvent::CloseRequested { api, .. } = event else {
        return;
    };
    // Asked a second time, the window closes at once.
    let asked_before = window.state::<Closing>().0.swap(true, Ordering::Relaxed);
    if asked_before || window.emit("closing", ()).is_err() {
        return;
    }
    api.prevent_close();
    let window = window.clone();
    thread::spawn(move || {
        thread::sleep(LONGEST_WAIT);
        let _ = window.destroy(); // an error: it is closed already
    });
}

#[tauri::command]
pub fn close_window(window: Window) -> Result<(), String> {
    window.destroy().map_err(|error| error.to_string())
}
