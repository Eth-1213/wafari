//! Fenêtre native de l'installateur et du désinstalleur de Wafari.
//! Aucune page web : elle rejoue l'animation pré-calculée (fichier .pack) et dessine boutons et avancement.
//! Elle parle à l'installateur NSIS par de petits fichiers dans le dossier `--dir` :
//!   écrit : web (ok/ko), act_telecharger | act_desinstaller | act_annuler | act_pret, garde (0/1), ferme
//!   lit   : etat (pourcentage), stop (fermer)
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod draw;
mod pack;

use draw::{Bouton, Polices, Vue, DX, DY, FEN_H, FEN_L, HAUTEUR};
use pack::Pack;
use std::num::NonZeroU32;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::Arc;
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
const MIN_INSTALL: f32 = 0.0;
const MIN_DESINSTALL: f32 = 0.0;
const MIN_MAJ: f32 = 0.0;
/// Durée du message final (« installé ») : elle est comprise dans le minimum, l'écran ne dépasse donc pas ~5 s + 0,4 s.
const FIN_MSG: f32 = 1.2;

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
/// Petit journal (%TEMP%\wafari-ui.log) : si la fenêtre 3D ne s'ouvre pas, on sait pourquoi.
/// Image demandée au fil de préparation (décodage + mise à l'échelle à la taille exacte de l'écran, hors du fil de la fenêtre).
struct Demande {
    nom: String,
    i: usize,
    e: f32,
    /// Largeur de l'image en points (720 : installation / mise à jour ; 480 : corbeille).
    li: f32,
}

struct Prete {
    nom: String,
    i: usize,
    e: f32,
    w: u32,
    h: u32,
    d: Arc<Vec<u8>>,
}

fn prepare(pack: &Pack, dem: &Demande) -> Option<Prete> {
    let (w, h, d) = pack.image(&dem.nom, dem.i)?;
    let k = (dem.li * dem.e) / w as f32;
    let (w2, h2, d2) = if (k - 1.0).abs() < 0.002 {
        (w, h, d)
    } else {
        let (tw, th) = (((w as f32 * k).round() as u32).max(1), ((h as f32 * k).round() as u32).max(1));
        let mut pm = Pixmap::new(tw, th)?;
        let src = tiny_skia::PixmapRef::from_bytes(&d, w, h)?;
        let mut pp = tiny_skia::PixmapPaint::default();
        pp.quality = tiny_skia::FilterQuality::Bilinear;
        pm.draw_pixmap(0, 0, src, &pp, tiny_skia::Transform::from_scale(tw as f32 / w as f32, th as f32 / h as f32), None);
        (tw, th, pm.take())
    };
    Some(Prete { nom: dem.nom.clone(), i: dem.i, e: dem.e, w: w2, h: h2, d: Arc::new(d2) })
}

fn lance_travailleur(pack: Arc<Pack>) -> (Sender<Demande>, Receiver<Prete>) {
    let (tx, rx) = channel::<Demande>();
    let (tx2, rx2) = channel::<Prete>();
    std::thread::spawn(move || {
        while let Ok(mut dem) = rx.recv() {
            while let Ok(d2) = rx.try_recv() {
                dem = d2; // seule la plus récente compte
            }
            if let Some(p) = prepare(&pack, &dem) {
                if tx2.send(p).is_err() {
                    return;
                }
            }
        }
    });
    (tx, rx2)
}

fn journal(msg: &str) {
    use std::io::Write;
    let chemin = std::env::temp_dir().join("wafari-ui.log");
    if std::fs::metadata(&chemin).map(|m| m.len() > 100_000).unwrap_or(false) {
        let _ = std::fs::remove_file(&chemin);
    }
    let t = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() % 1_000_000).unwrap_or(0);
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(chemin) {
        let _ = writeln!(f, "[{t}] pid {} : {msg}", std::process::id());
    }
}

