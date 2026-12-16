//! Fenêtre native de l'installateur et du désinstalleur de Wafari.
//! Aucune page web : elle rejoue l'animation pré-calculée (fichier .pack) et dessine boutons et avancement.
//! Elle parle à l'installateur NSIS par de petits fichiers dans le dossier `--dir` :
//!   écrit : web (ok/ko), act_telecharger | act_desinstaller | act_annuler | act_pret, garde (0/1), ferme
//!   lit   : etat (pourcentage), stop (fermer)
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod draw;
mod pack;

use draw::{Bouton, Polices, Vue, HAUTEUR, LARGEUR};
use pack::Pack;
use std::num::NonZeroU32;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::time::{Duration, Instant};
use tiny_skia::Pixmap;
use winit::application::ApplicationHandler;
use winit::dpi::{LogicalSize, PhysicalPosition};
use winit::event::{ElementState, MouseButton, WindowEvent};
use winit::event_loop::{ActiveEventLoop, ControlFlow, EventLoop};
use winit::keyboard::{Key, NamedKey};
use winit::window::{CursorIcon, Window, WindowId};

const FPS_INTRO: f32 = 24.0;
const RAMPE: f32 = 3.9; // secondes : W -> flèche
const BOUTONS_A: f32 = 9.3; // secondes : les boutons apparaissent
const MIN_INSTALL: f32 = 15.0;
const MIN_DESINSTALL: f32 = 7.0;

fn eio(x: f32) -> f32 {
    let x = x.clamp(0.0, 1.0);
    if x < 0.5 { 4.0 * x * x * x } else { 1.0 - (-2.0 * x + 2.0).powi(3) / 2.0 }
}
fn adoucit(x: f32) -> f32 {
    let x = x.clamp(0.0, 1.0);
    x * x * (3.0 - 2.0 * x)
}
fn cl(x: f32) -> f32 {
    x.clamp(0.0, 1.0)
}

struct Fichiers {
    dir: PathBuf,
}
impl Fichiers {
    fn ecrit(&self, nom: &str, v: &str) {
        let _ = std::fs::write(self.dir.join(nom), v);
    }
    fn lit(&self, nom: &str) -> Option<String> {
        std::fs::read_to_string(self.dir.join(nom)).ok().map(|s| s.trim().to_string())
    }
    fn existe(&self, nom: &str) -> bool {
        self.dir.join(nom).exists()
    }
}

#[derive(PartialEq)]
enum Phase {
    Choix,
    Travail,
    Fin,
}

struct Appli {
    fichiers: Fichiers,
    des: bool,
    pack: Pack,
    polices: Polices,
    fenetre: Option<Rc<Window>>,
    surface: Option<softbuffer::Surface<Rc<Window>, Rc<Window>>>,
    debut: Instant,
    phase: Phase,
    t_clic: Instant,
    t_fin: Instant,
    garde: bool,
    pourcent_recu: f32,
    affiche: f32,
    dernier_etat: Instant,
    dernier_frame: Instant,
    souris: (f32, f32),
    survol: Option<Bouton>,
    appui: Option<Bouton>,
    echelle: f32,
    cache: Option<(String, usize, u32, u32, Vec<u8>)>,
    pret_envoye: bool,
    web_ecrit: bool,
    ferme_par_nous: bool,
}

impl Appli {
    fn hauteur_canvas(&self) -> f32 {
        if self.des { HAUTEUR - 172.0 } else { HAUTEUR - 128.0 }
    }

    fn quitte(&mut self, el: &ActiveEventLoop) {
        self.ferme_par_nous = true;
        el.exit();
    }

    fn temps(&self) -> f32 {
        self.debut.elapsed().as_secs_f32()
    }
    /// Temps écoulé depuis le clic sur le bouton principal (ne repart jamais à zéro : l'animation ne revient pas en arrière).
    fn el(&self) -> f32 {
        self.t_clic.elapsed().as_secs_f32()
    }
    /// Temps écoulé depuis la fin du travail (message final, puis fondu).
    fn el_fin(&self) -> f32 {
        self.t_fin.elapsed().as_secs_f32()
    }

