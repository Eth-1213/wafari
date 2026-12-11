#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{WebviewUrl, WebviewWindowBuilder};

const BLOCKER: &str = include_str!("blocker.js");

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Wafari")
                .inner_size(1280.0, 860.0)
                .min_inner_size(960.0, 640.0)
                .center()
                .initialization_script(BLOCKER)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Erreur au lancement de Wafari");
}
