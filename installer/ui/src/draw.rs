//! Dessin de l'interface (boutons, interrupteur, barre de progression, texte) : mêmes dimensions et couleurs
//! que la maquette de l'animation. Tout est calculé en « points » de 480 × 600, puis mis à l'échelle de l'écran.
use ab_glyph::{point, Font, FontVec, PxScale, ScaleFont};
use tiny_skia::{Color, FillRule, Paint, PathBuilder, Pixmap, PixmapPaint, Stroke, Transform};

/// Contenu (animation, boutons, avancement).
pub const LARGEUR: f32 = 480.0;
pub const HAUTEUR: f32 = 600.0;
/// Fenêtre : le contenu au centre d'une zone transparente plus grande, où le fondu sombre s'estompe.
pub const FEN_L: f32 = 720.0;
pub const FEN_H: f32 = 800.0;
pub const DX: f32 = (FEN_L - LARGEUR) / 2.0;
pub const DY: f32 = (FEN_H - HAUTEUR) / 2.0;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Bouton {
    Non,
    Oui,
    Garde,
}

pub struct Polices {
    pub normale: FontVec,
    pub grasse: FontVec,
}

impl Polices {
    /// Segoe UI (toujours présente sous Windows) ; ailleurs, une police du système (pour les essais).
    pub fn charge() -> Option<Polices> {
        let windir = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
        let normales = [format!("{windir}\\Fonts\\segoeui.ttf"), "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf".into()];
        let grasses = [format!("{windir}\\Fonts\\seguisb.ttf"), format!("{windir}\\Fonts\\segoeuib.ttf"), "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf".into()];
        let lit = |l: &[String]| l.iter().find_map(|p| std::fs::read(p).ok().and_then(|b| FontVec::try_from_vec(b).ok()));
        let normale = lit(&normales)?;
        let grasse = lit(&grasses).or_else(|| lit(&normales))?;
        Some(Polices { normale, grasse })
    }
}

pub struct Vue<'a> {
    pub des: bool,
    /// Image de l'animation (RGBA) et sa taille.
    pub image: Option<(&'a [u8], u32, u32)>,
    /// Largeur de l'image en points (720 pour l'installation et la mise à jour, 480 pour la corbeille) ; elle est centrée sur le canvas.
    pub largeur_image: f32,
    pub hauteur_canvas: f32,
    pub decalage_y: f32,
    pub opacite_canvas: f32,
    pub opacite_fond: f32,
    pub opacite_choix: f32,
    pub opacite_prog: f32,
    pub survol: Option<Bouton>,
    pub appui: Option<Bouton>,
    pub garde: bool,
    pub texte: &'a str,
    pub pourcent: f32,
}

fn rgb(r: u8, g: u8, b: u8, a: f32) -> Color {
    Color::from_rgba8(r, g, b, (a.clamp(0.0, 1.0) * 255.0) as u8)
}

fn paint(c: Color) -> Paint<'static> {
    let mut p = Paint::default();
    p.set_color(c);
    p.anti_alias = true;
    p
}

fn rect_rond(x: f32, y: f32, w: f32, h: f32, r: f32) -> Option<tiny_skia::Path> {
    let mut pb = PathBuilder::new();
    let r = r.min(w / 2.0).min(h / 2.0);
    pb.move_to(x + r, y);
    pb.line_to(x + w - r, y);
    pb.quad_to(x + w, y, x + w, y + r);
    pb.line_to(x + w, y + h - r);
    pb.quad_to(x + w, y + h, x + w - r, y + h);
    pb.line_to(x + r, y + h);
    pb.quad_to(x, y + h, x, y + h - r);
    pb.line_to(x, y + r);
    pb.quad_to(x, y, x + r, y);
    pb.close();
    pb.finish()
}

/// Largeur d'un texte, en points.
pub fn largeur_texte(f: &FontVec, taille: f32, t: &str) -> f32 {
    let sf = f.as_scaled(PxScale::from(taille));
    let mut x = 0.0;
    let mut prec = None;
    for c in t.chars() {
        let g = sf.scaled_glyph(c);
        if let Some(p) = prec {
            x += sf.kern(p, g.id);
        }
        x += sf.h_advance(g.id);
        prec = Some(g.id);
    }
    x
}

