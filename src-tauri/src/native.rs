//! Accès direct à WebView2 : historique réel, raccourcis clavier quand la page a le focus,
//! et blocage des requêtes publicitaires.

use crate::{filters, Shield, SiteBlocked, SiteShortcut, SiteState};
use tauri::{AppHandle, Emitter, Manager, Webview};
use webview2_com::{
    take_pwstr, AcceleratorKeyPressedEventHandler, HistoryChangedEventHandler,
    Microsoft::Web::WebView2::Win32::*, SourceChangedEventHandler,
    WebResourceRequestedEventHandler,
};
use windows::{
    core::{Interface, Result, BOOL, HSTRING, PWSTR},
    Win32::{
        Foundation::HWND,
        System::Com::IStream,
        UI::{
            Input::KeyboardAndMouse::{GetKeyState, VK_CONTROL, VK_MENU, VK_SHIFT},
            WindowsAndMessaging::{SetWindowPos, HWND_TOP, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW},
        },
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
        (0x4C, false) => "l",
        (0x44, false) => "d",
        (0x48, false) => "h",
        (0x4A, false) => "j",
        (0x4B, false) => "k",
        (0x4E, true) => "n",
        (0x4F, true) => "o",
        (0x45, true) => "e",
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
                let app = a.clone();
                let shortcut = SiteShortcut {
                    key: name.to_string(),
                    ctrl,
                    shift,
                    alt,
                };
                // Depuis un autre fil, les deux actions passent après le retour du gestionnaire.
                std::thread::spawn(move || {
                    if let Some(main) = app.get_webview("main") {
                        let _ = main.set_focus();
                    }
                    let _ = app.emit("wafari-shortcut", shortcut);
                });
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
            eprintln!("DEBUG requete {uri} page {page} -> {}", filters::should_block(&page, &uri, resource_kind(context)));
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

pub fn attach(app: AppHandle, tab_id: String, webview: &Webview) -> tauri::Result<()> {
    webview.with_webview(move |platform| unsafe {
        if let Err(error) = install(app, tab_id, platform.controller()) {
            eprintln!("Wafari WebView2 : {error}");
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

pub fn raise(webview: &Webview) -> tauri::Result<()> {
    webview.with_webview(|platform| unsafe {
        let mut container = HWND::default();
        let parent = platform.controller().ParentWindow(&mut container);
        eprintln!("DEBUG raise {parent:?} {container:?}");
        if parent.is_ok() {
            let _ = SetWindowPos(
                container,
                Some(HWND_TOP),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
    })
}
