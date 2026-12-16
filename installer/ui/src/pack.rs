//! Lecture des fichiers .pack (images JPEG de l'animation, voir tools/anim/rendre.mjs).
use std::fs;
use std::path::Path;

pub struct Segment {
    pub largeur: u32,
    pub hauteur: u32,
    pub fps: f32,
    /// Pour chaque image : (début, taille) du JPEG de la couleur et du JPEG de l'opacité dans `donnees`.
    pub images: Vec<((usize, usize), (usize, usize))>,
}

pub struct Pack {
    donnees: Vec<u8>,
    segments: Vec<(String, Segment)>,
}

impl Pack {
    pub fn ouvre(chemin: &Path) -> Result<Pack, String> {
        let d = fs::read(chemin).map_err(|e| format!("lecture : {e}"))?;
        if d.len() < 8 || &d[..4] != b"WAFP" {
            return Err("fichier .pack invalide".into());
        }
        let u32_at = |o: usize| -> Result<u32, String> {
            d.get(o..o + 4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]])).ok_or("fichier tronqué".to_string())
        };
        let n = u32_at(4)? as usize;
        let mut o = 8;
        let mut segments = Vec::new();
        for _ in 0..n {
            let nom = String::from_utf8_lossy(d.get(o..o + 16).ok_or("tronqué")?).trim_end_matches('\0').to_string();
            let (largeur, hauteur, fps, nb) = (u32_at(o + 16)?, u32_at(o + 20)?, u32_at(o + 24)?, u32_at(o + 28)? as usize);
            o += 32;
            let mut images = Vec::with_capacity(nb);
            for _ in 0..nb {
                let l = u32_at(o)? as usize;
                o += 4;
                if o + l > d.len() {
                    return Err("fichier tronqué".into());
                }
                let couleur = (o, l);
                o += l;
                let l2 = u32_at(o)? as usize;
                o += 4;
                if o + l2 > d.len() {
                    return Err("fichier tronqué".into());
                }
                images.push((couleur, (o, l2)));
                o += l2;
            }
            // Les segments « en boucle » stockent des millièmes d'image par seconde.
            let fps = if fps > 1000 { fps as f32 / 1000.0 } else { fps as f32 };
            segments.push((nom, Segment { largeur, hauteur, fps, images }));
        }
        Ok(Pack { donnees: d, segments })
    }

    pub fn segment(&self, nom: &str) -> Option<&Segment> {
        self.segments.iter().find(|(n, _)| n == nom).map(|(_, s)| s)
    }

    fn decode(&self, (o, l): (usize, usize)) -> Option<(u32, u32, Vec<u8>)> {
        let mut dec = jpeg_decoder::Decoder::new(&self.donnees[o..o + l]);
        let px = dec.decode().ok()?;
        let info = dec.info()?;
        match info.pixel_format {
            jpeg_decoder::PixelFormat::RGB24 | jpeg_decoder::PixelFormat::L8 => Some((info.width as u32, info.height as u32, px)),
            _ => None,
        }
    }

    /// Décode une image en RGBA « prémultiplié » (couleur déjà multipliée par l'opacité, comme l'attend tiny-skia).
    pub fn image(&self, nom: &str, i: usize) -> Option<(u32, u32, Vec<u8>)> {
        let s = self.segment(nom)?;
        let (couleur, masque) = *s.images.get(i.min(s.images.len().saturating_sub(1)))?;
        let (w, h, rgb) = self.decode(couleur)?;
        let (_, _, m) = self.decode(masque)?;
        let (rgb_par_px, m_par_px) = (rgb.len() / (w as usize * h as usize), m.len() / (w as usize * h as usize));
        let mut rgba = Vec::with_capacity(w as usize * h as usize * 4);
        for k in 0..(w as usize * h as usize) {
            let a = m[k * m_par_px];
            let (r, g, b) = if rgb_par_px == 3 { (rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2]) } else { (rgb[k], rgb[k], rgb[k]) };
            // Le JPEG peut dépasser un peu l'opacité : on garde la couleur sous l'opacité.
            rgba.extend_from_slice(&[r.min(a), g.min(a), b.min(a), a]);
        }
        Some((w, h, rgba))
    }
}