/// Texte centré en `cx`, ligne de base `base` (en points), mis à l'échelle `e`.
fn texte(pm: &mut Pixmap, f: &FontVec, taille: f32, t: &str, cx: f32, base: f32, couleur: [u8; 3], op: f32, e: f32, aligne_gauche: bool) {
    let sf = f.as_scaled(PxScale::from(taille * e));
    let l = largeur_texte(f, taille * e, t);
    let mut x = if aligne_gauche { cx * e } else { cx * e - l / 2.0 };
    let y = base * e;
    let mut prec = None;
    let (w, h) = (pm.width() as i32, pm.height() as i32);
    let data = pm.data_mut();
    for c in t.chars() {
        let mut g = sf.scaled_glyph(c);
        if let Some(p) = prec {
            x += sf.kern(p, g.id);
        }
        g.position = point(x, y);
        let adv = sf.h_advance(g.id);
        prec = Some(g.id);
        x += adv;
        if let Some(o) = sf.font().outline_glyph(g) {
            let b = o.px_bounds();
            o.draw(|gx, gy, cov| {
                let px = b.min.x as i32 + gx as i32;
                let py = b.min.y as i32 + gy as i32;
                if px < 0 || py < 0 || px >= w || py >= h {
                    return;
                }
                let a = (cov * op).clamp(0.0, 1.0);
                let i = ((py * w + px) * 4) as usize;
                for k in 0..3 {
                    data[i + k] = (couleur[k] as f32 * a + data[i + k] as f32 * (1.0 - a)) as u8;
                }
                data[i + 3] = (255.0 * a + data[i + 3] as f32 * (1.0 - a)) as u8;
            });
        }
    }
}

fn eclaircit(c: [u8; 3], k: f32) -> [u8; 3] {
    [(c[0] as f32 * k).min(255.0) as u8, (c[1] as f32 * k).min(255.0) as u8, (c[2] as f32 * k).min(255.0) as u8]
}

/// Zones cliquables (x, y, largeur, hauteur) en points.
pub fn zone(hauteur_canvas: f32, b: Bouton) -> (f32, f32, f32, f32) {
    let bas = hauteur_canvas;
    let hbas = HAUTEUR - hauteur_canvas;
    let centre = bas + hbas / 2.0;
    match b {
        Bouton::Non => (36.0, centre - 28.0, 196.0, 56.0),
        Bouton::Oui => (248.0, centre - 28.0, 196.0, 56.0),
        Bouton::Garde => (44.0, centre - 100.0, 392.0, 58.0),
    }
}

