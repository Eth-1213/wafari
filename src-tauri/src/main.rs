#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{
    webview::{PageLoadEvent, WebviewBuilder},
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder,
};

const BLOCKER: &str = include_str!("blocker.js");

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct SiteNavigation {
    tab_id: String,
    url: String,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct SiteLoaded {
    tab_id: String,
}

fn site_label(tab_id: &str) -> Result<String, String> {
    if tab_id.is_empty()
        || tab_id.len() > 64
        || !tab_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-')
    {
        return Err("identifiant d'onglet invalide".into());
    }
    Ok(format!("wafari-site-{tab_id}"))
}

fn site_bounds(
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(LogicalPosition<f64>, LogicalSize<f64>), String> {
    if ![x, y, width, height].iter().all(|v| v.is_finite()) || width <= 0.0 || height <= 0.0 {
        return Err("dimensions de page invalides".into());
    }
    Ok((
        LogicalPosition::new(x.max(0.0), y.max(0.0)),
        LogicalSize::new(width, height),
    ))
}

#[tauri::command]
fn open_site(
    app: AppHandle,
    window: tauri::Window,
    tab_id: String,
    url: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let label = site_label(&tab_id)?;
    let url = url
        .parse::<tauri::Url>()
        .map_err(|_| "adresse de site invalide".to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("seules les adresses HTTP et HTTPS sont prises en charge".into());
    }
    let (position, size) = site_bounds(x, y, width, height)?;

    if let Some(webview) = app.get_webview(&label) {
        webview
            .set_position(position)
            .and_then(|_| webview.set_size(size))
            .and_then(|_| webview.show())
            .and_then(|_| webview.navigate(url))
            .map_err(|e| e.to_string())?;
        return Ok(());
    }

    let navigation_app = app.clone();
    let navigation_tab_id = tab_id.clone();
    let loaded_app = app;
    let loaded_tab_id = tab_id;
    let builder = WebviewBuilder::new(label, WebviewUrl::External(url))
        .initialization_script(BLOCKER)
        .on_navigation(move |url| {
            let allowed = matches!(url.scheme(), "http" | "https");
            if allowed {
                let _ = navigation_app.emit(
                    "wafari-site-navigation",
                    SiteNavigation {
                        tab_id: navigation_tab_id.clone(),
                        url: url.to_string(),
                    },
                );
            }
            allowed
        })
        .on_page_load(move |_, payload| {
            if matches!(payload.event(), PageLoadEvent::Finished) {
                let _ = loaded_app.emit(
                    "wafari-site-loaded",
                    SiteLoaded {
                        tab_id: loaded_tab_id.clone(),
                    },
                );
            }
        });

    let webview = window
        .add_child(builder, position, size)
        .map_err(|e| e.to_string())?;
    webview.show().map_err(|e| e.to_string())
}

#[tauri::command]
fn set_site_state(
    app: AppHandle,
    tab_id: String,
    visible: bool,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let label = site_label(&tab_id)?;
    let Some(webview) = app.get_webview(&label) else {
        return Ok(());
    };
    if visible {
        let (position, size) = site_bounds(x, y, width, height)?;
        webview
            .set_position(position)
            .and_then(|_| webview.set_size(size))
            .and_then(|_| webview.show())
            .map_err(|e| e.to_string())?;
    } else {
        webview.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn close_site(app: AppHandle, tab_id: String) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&site_label(&tab_id)?) {
        webview.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn site_appearance(app: AppHandle, tab_id: String, zoom: f64, dark: bool) -> Result<(), String> {
    let Some(webview) = app.get_webview(&site_label(&tab_id)?) else {
        return Ok(());
    };
    let zoom = zoom.clamp(0.5, 2.5);
    let filter = if dark {
        "invert(1) hue-rotate(180deg) contrast(.92)"
    } else {
        "none"
    };
    let script = format!(
        "document.documentElement.style.zoom='{}';document.documentElement.style.filter='{}';",
        zoom, filter
    );
    webview.eval(&script).map_err(|e| e.to_string())
}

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
            let ms = md
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_millis())
                .unwrap_or(0);
            out.push((
                ms,
                vec![
                    name,
                    human(md.len()),
                    ms.to_string(),
                    entry.path().to_string_lossy().to_string(),
                ],
            ));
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
        .invoke_handler(tauri::generate_handler![
            recents,
            export_bookmarks,
            import_bookmarks,
            read_page,
            open_site,
            set_site_state,
            close_site,
            site_appearance
        ])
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
