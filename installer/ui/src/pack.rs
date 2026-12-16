//! Lecture des fichiers .pack (images JPEG de l'animation, voir tools/anim/rendre.mjs).
use std::fs;
use std::path::Path;

pub struct Segment {
    pub largeur: u32,
    pub hauteur: u32,
    pub fps: f32,
    /// (début, taille) de chaque image JPEG dans `donnees`.
    pub images: Vec<(usize, usize)>,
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
                images.push((o, l));
                o += l;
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

    /// Décode une image en RGBA (alpha = 255).
    pub fn image(&self, nom: &str, i: usize) -> Option<(u32, u32, Vec<u8>)> {
        let s = self.segment(nom)?;
        let (o, l) = *s.images.get(i.min(s.images.len().saturating_sub(1)))?;
        let mut dec = jpeg_decoder::Decoder::new(&self.donnees[o..o + l]);
        let px = dec.decode().ok()?;
        let info = dec.info()?;
        let mut rgba = Vec::with_capacity(px.len() / 3 * 4);
        match info.pixel_format {
            jpeg_decoder::PixelFormat::RGB24 => {
                for c in px.chunks_exact(3) {
                    rgba.extend_from_slice(&[c[0], c[1], c[2], 255]);
                }
            }
            jpeg_decoder::PixelFormat::L8 => {
                for &g in &px {
                    rgba.extend_from_slice(&[g, g, g, 255]);
                }
            }
            _ => return None,
        }
        Some((info.width as u32, info.height as u32, rgba))
    }
}