impl Fichiers {
    fn ecrit(&self, nom: &str, v: &str) {
        if nom == "web" {
            journal(&format!("web = {v}"));
        }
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
    /// Mise à jour de Wafari : la flèche est déjà formée, pas de boutons ; l'avancement vient du fichier « etat ».
    maj: bool,
    pack: Arc<Pack>,
    polices: Polices,
    fenetre: Option<Rc<Window>>,
    #[cfg(not(windows))]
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
    dernier_bilan: Instant,
    dernier_avance: Instant,
    tick: Instant,
    souris: (f32, f32),
    survol: Option<Bouton>,
    appui: Option<Bouton>,
    echelle: f32,
    trav: Option<(Sender<Demande>, Receiver<Prete>)>,
    signature: Option<u64>,
    pm: Option<Pixmap>,
    prete: Option<Prete>,
    demande: Option<(String, usize, u32)>,
    /// Rendu 3D temps réel (carte graphique) : prêt à temps, il remplace les images pré-calculées.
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
        if self.des { MIN_DESINSTALL } else if self.maj { MIN_MAJ } else { MIN_INSTALL }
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
            _ if self.maj => 0.0,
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
    fn image(&mut self, e: f32) -> Option<(u32, u32, Arc<Vec<u8>>)> {
        let (nom, i): (&str, usize) = if self.des {
            if self.phase == Phase::Choix {
                ("fixe", 0)
            } else if self.el() < 1.2 {
                ("ouvre", (self.el() * 24.0) as usize)
            } else {
                // Ensuite la corbeille « respire » en boucle jusqu'à la fin.
                let s = self.pack.segment("boucle")?;
                let n = s.images.len();
                let periode = n as f32 / s.fps;
                ("boucle", (((self.el() - 1.2) % periode) / periode * n as f32) as usize)
            }
        } else if self.phase == Phase::Choix {
            ("intro", (self.temps() * FPS_INTRO) as usize)
        } else {
            let el = if self.maj { self.el() + RAMPE } else { self.el() };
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
        let cle = (nom.to_string(), i, (e * 100.0) as u32);
        if self.demande.as_ref() != Some(&cle) {
            self.demande = Some(cle);
            let dem = Demande { nom: nom.to_string(), i, e, li: if self.des { 480.0 } else { 720.0 } };
            if self.prete.is_none() {
                // Toute première image : tout de suite (sinon la fenêtre s'ouvrirait vide).
                self.prete = prepare(&self.pack, &dem);
            } else if let Some((tx, _)) = &self.trav {
                let _ = tx.send(dem);
            }
        }
        if let Some((_, rx)) = &self.trav {
            while let Ok(p) = rx.try_recv() {
                self.prete = Some(p);
            }
        }
        self.prete.as_ref().map(|p| (p.w, p.h, p.d.clone()))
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
                    if n != self.pourcent_recu {
                        journal(&format!("état reçu : {n} (affiché {:.1})", self.affiche));
                    }
                    self.pourcent_recu = n;
                }
                if self.dernier_bilan.elapsed() > Duration::from_secs(2) {
                    self.dernier_bilan = Instant::now();
                    journal(&format!("bilan : affiché {:.1} %, reçu {}, phase {}", self.affiche, self.pourcent_recu, if self.phase == Phase::Fin { "fin" } else { "travail" }));
                }
            }
            let t = self.el();
            let base = (self.min_secondes() - FIN_MSG).max(0.0);
            let plafond = if base <= 0.0 { 100.0 } else { 100.0 * t / base };
            let cible = self.pourcent_recu.min(plafond);
            // Lissage indépendant du nombre d'images par seconde.
            // dt = temps écoulé depuis le précédent calcul (et non depuis la fin du dernier dessin, qui était minuscule).
            let dt = self.dernier_avance.elapsed().as_secs_f32().min(0.1);
            self.dernier_avance = Instant::now();
            self.affiche += (cible - self.affiche) * (1.0 - (-dt * 7.0).exp());
            if self.phase == Phase::Travail && self.pourcent_recu >= 100.0 && t >= base && self.affiche > 99.4 {
                self.affiche = 100.0;
                self.phase = Phase::Fin;
                self.t_fin = Instant::now();
                journal("phase fin : message affiché");
            }
        }
        if self.phase == Phase::Fin && self.el_fin() > FIN_MSG && !self.pret_envoye {
            self.pret_envoye = true;
            journal("act_pret écrit");
            self.fichiers.ecrit("act_pret", "1");
        }
        if self.pret_envoye && self.el_fin() > FIN_MSG + 0.4 {
            self.quitte(el);
        }
    }

    fn dessine(&mut self) {
        let Some(fen) = self.fenetre.clone() else { return };
        let taille = fen.inner_size();
        let (Some(w), Some(h)) = (NonZeroU32::new(taille.width), NonZeroU32::new(taille.height)) else {
            if !self.web_ecrit { journal(&format!("taille de fenêtre nulle : {}x{}", taille.width, taille.height)); }
            return;
        };
        let e = taille.width as f32 / FEN_L;
        let img = self.image(e);
        let hc = self.hauteur_canvas();
        let el = if self.phase == Phase::Choix { 0.0 } else { self.el() };
        let (texte, pourcent, op_prog): (String, f32, f32) = match self.phase {
            Phase::Choix => (String::new(), 0.0, 0.0),
            _ => {
                let titre = if self.phase == Phase::Fin {
                    if self.des { "Wafari a été désinstallé." } else if self.maj { "Wafari est à jour !" } else { "Wafari est installé !" }
                } else if self.des {
                    "Désinstallation…"
                } else if self.maj {
                    "Mise à jour de Wafari…"
                } else if self.pourcent_recu >= 90.0 {
                    "Installation…"
                } else {
                    "Téléchargement…"
                };
                (titre.to_string(), self.affiche, cl((el - 0.8) / 0.8))
            }
        };
        let (dy, op_canvas) = if self.des {
            // La corbeille reste visible pendant tout le travail ; elle ne s'efface qu'à la toute fin (message « désinstallé »).
            (0.0, if self.phase == Phase::Fin { 1.0 - eio(self.el_fin() / FIN_MSG) } else { 1.0 })
        } else if self.phase == Phase::Choix {
            (0.0, 1.0)
        } else {
            (-8.0 * adoucit(el / 1.8), 1.0)
        };
        let vue = Vue {
            des: self.des,
            image: img.as_ref().map(|(w, h, d)| (d.as_slice(), *w, *h)),
            largeur_image: if self.des { 480.0 } else { 720.0 },
            hauteur_canvas: hc,
            decalage_y: dy,
            opacite_canvas: op_canvas,
            opacite_fond: cl(self.temps() / 1.2),
            opacite_choix: self.opacite_choix(),
            opacite_prog: op_prog,
            survol: self.survol,
            appui: self.appui,
            garde: self.garde,
            texte: &texte,
            pourcent,
        };
        // Fondu de sortie de toute la fenêtre.
        let alpha = if self.phase == Phase::Fin { 1.0 - cl((self.el_fin() - (FIN_MSG - 0.7)) / 0.7) } else { 1.0 };
        // Rien n'a changé depuis la dernière image (écran fixe : boutons après l'intro, attente…) : on ne redessine pas.
        let signature = {
            use std::hash::{Hash, Hasher};
            let mut hs = std::collections::hash_map::DefaultHasher::new();
            (
                img.as_ref().map(|(_, _, d)| Arc::as_ptr(d) as usize),
                (taille.width, taille.height, self.des, vue.hauteur_canvas.to_bits(), vue.decalage_y.to_bits()),
                (vue.opacite_canvas.to_bits(), vue.opacite_fond.to_bits(), vue.opacite_choix.to_bits(), vue.opacite_prog.to_bits(), alpha.to_bits()),
                (format!("{:?}{:?}", vue.survol, vue.appui), vue.garde, vue.texte, vue.pourcent.to_bits()),
            )
                .hash(&mut hs);
            hs.finish()
        };
        if self.web_ecrit && self.signature == Some(signature) {
            self.dernier_frame = Instant::now();
            return;
        }
        self.signature = Some(signature);
        let Some(mut pm) = self.pm.take().filter(|p| p.width() == taille.width && p.height() == taille.height).or_else(|| Pixmap::new(taille.width, taille.height)) else { return };
        draw::dessine(&mut pm, &self.polices, &vue, e);
        let _ = (w, h);
        #[cfg(windows)]
        plateforme::presente(&fen, &pm, alpha);
        #[cfg(not(windows))]
        {
            let _ = alpha;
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
        }
        self.pm = Some(pm);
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
        self.t_clic = Instant::now();
        let titre = if self.des { "Désinstaller Wafari" } else { "Wafari" };
        let attrs = Window::default_attributes()
            .with_title(titre)
            .with_decorations(false)
            .with_resizable(false)
            .with_visible(false)
            .with_inner_size(LogicalSize::new(FEN_L as f64, FEN_H as f64));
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
            // Écran petit : la fenêtre (et tout son contenu) rétrécit pour tenir.
            let (mp, ms) = (m.position(), m.size());
            let logique_h = ms.height as f64 / fen.scale_factor();
            let f = (logique_h * 0.94 / FEN_H as f64).min(1.0);
            if f < 1.0 {
                let _ = fen.request_inner_size(LogicalSize::new(FEN_L as f64 * f, FEN_H as f64 * f));
            }
            let ts = fen.outer_size();
            fen.set_outer_position(PhysicalPosition::new(
                mp.x + (ms.width as i32 - ts.width as i32) / 2,
                mp.y + (ms.height as i32 - ts.height as i32) / 2,
            ));
        }
        plateforme::prepare(&fen);
        #[cfg(not(windows))]
        {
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
        }
        journal("fenêtre créée");
        self.fenetre = Some(fen.clone());
        self.debut = Instant::now();
        // Fenêtre « calque » : tant qu'aucune image n'est posée, elle n'affiche rien. On la rend visible tout de suite et on
        // dessine la première image sans attendre l'événement de dessin (Windows ne l'envoie pas toujours à une fenêtre cachée).
        #[cfg(windows)]
        fen.set_visible(true);
        self.avance(el);
        self.dessine();
        journal("première image dessinée");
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
                let e = self.fenetre.as_ref().map(|f| f.inner_size().width as f32 / FEN_L).unwrap_or(1.0);
                self.souris = (position.x as f32 / e - DX, position.y as f32 / e - DY);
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
                    // La fenêtre ne se déplace pas : seuls les boutons réagissent.
                    if let Some(b) = self.bouton_sous(self.souris.0, self.souris.1) {
                        self.appui = Some(b);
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
        // ~60 images par seconde : on ne redessine que lorsque 16 ms se sont écoulées (sinon la boucle tourne à vide).
        let pas = Duration::from_millis(16);
        if self.tick.elapsed() >= pas {
            self.tick = Instant::now();
            if let Some(f) = &self.fenetre {
                f.request_redraw();
            }
        }
        el.set_control_flow(ControlFlow::WaitUntil(self.tick + pas));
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
    use tiny_skia::Pixmap;
    use winit::raw_window_handle::{HasWindowHandle, RawWindowHandle};
    use winit::window::Window;
    use windows_sys::Win32::Foundation::{GetLastError, POINT, RECT, SIZE};
    use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
    use windows_sys::Win32::Graphics::Gdi::{
        CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, ReleaseDC, SelectObject, StretchDIBits, SRCCOPY, AC_SRC_ALPHA, AC_SRC_OVER, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, BLENDFUNCTION, DIB_RGB_COLORS,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, GetWindowRect, IsWindowVisible, SetWindowLongPtrW, UpdateLayeredWindow, GWL_EXSTYLE, ULW_ALPHA, WS_EX_LAYERED};

    /// Après un échec de la fenêtre transparente : affichage ordinaire (fond noir), pour qu'on voie quand même quelque chose.
    static OPAQUE: AtomicBool = AtomicBool::new(false);
    static NB: AtomicU32 = AtomicU32::new(0);

    fn hwnd(f: &Window) -> Option<isize> {
        match f.window_handle().ok()?.as_raw() {
            RawWindowHandle::Win32(h) => Some(h.hwnd.get()),
            _ => None,
        }
    }

    /// Fenêtre « calque » : chaque pixel a sa propre transparence (aucun rectangle visible).
    pub fn prepare(f: &Rc<Window>) {
        let Some(h) = hwnd(f) else { return };
        unsafe {
            let st = GetWindowLongPtrW(h as _, GWL_EXSTYLE);
            SetWindowLongPtrW(h as _, GWL_EXSTYLE, st | WS_EX_LAYERED as isize);
        }
    }

    /// Affiche l'image (RGBA prémultiplié) avec sa transparence ; `alpha` = opacité globale (fondu de sortie).
    pub fn presente(f: &Rc<Window>, pm: &Pixmap, alpha: f32) {
        let Some(h) = hwnd(f) else { return };
        let (w, ht) = (pm.width() as i32, pm.height() as i32);
        unsafe {
            let ecran = GetDC(std::ptr::null_mut());
            let mem = CreateCompatibleDC(ecran);
            let mut bi: BITMAPINFO = std::mem::zeroed();
            bi.bmiHeader = BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -ht,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB,
                biSizeImage: 0,
                biXPelsPerMeter: 0,
                biYPelsPerMeter: 0,
                biClrUsed: 0,
                biClrImportant: 0,
            };
            let mut bits: *mut core::ffi::c_void = std::ptr::null_mut();
            let bmp = CreateDIBSection(mem, &bi, DIB_RGB_COLORS, &mut bits, std::ptr::null_mut(), 0);
            if !bmp.is_null() && !bits.is_null() {
                let dst = std::slice::from_raw_parts_mut(bits as *mut u8, (w * ht * 4) as usize);
                // RGBA -> BGRA, 4 octets d'un coup (le compilateur en fait des instructions vectorielles).
                for (d, s) in dst.chunks_exact_mut(4).zip(pm.data().chunks_exact(4)) {
                    let v = u32::from_le_bytes([s[0], s[1], s[2], s[3]]);
                    let o = (v & 0xFF00_FF00) | ((v & 0xFF) << 16) | ((v >> 16) & 0xFF);
                    d.copy_from_slice(&o.to_le_bytes());
                }
                let ancien = SelectObject(mem, bmp);
                let taille = SIZE { cx: w, cy: ht };
                let src = POINT { x: 0, y: 0 };
                let fondu = BLENDFUNCTION { BlendOp: AC_SRC_OVER as u8, BlendFlags: 0, SourceConstantAlpha: (alpha.clamp(0.0, 1.0) * 255.0) as u8, AlphaFormat: AC_SRC_ALPHA as u8 };
                let n = NB.fetch_add(1, Ordering::Relaxed);
                if !OPAQUE.load(Ordering::Relaxed) {
                    // La bibliothèque de fenêtres réécrit les styles quand on affiche la fenêtre et efface « calque » :
                    // Windows répond alors « erreur 87 ». On le remet avant chaque affichage.
                    let st = GetWindowLongPtrW(h as _, GWL_EXSTYLE);
                    if st & (WS_EX_LAYERED as isize) == 0 {
                        SetWindowLongPtrW(h as _, GWL_EXSTYLE, st | WS_EX_LAYERED as isize);
                        if n < 3 { super::journal("style calque rétabli"); }
                    }
                    let ok = UpdateLayeredWindow(h as _, ecran, std::ptr::null(), &taille, mem, &src, 0, &fondu, ULW_ALPHA);
                    if n == 0 || ok == 0 {
                        let mut r: RECT = std::mem::zeroed();
                        GetWindowRect(h as _, &mut r);
                        super::journal(&format!(
                            "affichage transparent : retour {ok}, erreur {}, fenêtre visible {}, position {},{} taille {}x{}, image {}x{}",
                            GetLastError(), IsWindowVisible(h as _), r.left, r.top, r.right - r.left, r.bottom - r.top, w, ht
                        ));
                    }
                    if ok == 0 && n < 3 {
                        // Windows refuse la fenêtre transparente : on passe à l'affichage ordinaire.
                        OPAQUE.store(true, Ordering::Relaxed);
                        let st = GetWindowLongPtrW(h as _, GWL_EXSTYLE);
                        SetWindowLongPtrW(h as _, GWL_EXSTYLE, st & !(WS_EX_LAYERED as isize));
                        super::journal("affichage ordinaire (sans transparence)");
                    }
                }
                if OPAQUE.load(Ordering::Relaxed) {
                    // Le fond transparent devient noir : l'image est déjà « couleur × opacité », donc posée telle quelle.
                    let dc = GetDC(h as _);
                    if !dc.is_null() {
                        StretchDIBits(dc, 0, 0, w, ht, 0, 0, w, ht, bits as *const _, &bi, DIB_RGB_COLORS, SRCCOPY);
                        ReleaseDC(h as _, dc);
                    }
                }
                SelectObject(mem, ancien);
                DeleteObject(bmp);
            }
            DeleteDC(mem);
            ReleaseDC(std::ptr::null_mut(), ecran);
        }
    }
}

