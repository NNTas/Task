// src-tauri/src/main.rs に追加（use文も忘れずに）
use tauri::{Manager, Window};

#[tauri::command]
fn toggle_fullscreen(window: Window) {
    let is_fullscreen = window.is_fullscreen().unwrap_or(false);
    window.set_fullscreen(!is_fullscreen).unwrap();
}

#[tauri::command]
fn force_fullscreen(window: Window) {
    window.set_fullscreen(true).unwrap();
    window.set_always_on_top(true).unwrap();  // オプション：常に最前面
}

// main関数内のsetupにコマンドを登録
fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![toggle_fullscreen, force_fullscreen])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}