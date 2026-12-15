use tauri::{Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

mod automation;
mod cheat;

const TIMER_LABEL: &str = "free-timer";
const SCHEDULE_LABEL: &str = "day-schedule";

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


// Dedicated schedule window. All commands are limited to the app-owned labels.
#[tauri::command]
async fn open_schedule_window(window: WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only the main window can open the schedule".into());
    }
    let app = window.app_handle();
    if let Some(schedule) = app.get_webview_window(SCHEDULE_LABEL) {
        schedule.show().map_err(|e| e.to_string())?;
        return schedule.set_focus().map_err(|e| e.to_string());
    }
    let main_url = window.url().map_err(|e| e.to_string())?;
    let path = if main_url.host_str() == Some("localhost") && main_url.port() == Some(3001) {
        "day-schedule"
    } else {
        "day-schedule.html"
    };
    WebviewWindowBuilder::new(app, SCHEDULE_LABEL, WebviewUrl::App(path.into()))
        .title("DayStack — デイスケジュール")
        .inner_size(520.0, 640.0)
        .min_inner_size(320.0, 360.0)
        .resizable(true)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(target_os = "windows")]
fn apply_schedule_opacity(window: &WebviewWindow, percent: u8) -> Result<(), String> {
    use std::ffi::c_void;
    #[link(name = "user32")]
    extern "system" {
        fn GetWindowLongW(hwnd: *mut c_void, index: i32) -> i32;
        fn SetWindowLongW(hwnd: *mut c_void, index: i32, value: i32) -> i32;
        fn SetLayeredWindowAttributes(hwnd: *mut c_void, key: u32, alpha: u8, flags: u32) -> i32;
    }
    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_LAYERED: i32 = 0x00080000;
    const LWA_ALPHA: u32 = 2;
    let hwnd = window.hwnd().map_err(|e| e.to_string())?.0 as *mut c_void;
    let alpha = ((u16::from(percent) * 255 + 50) / 100) as u8;
    // The HWND belongs to our own schedule window; no external windows are touched.
    unsafe {
        let style = GetWindowLongW(hwnd, GWL_EXSTYLE);
        if percent == 100 && style & WS_EX_LAYERED == 0 {
            return Ok(());
        }
        if style & WS_EX_LAYERED == 0 {
            SetWindowLongW(hwnd, GWL_EXSTYLE, style | WS_EX_LAYERED);
        }
        if SetLayeredWindowAttributes(hwnd, 0, alpha, LWA_ALPHA) == 0 {
            let error = std::io::Error::last_os_error().to_string();
            // Revert layering after a failed opacity change.
            let current = GetWindowLongW(hwnd, GWL_EXSTYLE);
            SetWindowLongW(hwnd, GWL_EXSTYLE, current & !WS_EX_LAYERED);
            return Err(error);
        }
        if percent == 100 {
            let current = GetWindowLongW(hwnd, GWL_EXSTYLE);
            SetWindowLongW(hwnd, GWL_EXSTYLE, current & !WS_EX_LAYERED);
        }
    }
    Ok(())
}

#[tauri::command]
async fn set_schedule_window_opacity(window: WebviewWindow, percent: u8) -> Result<(), String> {
    if window.label() != SCHEDULE_LABEL || !(20..=100).contains(&percent) {
        return Err("Invalid schedule opacity request".into());
    }
    #[cfg(target_os = "windows")]
    {
        apply_schedule_opacity(&window, percent)
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("Window opacity is supported on Windows only".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(cheat::CheatWake::default())
        .manage(automation::DeveloperMode::default())
        .invoke_handler(tauri::generate_handler![open_timer_window, close_timer_window, is_timer_window_open, open_schedule_window, set_schedule_window_opacity, automation::get_daystack_session, automation::daystack_alarm, automation::show_sleep_warning, automation::daystack_sleep, automation::daystack_developer_available, automation::set_daystack_developer_mode, automation::daystack_startup_status, automation::set_daystack_startup, cheat::enter_cheat_background, cheat::update_cheat_wake, cheat::daystack_idle_ms])
        .setup(|app| {
            cheat::setup(app.handle())?;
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