/// Dessine toute la fenêtre dans `pm` (taille physique) avec l'échelle `e` (pixels par point).
fn dessine_contenu(pm: &mut Pixmap, p: &Polices, v: &Vue, e: f32) {

    let bas = v.hauteur_canvas;
    let hbas = HAUTEUR - bas;
    let centre = bas + hbas / 2.0;

    // Choix : [interrupteur] Annuler / Télécharger (ou Désinstaller)
    if v.opacite_choix > 0.01 {
        let o = v.opacite_choix;
        if v.des {
            let (x, y, w, h) = zone(bas, Bouton::Garde);
            let surv = v.survol == Some(Bouton::Garde);
            let c = if surv { [51, 51, 54] } else { [44, 44, 46] };
            if let Some(path) = rect_rond(x * e, y * e, w * e, h * e, 14.0 * e) {
                pm.fill_path(&path, &paint(rgb(c[0], c[1], c[2], o)), FillRule::Winding, Transform::identity(), None);
                let mut s = Stroke::default();
                s.width = e;
                pm.stroke_path(&path, &paint(rgb(58, 58, 60, o)), &s, Transform::identity(), None);
            }
            texte(pm, &p.grasse, 15.0, "Garder mes données", x + 16.0, y + 25.0, [245, 245, 247], o, e, true);
            texte(pm, &p.normale, 12.5, "Favoris, historique et réglages", x + 16.0, y + 44.0, [152, 152, 157], o, e, true);
            // interrupteur 46 × 28
            let (sx, sy) = (x + w - 16.0 - 46.0, y + (h - 28.0) / 2.0);
            let fond_sw = if v.garde { [48, 209, 88] } else { [72, 72, 74] };
            if let Some(path) = rect_rond(sx * e, sy * e, 46.0 * e, 28.0 * e, 14.0 * e) {
                pm.fill_path(&path, &paint(rgb(fond_sw[0], fond_sw[1], fond_sw[2], o)), FillRule::Winding, Transform::identity(), None);
            }
            let kx = sx + 2.0 + if v.garde { 18.0 } else { 0.0 };
            if let Some(ombre) = rect_rond((kx) * e, (sy + 3.0) * e, 24.0 * e, 24.0 * e, 12.0 * e) {
                pm.fill_path(&ombre, &paint(rgb(0, 0, 0, 0.25 * o)), FillRule::Winding, Transform::identity(), None);
            }
            if let Some(bouton) = rect_rond(kx * e, (sy + 2.0) * e, 24.0 * e, 24.0 * e, 12.0 * e) {
                pm.fill_path(&bouton, &paint(rgb(255, 255, 255, o)), FillRule::Winding, Transform::identity(), None);
            }
        }
        for (b, nom) in [(Bouton::Non, "Annuler"), (Bouton::Oui, if v.des { "Désinstaller" } else { "Télécharger" })] {
            let (x, y, w, h) = zone(bas, b);
            let (x, y, w, h) = if v.appui == Some(b) { (x + w * 0.015, y + h * 0.015, w * 0.97, h * 0.97) } else { (x, y, w, h) };
            let mut c = match b {
                Bouton::Non => [44, 44, 46],
                _ if v.des => [255, 69, 58],
                _ => [10, 132, 255],
            };
            if v.survol == Some(b) {
                c = eclaircit(c, 1.12);
            }
            if let Some(path) = rect_rond(x * e, y * e, w * e, h * e, h / 2.0 * e) {
                pm.fill_path(&path, &paint(rgb(c[0], c[1], c[2], o)), FillRule::Winding, Transform::identity(), None);
                if b == Bouton::Non {
                    let mut s = Stroke::default();
                    s.width = e;
                    pm.stroke_path(&path, &paint(rgb(70, 70, 74, o)), &s, Transform::identity(), None);
                }
            }
            let col = if b == Bouton::Non { [245, 245, 247] } else { [255, 255, 255] };
            texte(pm, &p.grasse, 18.0, nom, x + w / 2.0, y + h / 2.0 + 6.5, col, o, e, false);
        }
    }

    // Avancement : texte, barre 300 × 6, pourcentage.
    if v.opacite_prog > 0.01 {
        let o = v.opacite_prog;
        texte(pm, &p.normale, 16.0, v.texte, LARGEUR / 2.0, centre - 12.0, [245, 245, 247], o, e, false);
        let (bx, by, bw, bh) = ((LARGEUR - 300.0) / 2.0, centre - 2.0, 300.0, 6.0);
        if let Some(path) = rect_rond(bx * e, by * e, bw * e, bh * e, 3.0 * e) {
            pm.fill_path(&path, &paint(rgb(58, 58, 60, o)), FillRule::Winding, Transform::identity(), None);
        }
        let rempli = (bw * (v.pourcent / 100.0).clamp(0.0, 1.0)).max(0.0);
        if rempli >= 1.0 {
            if let Some(path) = rect_rond(bx * e, by * e, rempli * e, bh * e, 3.0 * e) {
                pm.fill_path(&path, &paint(rgb(10, 132, 255, o)), FillRule::Winding, Transform::identity(), None);
            }
        }
        texte(pm, &p.normale, 13.0, &format!("{} %", v.pourcent.round() as i32), LARGEUR / 2.0, centre + 24.0, [152, 152, 157], o, e, false);
    }
}

fn premultiplie(d: &[u8]) -> Vec<u8> {
    // Les images de l'animation sont opaques : rien à multiplier.
    d.to_vec()
}

