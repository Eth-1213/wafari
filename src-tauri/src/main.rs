#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod blocker;
mod maj;
mod filters;
#[cfg(windows)]
mod native;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{
    webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder},
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, State, WebviewUrl,
    WebviewWindowBuilder,
};

/// Vrai si l'effet Mica (Windows 11) a pu être appliqué à la fenêtre.
static MICA: AtomicBool = AtomicBool::new(false);

/// Plein écran de la fenêtre (vidéo d'une page) : barre des tâches masquée.
#[tauri::command]
async fn set_window_fullscreen(app: AppHandle, on: bool) -> Result<(), String> {
    let Some(win) = app.get_webview_window("main") else {
        return Ok(());
    };
    win.set_fullscreen(on).map_err(|e| e.to_string())
}

#[tauri::command]
fn mica_enabled() -> bool {
    MICA.load(Ordering::Relaxed)
}

const BLOCKER: &str = include_str!("blocker.js");
const AUTOFILL: &str = include_str!("autofill.js");

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteState {
    pub tab_id: String,
    pub url: String,
    pub can_back: bool,
    pub can_forward: bool,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteLoading {
    pub tab_id: String,
    pub loading: bool,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteText {
    pub tab_id: String,
    pub text: String,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteBlocked {
    pub tab_id: String,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteAutofill {
    pub tab_id: String,
    pub new_password: bool,
    pub user: String,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteFullscreen {
    pub tab_id: String,
    pub on: bool,
}

#[derive(Clone, serde::Serialize)]
pub struct SiteShortcut {
    pub key: String,
    pub ctrl: bool,
    pub shift: bool,
    pub alt: bool,
}

/// Réglages du bouclier, transmis par l'interface.
#[derive(Default)]
pub struct Shield(Mutex<(bool, Vec<String>)>);

impl Shield {
    /// Vrai si rien ne doit être bloqué sur cette page.
    pub fn allows(&self, page: &str) -> bool {
        let Ok(state) = self.0.lock() else {
            return false;
        };
        let host = blocker::host_of(page).unwrap_or_default();
        let host = host.strip_prefix("www.").unwrap_or(&host);
        state.0 || state.1.iter().any(|h| h == host)
    }
}

#[tauri::command]
fn set_shield(shield: State<Shield>, enabled: bool, allowed: Vec<String>) {
    if let Ok(mut state) = shield.0.lock() {
        *state = (!enabled, allowed);
    }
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

// Commande asynchrone : sous Windows, créer un WebView depuis une commande synchrone bloque l'application.
#[tauri::command]
async fn open_site(
    app: AppHandle,
    window: tauri::Window,
    tab_id: String,
    url: String,
    private: bool,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let label = site_label(&tab_id)?;
    let url = web_url(&url)?;
    let (position, size) = site_bounds(x, y, width, height)?;

    if let Some(webview) = app.get_webview(&label) {
        return webview.navigate(url).map_err(|e| e.to_string());
    }

    // Sous Windows le WebView démarre vide ; native::attach charge la page après le filtre.
    let first = if cfg!(windows) {
        "about:blank"
            .parse()
            .map_err(|_| "adresse invalide".to_string())?
    } else {
        url.clone()
    };

    let loading_app = app.clone();
    let loading_id = tab_id.clone();
    let title_app = app.clone();
    let title_id = tab_id.clone();
    let popup_app = app.clone();
    let popup_id = tab_id.clone();
    let builder = WebviewBuilder::new(label, WebviewUrl::External(first))
        .initialization_script(BLOCKER)
        .initialization_script(AUTOFILL)
        .incognito(private)
        .on_navigation(|url| matches!(url.scheme(), "http" | "https" | "about" | "blob" | "data"))
        .on_page_load(move |webview, payload| {
            if payload.url().scheme() == "about" {
                return;
            }
            if matches!(payload.event(), PageLoadEvent::Finished) {
                hide_ads(&webview, payload.url().as_str());
            }
            let _ = loading_app.emit(
                "wafari-site-loading",
                SiteLoading {
                    tab_id: loading_id.clone(),
                    loading: matches!(payload.event(), PageLoadEvent::Started),
                },
            );
        })
        .on_document_title_changed(move |_, title| {
            let _ = title_app.emit(
                "wafari-site-title",
                SiteText {
                    tab_id: title_id.clone(),
                    text: title,
                },
            );
        })
        .on_new_window(move |url, features| {
            // Une fenêtre dimensionnée (connexion Google, paiement) garde son lien avec la page.
            if features.size().is_some() {
                return NewWindowResponse::Allow;
            }
            if matches!(url.scheme(), "http" | "https") {
                let _ = popup_app.emit(
                    "wafari-new-tab",
                    SiteText {
                        tab_id: popup_id.clone(),
                        text: url.to_string(),
                    },
                );
            }
            NewWindowResponse::Deny
        });

    let webview = window
        .add_child(builder, position, size)
        .map_err(|e| e.to_string())?;
    #[cfg(windows)]
    native::attach(app, tab_id, &webview, url).map_err(|e| e.to_string())?;
    webview.show().map_err(|e| e.to_string())
}

fn hide_ads(webview: &tauri::Webview, page: &str) {
    if webview.state::<Shield>().allows(page) {
        return;
    }
    let Ok(css) = serde_json::to_string(&filters::cosmetic_css(page)) else {
        return;
    };
    let _ = webview.eval(&format!(
        "(()=>{{const s=document.createElement('style');s.textContent={css};document.documentElement.appendChild(s)}})()"
    ));
}

fn filters_dir(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let base = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(base.join("filtres"))
}

#[tauri::command]
fn filters_status() -> filters::Status {
    filters::status()
}

#[tauri::command]
async fn update_filters(app: AppHandle) -> Result<filters::Status, String> {
    let dir = filters_dir(&app)?;
    let changed = tauri::async_runtime::spawn_blocking(move || filters::update(&dir, true))
        .await
        .map_err(|e| e.to_string())?;
    if !changed {
        return Err("téléchargement impossible".into());
    }
    Ok(filters::status())
}

#[tauri::command]
fn site_action(app: AppHandle, tab_id: String, action: String) -> Result<(), String> {
    let Some(webview) = app.get_webview(&site_label(&tab_id)?) else {
        return Ok(());
    };
    let action = match action.as_str() {
        "back" => "back",
        "forward" => "forward",
        "stop" => "stop",
        "reload" => "reload",
        _ => return Err("action inconnue".into()),
    };
    #[cfg(windows)]
    let result = native::action(&webview, action);
    #[cfg(not(windows))]
    let result = webview.eval(match action {
        "back" => "history.back()",
        "forward" => "history.forward()",
        "stop" => "window.stop()",
        _ => "location.reload()",
    });
    result.map_err(|e| e.to_string())
}

#[tauri::command]
fn find_in_page(
    app: AppHandle,
    tab_id: String,
    query: String,
    backwards: bool,
) -> Result<(), String> {
    let Some(webview) = app.get_webview(&site_label(&tab_id)?) else {
        return Ok(());
    };
    let query = serde_json::to_string(&query).map_err(|e| e.to_string())?;
    webview
        .eval(&format!("window.find({query},false,{backwards},true)"))
        .map_err(|e| e.to_string())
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
fn capture_site(app: AppHandle, tab_id: String) -> Result<(), String> {
    let label = site_label(&tab_id)?;
    let Some(webview) = app.get_webview(&label) else {
        return Ok(());
    };
    #[cfg(windows)]
    native::capture(app.clone(), tab_id, &webview).map_err(|e| e.to_string())?;
    #[cfg(not(windows))]
    let _ = webview;
    Ok(())
}

#[tauri::command]
fn site_appearance(app: AppHandle, tab_id: String, zoom: f64, dark: bool) -> Result<(), String> {
    let Some(webview) = app.get_webview(&site_label(&tab_id)?) else {
        return Ok(());
    };
    webview
        .set_zoom(zoom.clamp(0.5, 2.5))
        .map_err(|e| e.to_string())?;
    let filter = if dark {
        "invert(1) hue-rotate(180deg) contrast(.92)"
    } else {
        ""
    };
    webview
        .eval(&format!(
            "document.documentElement.style.filter='{filter}';"
        ))
        .map_err(|e| e.to_string())
}

/// Redonne le focus clavier à l'interface (une page web native le garde sinon).
#[tauri::command]
fn focus_ui(app: AppHandle) -> Result<(), String> {
    match app.get_webview("main") {
        Some(webview) => webview.set_focus().map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

/// Remplit le formulaire de l'onglet avec l'entrée choisie par l'utilisateur.
/// Les valeurs sont passées en JSON : aucun caractère ne peut sortir de la chaîne.
#[tauri::command]
fn autofill_fill(app: AppHandle, tab_id: String, user: String, pass: String) -> Result<(), String> {
    let Some(webview) = app.get_webview(&site_label(&tab_id)?) else {
        return Ok(());
    };
    let user = serde_json::to_string(&user).map_err(|e| e.to_string())?;
    let pass = serde_json::to_string(&pass).map_err(|e| e.to_string())?;
    webview
        .eval(&format!(
            "window.__wafariFill&&window.__wafariFill({user},{pass});"
        ))
        .map_err(|e| e.to_string())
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

fn web_url(url: &str) -> Result<tauri::Url, String> {
    let url = url
        .parse::<tauri::Url>()
        .map_err(|_| "adresse de site invalide".to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("seules les adresses HTTP et HTTPS sont prises en charge".into());
    }
    Ok(url)
}

#[tauri::command]
async fn read_page(url: String) -> Result<String, String> {
    let url = web_url(&url)?;
    tauri::async_runtime::spawn_blocking(move || {
        let ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
        ureq::get(url.as_str())
            .timeout(std::time::Duration::from_secs(20))
            .set("User-Agent", ua)
            .set("Accept", "text/html,application/xhtml+xml")
            .call()
            .map_err(|e| e.to_string())?
            .into_string()
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Arrondi réel de la fenêtre (comme macOS) : une région Windows découpe la fenêtre
/// et donc aussi la vue native de la page. Les deux fonctions sont déclarées à la main
/// pour ne pas dépendre de la version de la crate « windows ».
#[cfg(windows)]
mod arrondi {
    #[link(name = "gdi32")]
    extern "system" {
        fn CreateRoundRectRgn(x1: i32, y1: i32, x2: i32, y2: i32, w: i32, h: i32) -> isize;
    }
    #[link(name = "user32")]
    extern "system" {
        fn SetWindowRgn(hwnd: isize, rgn: isize, redraw: i32) -> i32;
    }

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(hwnd: isize, attr: u32, val: *const u32, size: u32) -> i32;
    }

    /// Supprime la bordure et l'ombre que Windows 11 dessine autour de la fenêtre.
    pub fn sans_bordure(win: &tauri::WebviewWindow) {
        let Ok(h) = win.hwnd() else { return };
        let hwnd = h.0 as isize;
        let aucune: u32 = 0xFFFF_FFFE; // DWMWA_COLOR_NONE
        let pas_arrondi: u32 = 1; // DWMWCP_DONOTROUND : l'arrondi vient de SetWindowRgn
        unsafe {
            DwmSetWindowAttribute(hwnd, 34, &aucune, 4); // DWMWA_BORDER_COLOR
            DwmSetWindowAttribute(hwnd, 33, &pas_arrondi, 4); // DWMWA_WINDOW_CORNER_PREFERENCE
        }
    }

    pub fn appliquer(win: &tauri::WebviewWindow) {
        let Ok(h) = win.hwnd() else { return };
        let hwnd = h.0 as isize;
        let plein = win.is_maximized().unwrap_or(false) || win.is_fullscreen().unwrap_or(false);
        let Ok(taille) = win.outer_size() else { return };
        let rayon = (26.0 * win.scale_factor().unwrap_or(1.0)).round() as i32;
        unsafe {
            if plein {
                SetWindowRgn(hwnd, 0, 1);
            } else {
                let rgn = CreateRoundRectRgn(
                    0,
                    0,
                    taille.width as i32 + 1,
                    taille.height as i32 + 1,
                    rayon * 2,
                    rayon * 2,
                );
                // Windows devient propriétaire de la région : pas de DeleteObject.
                SetWindowRgn(hwnd, rgn, 1);
            }
        }
    }
}

fn main() {
    tauri::Builder::default()
        // Une seule fenêtre : si on relance l'appli, on ramène la fenêtre existante devant.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _dir| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Shield::default())
        .invoke_handler(tauri::generate_handler![
            maj::maj_fenetre,
            maj::maj_etat,
            maj::maj_pret,
            maj::maj_stop,
            recents,
            export_bookmarks,
            import_bookmarks,
            read_page,
            open_site,
            set_site_state,
            set_shield,
            site_action,
            find_in_page,
            close_site,
            site_appearance,
            capture_site,
            autofill_fill,
            focus_ui,
            mica_enabled,
            filters_status,
            update_filters,
            set_window_fullscreen
        ])
        .setup(|app| {
            let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Wafari")
                .inner_size(1280.0, 860.0)
                .min_inner_size(960.0, 640.0)
                .center()
                .decorations(false)
                .transparent(true)
                .shadow(false)
                .build()?;
            // Mica : fond translucide fourni par Windows 11. Sur Windows 10 l'effet
            // échoue, l'interface reste alors opaque (la classe « mica » n'est pas posée).
            let ok = win
                .set_effects(
                    tauri::window::EffectsBuilder::new()
                        .effect(tauri::window::Effect::Mica)
                        .build(),
                )
                .is_ok();
            MICA.store(ok, Ordering::Relaxed);
            #[cfg(windows)]
            {
                arrondi::sans_bordure(&win);
                arrondi::appliquer(&win);
                let w = win.clone();
                win.on_window_event(move |e| {
                    if matches!(
                        e,
                        tauri::WindowEvent::Resized(_) | tauri::WindowEvent::ScaleFactorChanged { .. }
                    ) {
                        arrondi::appliquer(&w);
                    }
                });
            }
            filters::start(filters_dir(app.handle())?);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Erreur au lancement de Wafari");
}
