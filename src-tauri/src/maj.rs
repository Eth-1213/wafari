//! Écran de mise à jour sans bordures : la même fenêtre native que l'installateur (wafari-ui.exe --maj).
//! L'appli la lance, lui donne l'avancement du téléchargement (fichier « etat ») et attend qu'elle ait fini
//! de s'afficher (fichier « act_pret ») avant de lancer l'installation. Si quoi que ce soit échoue,
//! la page garde l'ancien écran de mise à jour dans la fenêtre de l'appli.
use std::fs;
use std::path::PathBuf;
use std::time::{Duration, Instant};

fn dossier() -> PathBuf {
    std::env::temp_dir().join("wafari-maj")
}

fn ecrit(nom: &str, contenu: &str) {
    let _ = fs::write(dossier().join(nom), contenu);
}

/// Lance la fenêtre de mise à jour. Vrai si elle est bien affichée.
#[tauri::command]
pub fn maj_fenetre() -> bool {
    lance().unwrap_or(false)
}

fn lance() -> Option<bool> {
    if !cfg!(windows) {
        return Some(false);
    }
    let racine = std::env::current_exe().ok()?.parent()?.join("uninstall");
    let tmp = dossier();
    let _ = fs::remove_dir_all(&tmp);
    fs::create_dir_all(&tmp).ok()?;
    // On travaille sur une copie : l'installateur va remplacer le dossier de l'appli pendant que la fenêtre est ouverte.
    fs::copy(racine.join("wafari-ui.exe"), tmp.join("wafari-ui.exe")).ok()?;
    fs::copy(racine.join("maj.pack"), tmp.join("maj.pack")).ok()?;
    let mut enfant = std::process::Command::new(tmp.join("wafari-ui.exe")).arg("--maj").arg("--dir").arg(&tmp).spawn().ok()?;
    let debut = Instant::now();
    while debut.elapsed() < Duration::from_secs(8) {
        match fs::read_to_string(tmp.join("web")).unwrap_or_default().trim() {
            "ok" => return Some(true),
            "ko" => break,
            _ => {}
        }
        if let Ok(Some(_)) = enfant.try_wait() {
            return Some(false);
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    ecrit("stop", "1");
    let _ = enfant.kill();
    Some(false)
}

/// Avancement (0 à 100) à afficher.
#[tauri::command]
pub fn maj_etat(pct: f32) {
    ecrit("etat", &format!("{}", pct.clamp(0.0, 100.0).round()));
}

/// Vrai quand la fenêtre a fini son affichage (on peut lancer l'installation).
#[tauri::command]
pub fn maj_pret() -> bool {
    dossier().join("act_pret").exists()
}

/// Ferme la fenêtre (échec de la mise à jour).
#[tauri::command]
pub fn maj_stop() {
    ecrit("stop", "1");
}
