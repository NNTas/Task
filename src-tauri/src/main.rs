// Use Tauri's scoped built-in window API instead of custom force-fullscreen commands.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    app_lib::run();
}
