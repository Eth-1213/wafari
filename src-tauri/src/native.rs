//! Accès direct à WebView2 : historique réel, raccourcis clavier quand la page a le focus,
//! et blocage des requêtes publicitaires.

use crate::{filters, Shield, SiteAutofill, SiteBlocked, SiteFullscreen, SiteShortcut, SiteState};
use tauri::{AppHandle, Emitter, Manager, Webview};
use webview2_com::{
    take_pwstr, AcceleratorKeyPressedEventHandler, CapturePreviewCompletedHandler,
    ContainsFullScreenElementChangedEventHandler,
    HistoryChangedEventHandler,
    Microsoft::Web::WebView2::Win32::*, SourceChangedEventHandler,
    WebMessageReceivedEventHandler, WebResourceRequestedEventHandler,
};
use windows::{
    core::{Interface, Result, BOOL, HSTRING, PWSTR},
    Win32::{
        System::Com::{IStream, STATFLAG_NONAME, STATSTG, STREAM_SEEK_SET},
        UI::Shell::SHCreateMemStream,
        UI::Input::KeyboardAndMouse::{GetKeyState, VK_CONTROL, VK_MENU, VK_SHIFT},
    },
};

unsafe fn source(core: &ICoreWebView2) -> Result<String> {
    let mut uri = PWSTR::null();
    core.Source(&mut uri)?;
    Ok(take_pwstr(uri))
}

unsafe fn report(app: &AppHandle, tab_id: &str, core: &ICoreWebView2) -> Result<()> {
    let mut back = BOOL::default();
    let mut forward = BOOL::default();
    core.CanGoBack(&mut back)?;
    core.CanGoForward(&mut forward)?;
    let _ = app.emit(
        "wafari-site-state",
        SiteState {
            tab_id: tab_id.to_string(),
            url: source(core)?,
            can_back: back.as_bool(),
            can_forward: forward.as_bool(),
        },
    );
    Ok(())
}

/// Raccourcis que l'interface doit recevoir même quand la page a le focus.
fn shortcut(key: u32, ctrl: bool, shift: bool, alt: bool) -> Option<&'static str> {
    if key == 0x75 {
        return Some("F6");
    }
    if alt {
        return (key == 0x24).then_some("Home");
    }
    if !ctrl {
        return None;
    }
    Some(match (key, shift) {
        (0x54, _) => "t",
        (0x57, false) => "w",
        (0x4C, _) => "l",
        (0x42, true) => "b",
        (0x44, true) => "d",
        (0x45, true) => "e",
        (0x48, true) => "h",
        (0xBC, false) => ",",
        (0xDB, false) => "[",
        (0xDD, false) => "]",
        (0xDB, true) => "{",
        (0xDD, true) => "}",
        (0xDC, true) => "|",
        (0x44, false) => "d",
        (0x48, false) => "h",
        (0x4A, false) => "j",
        (0x4B, false) => "k",
        (0x4E, true) => "n",
        (0x4F, true) => "o",
        (0x09, _) => "Tab",
        (0x2E, true) => "Delete",
        (0xBB, _) | (0x6B, _) => "+",
        (0xBD, _) | (0x6D, _) => "-",
        (0x30, false) | (0x60, false) => "0",
        (0x31, false) => "1",
        (0x32, false) => "2",
        (0x33, false) => "3",
        (0x34, false) => "4",
        (0x35, false) => "5",
        (0x36, false) => "6",
        (0x37, false) => "7",
        (0x38, false) => "8",
        (0x39, false) => "9",
        _ => return None,
    })
}

fn resource_kind(context: COREWEBVIEW2_WEB_RESOURCE_CONTEXT) -> &'static str {
    match context {
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_IMAGE => "image",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_MEDIA => "media",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_SCRIPT => "script",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_STYLESHEET => "stylesheet",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FONT => "font",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_PING => "ping",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_WEBSOCKET => "websocket",
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_FETCH
        | COREWEBVIEW2_WEB_RESOURCE_CONTEXT_XML_HTTP_REQUEST => "xmlhttprequest",
        _ => "other",
    }
}