/// Pose l'image de l'animation (sans copie), centrée sur le canvas, avec décalage vertical et fondu éventuels.
/// L'image peut être plus grande que le canvas (720 × 672 points) : elle déborde sur la marge transparente de la fenêtre.
fn dessine_image(pm: &mut Pixmap, v: &Vue, e: f32) {
    if let Some((d, w, h)) = v.image {
        if let Some(src) = tiny_skia::PixmapRef::from_bytes(d, w, h) {
            let mut k = (v.largeur_image * e) / w as f32;
            if (k - 1.0).abs() < 0.002 {
                k = 1.0; // déjà à la bonne taille : simple copie
            }
            let hi = h as f32 * k / e; // hauteur de l'image en points
            let (ox, oy) = ((DX + LARGEUR / 2.0 - v.largeur_image / 2.0) * e, (DY + v.hauteur_canvas / 2.0 - hi / 2.0) * e);
            let mut pp = PixmapPaint::default();
            pp.opacity = v.opacite_canvas.clamp(0.0, 1.0);
            pp.quality = tiny_skia::FilterQuality::Bilinear;
            pm.draw_pixmap(0, 0, src, &pp, Transform::from_row(k, 0.0, 0.0, k, ox, oy + v.decalage_y * e), None);
        }
    }
}

thread_local! {
    /// Le fondu sombre ne change que pendant le fondu de sortie : on le garde tout fait (taille, hauteur du canvas → image).
    static FOND: std::cell::RefCell<Option<(u32, u32, u32, Pixmap)>> = const { std::cell::RefCell::new(None) };
}

fn degrade(pm: &mut Pixmap, o: f32, hauteur_canvas: f32, e: f32) {
    let stop = |t: f32, a: f32| tiny_skia::GradientStop::new(t, Color::from_rgba(0.0, 0.0, 0.0, (a * o).clamp(0.0, 1.0)).unwrap());
    let c = tiny_skia::Point::from_xy(FEN_L / 2.0 * e, (DY + hauteur_canvas / 2.0 + 10.0) * e);
    if let Some(sh) = tiny_skia::RadialGradient::new(
        c,
        c,
        (FEN_L / 2.0) * e * 1.02,
        vec![stop(0.0, 0.78), stop(0.35, 0.7), stop(0.6, 0.42), stop(0.82, 0.14), stop(1.0, 0.0)],
        tiny_skia::SpreadMode::Pad,
        Transform::identity(),
    ) {
        let mut pt = Paint::default();
        pt.shader = sh;
        if let Some(r) = tiny_skia::Rect::from_xywh(0.0, 0.0, FEN_L * e, FEN_H * e) {
            pm.fill_rect(r, &pt, Transform::identity(), None);
        }
    }
}

/// Dessine toute la fenêtre (transparente) : fondu sombre derrière, puis le contenu au centre.
/// `pm` fait FEN_L × FEN_H points ; `e` = pixels par point.
pub fn dessine(pm: &mut Pixmap, p: &Polices, v: &Vue, e: f32) {
    // Fondu sombre : plus foncé au centre, de plus en plus transparent vers les bords (aucun bord visible).
    let o = v.opacite_fond.clamp(0.0, 1.0);
    if o >= 0.999 {
        let cle = (pm.width(), pm.height(), v.hauteur_canvas.to_bits());
        FOND.with(|c| {
            let mut c = c.borrow_mut();
            if c.as_ref().map(|x| (x.0, x.1, x.2)) != Some(cle) {
                if let Some(mut f) = Pixmap::new(cle.0, cle.1) {
                    degrade(&mut f, 1.0, v.hauteur_canvas, e);
                    *c = Some((cle.0, cle.1, cle.2, f));
                }
            }
            match c.as_ref() {
                Some(x) => pm.data_mut().copy_from_slice(x.3.data()),
                None => pm.fill(Color::TRANSPARENT),
            }
        });
    } else {
        pm.fill(Color::TRANSPARENT);
        if o > 0.01 {
            degrade(pm, o, v.hauteur_canvas, e);
        }
    }
    // L'image se pose directement dans la fenêtre (elle déborde du contenu) ; boutons et avancement viennent par-dessus.
    dessine_image(pm, v, e);
    if v.opacite_choix <= 0.01 && v.opacite_prog <= 0.01 {
        return;
    }
    if let Some(mut contenu) = Pixmap::new((LARGEUR * e) as u32, (HAUTEUR * e) as u32) {
        dessine_contenu(&mut contenu, p, v, e);
        pm.draw_pixmap((DX * e) as i32, (DY * e) as i32, contenu.as_ref(), &PixmapPaint::default(), Transform::identity(), None);
    }
}
