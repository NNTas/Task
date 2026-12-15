use tauri::{Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

const TIMER_LABEL: &str = "free-timer";

// A fixed, app-owned window. No arbitrary URL, label or executable is accepted.
#[tauri::command]
async fn open_timer_window(window: WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only the main window can open the timer".into());
    }
    let app = window.app_handle();
    if let Some(timer) = app.get_webview_window(TIMER_LABEL) {
        timer.show().map_err(|e| e.to_string())?;
        return timer.set_focus().map_err(|e| e.to_string());
    }
    let main_url = window.url().map_err(|e| e.to_string())?;
    let path = if main_url.host_str() == Some("localhost") && main_url.port() == Some(3001) {
        "timer"
    } else {
        "timer.html"
    };
    WebviewWindowBuilder::new(app, TIMER_LABEL, WebviewUrl::App(path.into()))
        .title("DayStack — フリータイマー")
        .inner_size(480.0, 360.0)
        .min_inner_size(340.0, 300.0)
        .resizable(true)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn close_timer_window(window: WebviewWindow) -> Result<(), String> {
    if window.label() != "main" && window.label() != TIMER_LABEL {
        return Err("Invalid window".into());
    }
    if let Some(timer) = window.app_handle().get_webview_window(TIMER_LABEL) {
        timer.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn is_timer_window_open(window: WebviewWindow) -> bool {
    window.label() == "main" && window.app_handle().get_webview_window(TIMER_LABEL).is_some()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![open_timer_window, close_timer_window, is_timer_window_open])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::Destroyed = event {
                if window.label() == TIMER_LABEL {
                    let _ = window.app_handle().emit_to("main", "daystack-timer-closed", ());
                } else if window.label() == "main" {
                    // The secondary window cannot outlive the main timer owner.
                    window.app_handle().exit(0);
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