unsafe fn install(
    app: AppHandle,
    tab_id: String,
    controller: ICoreWebView2Controller,
) -> Result<()> {
    let core = controller.CoreWebView2()?;
    let mut token = 0;
    let (first_app, first_id) = (app.clone(), tab_id.clone());

    let (a, id) = (app.clone(), tab_id.clone());
    core.add_SourceChanged(
        &SourceChangedEventHandler::create(Box::new(move |sender, _| {
            if let Some(core) = sender {
                report(&a, &id, &core)?;
            }
            Ok(())
        })),
        &mut token,
    )?;

    let (a, id) = (app.clone(), tab_id.clone());
    core.add_HistoryChanged(
        &HistoryChangedEventHandler::create(Box::new(move |sender, _| {
            if let Some(core) = sender {
                report(&a, &id, &core)?;
            }
            Ok(())
        })),
        &mut token,
    )?;

    // Clic sur la clé de saisie automatique : la page envoie un message (nature de la demande et
    // identifiant saisi, qui ne servent que d'affichage). L'onglet est celui de la vue qui écrit.
    let (a, id) = (app.clone(), tab_id.clone());
    core.add_WebMessageReceived(
        &WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut text = PWSTR::null();
            if args.TryGetWebMessageAsString(&mut text).is_err() {
                return Ok(());
            }
            // « wafari-autofill:<new|use>:<identifiant saisi> » : l'onglet est celui de la vue, pas celui du message.
            let message = take_pwstr(text);
            if let Some(rest) = message.strip_prefix("wafari-autofill:") {
                let (kind, user) = rest.split_once(':').unwrap_or((rest, ""));
                let _ = a.emit(
                    "wafari-autofill-request",
                    SiteAutofill {
                        tab_id: id.clone(),
                        new_password: kind == "new",
                        user: user.chars().take(200).collect(),
                    },
                );
            }
            Ok(())
        })),
        &mut token,
    )?;

    // Plein écran d'une vidéo : WebView2 agrandit l'élément dans la vue de la page seulement.
    // On prévient l'interface, qui masque ses barres et passe la fenêtre en plein écran.
    let (a, id) = (app.clone(), tab_id.clone());
    core.add_ContainsFullScreenElementChanged(
        &ContainsFullScreenElementChangedEventHandler::create(Box::new(move |sender, _| {
            if let Some(core) = sender {
                let mut on = BOOL::default();
                core.ContainsFullScreenElement(&mut on)?;
                let _ = a.emit(
                    "wafari-site-fullscreen",
                    SiteFullscreen {
                        tab_id: id.clone(),
                        on: on.as_bool(),
                    },
                );
            }
            Ok(())
        })),
        &mut token,
    )?;

    let a = app.clone();
    controller.add_AcceleratorKeyPressed(
        &AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = COREWEBVIEW2_KEY_EVENT_KIND::default();
            args.KeyEventKind(&mut kind)?;
            if kind != COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN
                && kind != COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN
            {
                return Ok(());
            }
            let mut key = 0u32;
            args.VirtualKey(&mut key)?;
            let down = |vk: u16| GetKeyState(vk as i32) < 0;
            let (ctrl, shift, alt) = (down(VK_CONTROL.0), down(VK_SHIFT.0), down(VK_MENU.0));
            // AltGr arrive comme Ctrl+Alt : on le laisse à la page.
            if ctrl && alt {
                return Ok(());
            }
            if let Some(name) = shortcut(key, ctrl, shift, alt) {
                args.SetHandled(true)?;
                if let Some(main) = a.get_webview("main") {
                    let _ = main.set_focus();
                }
                let _ = a.emit(
                    "wafari-shortcut",
                    SiteShortcut {
                        key: name.to_string(),
                        ctrl,
                        shift,
                        alt,
                    },
                );
            }
            Ok(())
        })),
        &mut token,
    )?;

    let environment = core.cast::<ICoreWebView2_2>()?.Environment()?;
    core.AddWebResourceRequestedFilter(&HSTRING::from("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
    core.add_WebResourceRequested(
        &WebResourceRequestedEventHandler::create(Box::new(move |sender, args| {
            let (Some(core), Some(args)) = (sender, args) else {
                return Ok(());
            };
            let mut context = COREWEBVIEW2_WEB_RESOURCE_CONTEXT::default();
            args.ResourceContext(&mut context)?;
            if context == COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT {
                return Ok(());
            }
            let mut uri = PWSTR::null();
            args.Request()?.Uri(&mut uri)?;
            let uri = take_pwstr(uri);
            let page = source(&core)?;
            if app.state::<Shield>().allows(&page)
                || !filters::should_block(&page, &uri, resource_kind(context))
            {
                return Ok(());
            }
            let response = environment.CreateWebResourceResponse(
                None::<&IStream>,
                403,
                &HSTRING::from("Blocked"),
                &HSTRING::from(""),
            )?;
            args.SetResponse(&response)?;
            let _ = app.emit(
                "wafari-blocked",
                SiteBlocked {
                    tab_id: tab_id.clone(),
                },
            );
            Ok(())
        })),
        &mut token,
    )?;
    // L'état de départ, au cas où la première navigation a précédé les abonnements.
    report(&first_app, &first_id, &core)?;
    Ok(())
}

pub fn attach(
    app: AppHandle,
    tab_id: String,
    webview: &Webview,
    url: tauri::Url,
) -> tauri::Result<()> {
    webview.with_webview(move |platform| unsafe {
        let controller = platform.controller();
        if let Err(error) = install(app, tab_id, controller.clone()) {
            eprintln!("Wafari WebView2 : {error}");
        }
        if let Ok(core) = controller.CoreWebView2() {
            let _ = core.Navigate(&HSTRING::from(url.as_str()));
        }
    })
}

pub fn action(webview: &Webview, action: &'static str) -> tauri::Result<()> {
    webview.with_webview(move |platform| unsafe {
        let Ok(core) = platform.controller().CoreWebView2() else {
            return;
        };
        let _ = match action {
            "back" => core.GoBack(),
            "forward" => core.GoForward(),
            "stop" => core.Stop(),
            _ => core.Reload(),
        };
    })
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct SiteSnapshot {
    tab_id: String,
    data: String,
}

fn base64(bytes: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = (u32::from(chunk[0]) << 16)
            | (u32::from(*chunk.get(1).unwrap_or(&0)) << 8)
            | u32::from(*chunk.get(2).unwrap_or(&0));
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    out
}

unsafe fn read_stream(stream: &IStream) -> Option<Vec<u8>> {
    let mut stat = STATSTG::default();
    stream.Stat(&mut stat, STATFLAG_NONAME).ok()?;
    let size = stat.cbSize as usize;
    if size == 0 {
        return None;
    }
    stream.Seek(0, STREAM_SEEK_SET, None).ok()?;
    let mut buffer = vec![0u8; size];
    let mut read = 0u32;
    stream
        .Read(buffer.as_mut_ptr().cast(), size as u32, Some(&mut read as *mut u32))
        .ok()
        .ok()?;
    buffer.truncate(read as usize);
    Some(buffer)
}

/// Capture l'image de la page (JPEG) et l'envoie à l'interface : les menus passent au-dessus
/// d'un WebView natif seulement si on le masque, l'image prend alors sa place.
pub fn capture(app: AppHandle, tab_id: String, webview: &Webview) -> tauri::Result<()> {
    webview.with_webview(move |platform| unsafe {
        let Ok(core) = platform.controller().CoreWebView2() else {
            return;
        };
        let Some(stream) = SHCreateMemStream(None) else {
            return;
        };
        let keep = stream.clone();
        let handler = CapturePreviewCompletedHandler::create(Box::new(move |result| {
            if result.is_ok() {
                if let Some(bytes) = read_stream(&keep) {
                    let _ = app.emit(
                        "wafari-site-snapshot",
                        SiteSnapshot {
                            tab_id,
                            data: format!("data:image/jpeg;base64,{}", base64(&bytes)),
                        },
                    );
                }
            }
            Ok(())
        }));
        if let Err(error) = core.CapturePreview(
            COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_JPEG,
            &stream,
            &handler,
        ) {
            eprintln!("Wafari capture : {error}");
        }
    })
}