    fn min_secondes(&self) -> f32 {
        if self.des { MIN_DESINSTALL } else { MIN_INSTALL }
    }

    fn boutons_actifs(&self) -> bool {
        self.phase == Phase::Choix && self.opacite_choix() > 0.5
    }

    fn opacite_choix(&self) -> f32 {
        match self.phase {
            Phase::Choix => {
                let debut = if self.des { 0.0 } else { BOUTONS_A };
                cl((self.temps() - debut) / 0.8)
            }
            _ => 1.0 - cl(self.el() / 0.8),
        }
    }

    fn clic(&mut self, b: Bouton, el: &ActiveEventLoop) {
        match b {
            Bouton::Garde => self.garde = !self.garde,
            Bouton::Non => {
                self.fichiers.ecrit("act_annuler", "1");
                self.quitte(el);
            }
            Bouton::Oui => {
                if self.des {
                    self.fichiers.ecrit("garde", if self.garde { "1" } else { "0" });
                    self.fichiers.ecrit("act_desinstaller", "1");
                } else {
                    self.fichiers.ecrit("act_telecharger", "1");
                }
                self.phase = Phase::Travail;
                self.t_clic = Instant::now();
            }
        }
    }

    fn bouton_sous(&self, x: f32, y: f32) -> Option<Bouton> {
        if !self.boutons_actifs() {
            return None;
        }
        let h = self.hauteur_canvas();
        let mut liste = vec![Bouton::Non, Bouton::Oui];
        if self.des {
            liste.push(Bouton::Garde);
        }
        liste.into_iter().find(|&b| {
            let (zx, zy, zw, zh) = draw::zone(h, b);
            x >= zx && x <= zx + zw && y >= zy && y <= zy + zh
        })
    }

    /// Image de l'animation à afficher maintenant.
    fn image(&mut self) -> Option<(u32, u32, Vec<u8>)> {
        let (nom, i): (&str, usize) = if self.des {
            if self.phase == Phase::Choix { ("fixe", 0) } else { ("ouvre", (self.el() * 24.0) as usize) }
        } else if self.phase == Phase::Choix {
            ("intro", (self.temps() * FPS_INTRO) as usize)
        } else {
            let el = self.el();
            if el < RAMPE {
                let n = self.pack.segment("rampe").map(|s| s.images.len()).unwrap_or(1);
                ("rampe", (el / RAMPE * n as f32) as usize)
            } else {
                let s = self.pack.segment("boucle")?;
                let n = s.images.len();
                let periode = n as f32 / s.fps;
                ("boucle", (((el - RAMPE) % periode) / periode * n as f32) as usize)
            }
        };
        let n = self.pack.segment(nom)?.images.len();
        let i = i.min(n.saturating_sub(1));
        if let Some((cn, ci, w, h, d)) = &self.cache {
            if cn == nom && *ci == i {
                return Some((*w, *h, d.clone()));
            }
        }
        let (w, h, d) = self.pack.image(nom, i)?;
        self.cache = Some((nom.to_string(), i, w, h, d.clone()));
        Some((w, h, d))
    }