#[cfg(not(windows))]
mod plateforme {
    use std::rc::Rc;
    use winit::window::Window;
    pub fn prepare(_f: &Rc<Window>) {}
}

/// Petite icône de chargement, affichée dès le clic le temps que la vraie fenêtre se prépare.
/// Elle disparaît quand l'installateur crée le fichier `fin_chargement` (ou au bout de 60 s).
#[cfg(windows)]
fn chargement(dir: PathBuf) {
    use tiny_skia::{Color, FillRule, LineCap, Paint, PathBuilder, Stroke, Transform};
    use winit::platform::windows::WindowAttributesExtWindows;
    use winit::window::WindowLevel;
    const T: f32 = 160.0;
    struct C {
        dir: PathBuf,
        fen: Option<Rc<Window>>,
        debut: Instant,
    }
    impl C {
        fn dessine(&self) {
            let Some(fen) = &self.fen else { return };
            let taille = fen.inner_size();
            let Some(mut pm) = Pixmap::new(taille.width.max(1), taille.height.max(1)) else { return };
            let ts = Transform::from_scale(taille.width as f32 / T, taille.height as f32 / T);
            let mut p = Paint::default();
            p.anti_alias = true;
            p.set_color(Color::from_rgba8(16, 17, 22, 215));
            let mut pb = PathBuilder::new();
            pb.push_circle(T / 2.0, T / 2.0, 58.0);
            if let Some(c) = pb.finish() {
                pm.fill_path(&c, &p, FillRule::Winding, ts, None);
            }
            let tete = (self.debut.elapsed().as_secs_f32() * 11.0) as i32;
            for i in 0..12 {
                let k = (tete - i).rem_euclid(12) as f32;
                let a = (1.0 - k / 12.0 * 0.82).clamp(0.12, 1.0);
                let ang = i as f32 * std::f32::consts::TAU / 12.0;
                let (sn, cs) = ang.sin_cos();
                let mut pb = PathBuilder::new();
                pb.move_to(T / 2.0 + sn * 22.0, T / 2.0 - cs * 22.0);
                pb.line_to(T / 2.0 + sn * 38.0, T / 2.0 - cs * 38.0);
                if let Some(l) = pb.finish() {
                    p.set_color(Color::from_rgba(1.0, 1.0, 1.0, a).unwrap_or(Color::WHITE));
                    let st = Stroke { width: 7.0, line_cap: LineCap::Round, ..Stroke::default() };
                    pm.stroke_path(&l, &p, &st, ts, None);
                }
            }
            plateforme::presente(fen, &pm, 1.0);
        }
    }
    impl ApplicationHandler for C {
        fn resumed(&mut self, el: &ActiveEventLoop) {
            if self.fen.is_some() {
                return;
            }
            let attrs = Window::default_attributes()
                .with_title("Wafari")
                .with_decorations(false)
                .with_resizable(false)
                .with_visible(false)
                .with_inner_size(LogicalSize::new(T as f64, T as f64))
                .with_window_level(WindowLevel::AlwaysOnTop)
                .with_skip_taskbar(true)
                .with_undecorated_shadow(false);
            let Ok(fen) = el.create_window(attrs) else {
                el.exit();
                return;
            };
            let fen = Rc::new(fen);
            if let Some(m) = fen.current_monitor().or_else(|| el.primary_monitor()) {
                let (mp, ms, ts) = (m.position(), m.size(), fen.outer_size());
                fen.set_outer_position(PhysicalPosition::new(mp.x + (ms.width as i32 - ts.width as i32) / 2, mp.y + (ms.height as i32 - ts.height as i32) / 2));
            }
            plateforme::prepare(&fen);
            fen.set_visible(true);
            journal("icône de chargement affichée");
            self.fen = Some(fen);
            self.dessine();
        }
        fn window_event(&mut self, el: &ActiveEventLoop, _id: WindowId, ev: WindowEvent) {
            if let WindowEvent::CloseRequested = ev {
                el.exit();
            }
        }
        fn about_to_wait(&mut self, el: &ActiveEventLoop) {
            if self.dir.join("fin_chargement").exists() || self.debut.elapsed() > Duration::from_secs(60) {
                el.exit();
                return;
            }
            el.set_control_flow(ControlFlow::WaitUntil(Instant::now() + Duration::from_millis(30)));
            self.dessine();
        }
    }
    let Ok(boucle) = EventLoop::new() else { return };
    let mut c = C { dir, fen: None, debut: Instant::now() };
    let _ = boucle.run_app(&mut c);
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    std::panic::set_hook(Box::new(|info| journal(&format!("panique : {info}"))));
    if args.iter().any(|a| a == "--chargement") {
        journal("icône de chargement : démarrage");
        #[cfg(windows)]
        chargement(PathBuf::from(args.iter().position(|a| a == "--dir").and_then(|i| args.get(i + 1)).cloned().unwrap_or_else(|| ".".into())));
        return;
    }
    journal(&format!("démarrage {:?}", &args[1..]));
    let val = |nom: &str| args.iter().position(|a| a == nom).and_then(|i| args.get(i + 1)).cloned();
    let des = args.iter().any(|a| a == "--desinstaller");
    // Mesure : --bench  (temps par étape pour une image de l'animation, à l'échelle indiquée par --echelle)
    if args.iter().any(|a| a == "--bench") {
        let e: f32 = val("--echelle").and_then(|s| s.parse().ok()).unwrap_or(2.0);
        let pack = Pack::ouvre(&PathBuf::from(val("--pack").unwrap_or_else(|| "assets/installation.pack".into()))).expect("pack");
        let polices = Polices::charge().expect("polices");
        let (mut t_dec, mut t_dess, mut t_conv) = (0.0, 0.0, 0.0);
        let n = 40;
        for k in 0..n {
            let t0 = Instant::now();
            let pr = prepare(&pack, &Demande { nom: "intro".into(), i: 100 + k, e, li: 720.0 }).expect("image");
            let (w, h, d) = (pr.w, pr.h, pr.d.clone());
            t_dec += t0.elapsed().as_secs_f64();
            let vue = Vue { des: false, image: Some((d.as_slice(), w, h)), largeur_image: 720.0, hauteur_canvas: HAUTEUR - 128.0, decalage_y: 0.0, opacite_canvas: 1.0, opacite_fond: 1.0,
                opacite_choix: val("--choix").and_then(|s| s.parse().ok()).unwrap_or(1.0), opacite_prog: 0.0, survol: None, appui: None, garde: true, texte: "", pourcent: 0.0 };
            let mut pm = Pixmap::new((FEN_L * e) as u32, (FEN_H * e) as u32).unwrap();
            let t1 = Instant::now();
            draw::dessine(&mut pm, &polices, &vue, e);
            t_dess += t1.elapsed().as_secs_f64();
            let t2 = Instant::now();
            let mut sortie = vec![0u8; pm.data().len()];
            for (d, s) in sortie.chunks_exact_mut(4).zip(pm.data().chunks_exact(4)) { d[0] = s[2]; d[1] = s[1]; d[2] = s[0]; d[3] = s[3]; }
            t_conv += t2.elapsed().as_secs_f64();
            std::hint::black_box(&sortie);
        }
        let f = 1000.0 / n as f64;
        eprintln!("échelle {e} : préparation (autre fil) {:.1} ms, dessin (fil de la fenêtre) {:.1} ms, conversion {:.1} ms par image", t_dec * f, t_dess * f, t_conv * f);
        return;
    }
    let dir = PathBuf::from(val("--dir").unwrap_or_else(|| ".".into()));
    let fichiers = Fichiers { dir };
    let exe_dir = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf)).unwrap_or_default();
    let maj = args.iter().any(|a| a == "--maj");
    let pack_nom = if des { "desinstallation.pack" } else if maj { "maj.pack" } else { "installation.pack" };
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

    journal("boucle d'événements");
    let Ok(boucle) = EventLoop::new() else {
        fichiers.ecrit("web", "ko");
        return;
    };
    let pack = Arc::new(pack);
    let trav = Some(lance_travailleur(pack.clone()));
    let mut appli = Appli {
        fichiers,
        des,
        maj,
        pack,
        polices,
        fenetre: None,
        #[cfg(not(windows))]
        surface: None,
        debut: Instant::now(),
        phase: if maj { Phase::Travail } else { Phase::Choix },
        t_clic: Instant::now(),
        t_fin: Instant::now(),
        garde: true,
        pourcent_recu: 0.0,
        affiche: 0.0,
        dernier_etat: Instant::now(),
        dernier_frame: Instant::now(),
        dernier_bilan: Instant::now(),
        dernier_avance: Instant::now(),
        tick: Instant::now(),
        souris: (0.0, 0.0),
        survol: None,
        appui: None,
        echelle: 1.0,
        trav,
        signature: None,
        pm: None,
        prete: None,
        demande: None,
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
    let t = el.unwrap_or(0.0);
    let vue = Vue {
        des,
        image: Some((&d, w, h)),
        largeur_image: if des { 480.0 } else { 720.0 },
        hauteur_canvas: hc,
        decalage_y: if travail && !des { -8.0 * adoucit(t / 1.8) } else { 0.0 },
        opacite_canvas: 1.0,
        opacite_fond: 1.0,
        opacite_choix: if travail { 1.0 - cl(t / 0.8) } else { 1.0 },
        opacite_prog: if travail { cl((t - 0.8) / 0.8) } else { 0.0 },
        survol: None,
        appui: None,
        garde: true,
        texte: if des { "Désinstallation…" } else { "Téléchargement…" },
        pourcent: pct.unwrap_or(0.0),
    };
    let e = 1.0;
    let mut pm = Pixmap::new((FEN_L * e) as u32, (FEN_H * e) as u32).unwrap();
    draw::dessine(&mut pm, polices, &vue, e);
    pm.save_png(sortie).expect("png");
}
