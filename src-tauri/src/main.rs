#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{WebviewUrl, WebviewWindowBuilder};

const BLOCKER: &str = include_str!("blocker.js");

fn human(size: u64) -> String {
    if size >= 1_048_576 {
        format!("{:.1} Mo", size as f64 / 1_048_576.0)
    } else if size >= 1024 {
        format!("{:.0} Ko", size as f64 / 1024.0)
    } else {
        format!("{} o", size)
    }
}

#[tauri::command]
fn recents() -> Vec<Vec<String>> {
    let base = match std::env::var("USERPROFILE") {
        Ok(v) => v,
        Err(_) => return Vec::new(),
    };
    let dir = std::path::Path::new(&base).join("Downloads");
    let mut out: Vec<(u128, Vec<String>)> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(&dir) {
        for entry in rd.flatten() {
            let md = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            if md.is_dir() {
                continue;
            }
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                continue;
            }
            let ms = md.modified().ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_millis())
                .unwrap_or(0);
            out.push((ms, vec![name, human(md.len()), ms.to_string(), entry.path().to_string_lossy().to_string()]));
        }
    }
    out.sort_by(|a, b| b.0.cmp(&a.0));
    out.into_iter().take(40).map(|x| x.1).collect()
}

fn data_dir() -> Option<std::path::PathBuf> {
    let base = std::env::var("USERPROFILE").ok()?;
    Some(std::path::Path::new(&base).join("Downloads"))
}

#[tauri::command]
fn export_bookmarks(json: String) -> String {
    let dir = match data_dir() {
        Some(d) => d,
        None => return String::new(),
    };
    let path = dir.join("wafari-signets.json");
    match std::fs::write(&path, json) {
        Ok(_) => path.to_string_lossy().to_string(),
        Err(_) => String::new(),
    }
}

#[tauri::command]
fn import_bookmarks() -> String {
    let dir = match data_dir() {
        Some(d) => d,
        None => return String::new(),
    };
    std::fs::read_to_string(dir.join("wafari-signets.json")).unwrap_or_default()
}

#[tauri::command]
fn read_page(url: String) -> Result<String, String> {
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("adresse invalide".into());
    }
    let ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Wafari";
    let resp = ureq::get(&url)
        .set("User-Agent", ua)
        .set("Accept", "text/html,application/xhtml+xml")
        .call()
        .map_err(|e| e.to_string())?;
    resp.into_string().map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![recents, export_bookmarks, import_bookmarks, read_page])
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Wafari")
                .inner_size(1280.0, 860.0)
                .min_inner_size(960.0, 640.0)
                .center()
                .decorations(false)
                .initialization_script(BLOCKER)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Erreur au lancement de Wafari");
}