    fn avance(&mut self, el: &ActiveEventLoop) {
        // Consignes de l'installateur : « stop » (fin), dossier disparu (processus orphelin).
        if self.fichiers.existe("stop") || !self.fichiers.dir.exists() {
            self.quitte(el);
            return;
        }
        if self.phase == Phase::Travail || self.phase == Phase::Fin {
            if self.dernier_etat.elapsed() > Duration::from_millis(200) {
                self.dernier_etat = Instant::now();
                if let Some(n) = self.fichiers.lit("etat").and_then(|s| s.parse::<f32>().ok()) {
                    self.pourcent_recu = n;
                }
            }
            let t = self.el();
            let plafond = 100.0 * t / self.min_secondes();
            let cible = self.pourcent_recu.min(plafond);
            // Lissage indépendant du nombre d'images par seconde.
            let dt = self.dernier_frame.elapsed().as_secs_f32().min(0.1);
            self.affiche += (cible - self.affiche) * (1.0 - 0.9f32.powf(dt * 60.0));
            if self.phase == Phase::Travail && self.pourcent_recu >= 100.0 && t >= self.min_secondes() && self.affiche > 99.4 {
                self.affiche = 100.0;
                self.phase = Phase::Fin;
                self.t_fin = Instant::now();
            }
        }
        if self.phase == Phase::Fin && self.el_fin() > 1.5 + 0.7 && !self.pret_envoye {
            self.pret_envoye = true;
            self.fichiers.ecrit("act_pret", "1");
        }
        if self.pret_envoye && self.el_fin() > 1.5 + 0.7 + 3.0 {
            self.quitte(el);
        }
    }

    fn dessine(&mut self) {
        let Some(fen) = self.fenetre.clone() else { return };
        let taille = fen.inner_size();
        let (Some(w), Some(h)) = (NonZeroU32::new(taille.width), NonZeroU32::new(taille.height)) else { return };
        let e = taille.width as f32 / LARGEUR;
        let img = self.image();
        let fond_img = img.as_ref().map(|(w, h, d)| {
            let i = (((*h as usize) - 1) * (*w as usize)) * 4;
            [d[i], d[i + 1], d[i + 2]]
        });
        let hc = self.hauteur_canvas();
        let (texte, pourcent, op_prog): (String, f32, f32) = match self.phase {
            Phase::Choix => (String::new(), 0.0, 0.0),
            _ => {
                let t = self.el();
                let titre = if self.phase == Phase::Fin {
                    if self.des { "Wafari a été désinstallé." } else { "Wafari est installé !" }
                } else if self.des {
                    "Désinstallation…"
                } else if self.pourcent_recu >= 90.0 {
                    "Installation…"
                } else {
                    "Téléchargement…"
                };
                (titre.to_string(), self.affiche, cl((t - 0.8) / 0.8))
            }
        };
        let el = if self.phase == Phase::Choix { 0.0 } else { self.el() };
        let (dy, op_canvas) = if self.des {
            (0.0, if self.phase == Phase::Choix { 1.0 } else { 1.0 - eio((el - 3.4) / 2.2) })
        } else if self.phase == Phase::Choix {
            (0.0, 1.0)
        } else {
            (-8.0 * adoucit(el / 1.8), 1.0)
        };
        let vue = Vue {
            des: self.des,
            image: img.as_ref().map(|(w, h, d)| (d.as_slice(), *w, *h)),
            hauteur_canvas: hc,
            decalage_y: dy,
            opacite_canvas: op_canvas,
            fond: fond_img.unwrap_or([28, 28, 30]),
            opacite_choix: self.opacite_choix(),
            opacite_prog: op_prog,
            survol: self.survol,
            appui: self.appui,
            garde: self.garde,
            texte: &texte,
            pourcent,
        };
        let Some(mut pm) = Pixmap::new(taille.width, taille.height) else { return };
        draw::dessine(&mut pm, &self.polices, &vue, e);
        let Some(surf) = self.surface.as_mut() else { return };
        if surf.resize(w, h).is_err() {
            return;
        }
        if let Ok(mut buf) = surf.buffer_mut() {
            for (dst, src) in buf.iter_mut().zip(pm.data().chunks_exact(4)) {
                *dst = ((src[0] as u32) << 16) | ((src[1] as u32) << 8) | src[2] as u32;
            }
            let _ = buf.present();
        }
        // Fondu de sortie de toute la fenêtre.
        if self.phase == Phase::Fin {
            let a = 1.0 - cl((self.el_fin() - 1.5) / 0.7);
            plateforme::opacite(&fen, a);
        }
        if !self.web_ecrit {
            self.web_ecrit = true;
            self.fichiers.ecrit("web", "ok");
            fen.set_visible(true);
            fen.focus_window();
        }
        self.dernier_frame = Instant::now();
    }
}

impl ApplicationHandler for Appli {
    fn resumed(&mut self, el: &ActiveEventLoop) {
        if self.fenetre.is_some() {
            return;
        }
        let titre = if self.des { "Désinstaller Wafari" } else { "Wafari" };
        let attrs = Window::default_attributes()
            .with_title(titre)
            .with_decorations(false)
            .with_resizable(false)
            .with_visible(false)
            .with_inner_size(LogicalSize::new(LARGEUR as f64, HAUTEUR as f64));
        #[cfg(windows)]
        let attrs = {
            use winit::platform::windows::WindowAttributesExtWindows;
            attrs.with_undecorated_shadow(false) // pas d'ombre ni de contour autour de la fenêtre
        };
        let Ok(fen) = el.create_window(attrs) else {
            self.fichiers.ecrit("web", "ko");
            el.exit();
            return;
        };
        let fen = Rc::new(fen);
        self.echelle = fen.scale_factor() as f32;
        if let Some(m) = fen.current_monitor().or_else(|| el.primary_monitor()) {
            let (mp, ms, ts) = (m.position(), m.size(), fen.outer_size());
            fen.set_outer_position(PhysicalPosition::new(
                mp.x + (ms.width as i32 - ts.width as i32) / 2,
                mp.y + (ms.height as i32 - ts.height as i32) / 2,
            ));
        }
        plateforme::prepare(&fen);
        let ctx = match softbuffer::Context::new(fen.clone()) {
            Ok(c) => c,
            Err(_) => {
                self.fichiers.ecrit("web", "ko");
                el.exit();
                return;
            }
        };
        match softbuffer::Surface::new(&ctx, fen.clone()) {
            Ok(s) => self.surface = Some(s),
            Err(_) => {
                self.fichiers.ecrit("web", "ko");
                el.exit();
                return;
            }
        }
        self.fenetre = Some(fen.clone());
        self.debut = Instant::now();
        fen.request_redraw();
    }

    fn window_event(&mut self, el: &ActiveEventLoop, _id: WindowId, ev: WindowEvent) {
        match ev {
            WindowEvent::CloseRequested => {
                if !self.fichiers.existe("act_telecharger") && !self.fichiers.existe("act_desinstaller") {
                    self.fichiers.ecrit("ferme", "1");
                }
                el.exit();
            }
            WindowEvent::CursorMoved { position, .. } => {
                let e = self.fenetre.as_ref().map(|f| f.scale_factor() as f32).unwrap_or(1.0);
                self.souris = (position.x as f32 / e, position.y as f32 / e);
                let s = self.bouton_sous(self.souris.0, self.souris.1);
                if s != self.survol {
                    self.survol = s;
                    if let Some(f) = &self.fenetre {
                        f.set_cursor(if s.is_some() { CursorIcon::Pointer } else { CursorIcon::Default });
                    }
                }
            }
            WindowEvent::MouseInput { state, button: MouseButton::Left, .. } => match state {
                ElementState::Pressed => {
                    if let Some(b) = self.bouton_sous(self.souris.0, self.souris.1) {
                        self.appui = Some(b);
                    } else if let Some(f) = &self.fenetre {
                        let _ = f.drag_window();
                    }
                }
                ElementState::Released => {
                    let (a, s) = (self.appui.take(), self.bouton_sous(self.souris.0, self.souris.1));
                    if let (Some(a), Some(s)) = (a, s) {
                        if a == s {
                            self.clic(a, el);
                        }
                    }
                }
            },
            WindowEvent::KeyboardInput { event, .. } if event.state == ElementState::Pressed && self.boutons_actifs() => match event.logical_key {
                Key::Named(NamedKey::Enter) => self.clic(Bouton::Oui, el),
                Key::Named(NamedKey::Escape) => self.clic(Bouton::Non, el),
                _ => {}
            },
            WindowEvent::RedrawRequested => {
                self.avance(el);
                self.dessine();
            }
            _ => {}
        }
    }

    fn about_to_wait(&mut self, el: &ActiveEventLoop) {
        el.set_control_flow(ControlFlow::WaitUntil(Instant::now() + Duration::from_millis(16)));
        if let Some(f) = &self.fenetre {
            f.request_redraw();
        }
    }

    fn exiting(&mut self, _el: &ActiveEventLoop) {
        if !self.ferme_par_nous && !self.fichiers.existe("act_pret") {
            // Fermée autrement (Alt+F4, session...) : on prévient l'installateur.
            if !self.fichiers.existe("act_telecharger") && !self.fichiers.existe("act_desinstaller") {
                self.fichiers.ecrit("ferme", "1");
            }
        }
    }
}

#[cfg(windows)]
mod plateforme {
    use std::rc::Rc;
    use winit::raw_window_handle::{HasWindowHandle, RawWindowHandle};
    use winit::window::Window;
    use windows_sys::Win32::Graphics::Dwm::DwmSetWindowAttribute;
    use windows_sys::Win32::Graphics::Gdi::{CreateRoundRectRgn, SetWindowRgn};
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, SetLayeredWindowAttributes, SetWindowLongPtrW, GWL_EXSTYLE, LWA_ALPHA, WS_EX_LAYERED};

    fn hwnd(f: &Window) -> Option<isize> {
        match f.window_handle().ok()?.as_raw() {
            RawWindowHandle::Win32(h) => Some(h.hwnd.get()),
            _ => None,
        }
    }

    /// Coins arrondis (Windows 11 : natif ; Windows 10 : découpe de la fenêtre) et fenêtre « calque » pour le fondu.
    pub fn prepare(f: &Rc<Window>) {
        let Some(h) = hwnd(f) else { return };
        unsafe {
            let pref: i32 = 2; // DWMWCP_ROUND
            // Pas de liseré autour de la fenêtre (Windows 11) : DWMWA_BORDER_COLOR = DWMWA_COLOR_NONE.
            let aucune: u32 = 0xFFFF_FFFE;
            DwmSetWindowAttribute(h as _, 34, &aucune as *const u32 as *const _, 4);
            let r = DwmSetWindowAttribute(h as _, 33, &pref as *const i32 as *const _, 4);
            if r != 0 {
                let s = f.inner_size();
                let rayon = (26.0 * f.scale_factor()) as i32;
                let rgn = CreateRoundRectRgn(0, 0, s.width as i32 + 1, s.height as i32 + 1, rayon, rayon);
                SetWindowRgn(h as _, rgn, 1);
            }
            let st = GetWindowLongPtrW(h as _, GWL_EXSTYLE);
            SetWindowLongPtrW(h as _, GWL_EXSTYLE, st | WS_EX_LAYERED as isize);
            SetLayeredWindowAttributes(h as _, 0, 255, LWA_ALPHA);
        }
    }

    pub fn opacite(f: &Rc<Window>, a: f32) {
        if let Some(h) = hwnd(f) {
            unsafe {
                SetLayeredWindowAttributes(h as _, 0, (a.clamp(0.0, 1.0) * 255.0) as u8, LWA_ALPHA);
            }
        }
    }
}

#[cfg(not(windows))]
mod plateforme {
    use std::rc::Rc;
    use winit::window::Window;
    pub fn prepare(_f: &Rc<Window>) {}
    pub fn opacite(_f: &Rc<Window>, _a: f32) {}
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let val = |nom: &str| args.iter().position(|a| a == nom).and_then(|i| args.get(i + 1)).cloned();
    let des = args.iter().any(|a| a == "--desinstaller");
    let dir = PathBuf::from(val("--dir").unwrap_or_else(|| ".".into()));
    let fichiers = Fichiers { dir };
    let exe_dir = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf)).unwrap_or_default();
    let pack_nom = if des { "desinstallation.pack" } else { "installation.pack" };
    let pack_chemin = val("--pack").map(PathBuf::from).unwrap_or_else(|| exe_dir.join(pack_nom));

    let (Ok(pack), Some(polices)) = (Pack::ouvre(&pack_chemin), Polices::charge()) else {
        fichiers.ecrit("web", "ko");
        return;
    };

    // Essai sans fenêtre : --png sortie.png [--phase travail --el 5] écrit une image de l'interface.
    if let Some(sortie) = val("--png") {
        essai_png(&pack, &polices, des, &sortie, val("--el").and_then(|s| s.parse().ok()), val("--pct").and_then(|s| s.parse().ok()));
        return;
    }

    let Ok(boucle) = EventLoop::new() else {
        fichiers.ecrit("web", "ko");
        return;
    };
    let mut appli = Appli {
        fichiers,
        des,
        pack,
        polices,
        fenetre: None,
        surface: None,
        debut: Instant::now(),
        phase: Phase::Choix,
        t_clic: Instant::now(),
        t_fin: Instant::now(),
        garde: true,
        pourcent_recu: 0.0,
        affiche: 0.0,
        dernier_etat: Instant::now(),
        dernier_frame: Instant::now(),
        souris: (0.0, 0.0),
        survol: None,
        appui: None,
        echelle: 1.0,
        cache: None,
        pret_envoye: false,
        web_ecrit: false,
        ferme_par_nous: false,
    };
    if boucle.run_app(&mut appli).is_err() {
        appli.fichiers.ecrit("web", "ko");
    }
}

/// Dessine une image de l'interface dans un fichier PNG (pour vérifier le rendu sans fenêtre).
fn essai_png(pack: &Pack, polices: &Polices, des: bool, sortie: &str, el: Option<f32>, pct: Option<f32>) {
    let hc = if des { HAUTEUR - 172.0 } else { HAUTEUR - 128.0 };
    let travail = el.is_some();
    let (nom, i) = if des {
        if travail { ("ouvre", (el.unwrap() * 24.0) as usize) } else { ("fixe", 0) }
    } else if !travail {
        ("intro", 276)
    } else if el.unwrap() < RAMPE {
        ("rampe", (el.unwrap() / RAMPE * 94.0) as usize)
    } else {
        ("boucle", 5)
    };
    let (w, h, d) = pack.image(nom, i).expect("image");
    let fond = [d[(((h - 1) * w) * 4) as usize], d[(((h - 1) * w) * 4 + 1) as usize], d[(((h - 1) * w) * 4 + 2) as usize]];
    let t = el.unwrap_or(0.0);
    let vue = Vue {
        des,
        image: Some((&d, w, h)),
        hauteur_canvas: hc,
        decalage_y: if travail && !des { -8.0 * adoucit(t / 1.8) } else { 0.0 },
        opacite_canvas: if des && travail { 1.0 - eio((t - 3.4) / 2.2) } else { 1.0 },
        fond,
        opacite_choix: if travail { 1.0 - cl(t / 0.8) } else { 1.0 },
        opacite_prog: if travail { cl((t - 0.8) / 0.8) } else { 0.0 },
        survol: None,
        appui: None,
        garde: true,
        texte: if des { "Désinstallation…" } else { "Téléchargement…" },
        pourcent: pct.unwrap_or(0.0),
    };
    let e = 1.0;
    let mut pm = Pixmap::new((LARGEUR * e) as u32, (HAUTEUR * e) as u32).unwrap();
    draw::dessine(&mut pm, polices, &vue, e);
    pm.save_png(sortie).expect("png");
}
