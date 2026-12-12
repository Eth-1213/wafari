//! Bloqueur de publicités : listes EasyList, EasyPrivacy et Liste FR, lues par le moteur
//! adblock-rust. Tant qu'aucune liste n'est disponible, blocker.rs sert de secours.

use crate::blocker;
use adblock::{
    lists::{FilterSet, ParseOptions},
    request::Request,
    Engine,
};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{PoisonError, RwLock},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

const LISTS: &[(&str, &str)] = &[
    ("easylist.txt", "https://easylist.to/easylist/easylist.txt"),
    (
        "easyprivacy.txt",
        "https://easylist.to/easylist/easyprivacy.txt",
    ),
    (
        "liste_fr.txt",
        "https://easylist-downloads.adblockplus.org/liste_fr.txt",
    ),
];
const MAX_AGE: Duration = Duration::from_secs(3 * 24 * 3600);

struct Loaded {
    engine: Engine,
    status: Status,
}

#[derive(Clone, Default, serde::Serialize)]
pub struct Status {
    pub rules: usize,
    /// Date de la liste la plus ancienne, en secondes depuis 1970.
    pub updated: u64,
}

static LOADED: RwLock<Option<Loaded>> = RwLock::new(None);

pub fn status() -> Status {
    let loaded = LOADED.read().unwrap_or_else(PoisonError::into_inner);
    loaded
        .as_ref()
        .map(|l| l.status.clone())
        .unwrap_or_default()
}

fn modified(path: &Path) -> Option<SystemTime> {
    fs::metadata(path).and_then(|m| m.modified()).ok()
}

fn install(dir: &Path) {
    let mut set = FilterSet::new(false);
    let mut rules = 0;
    let mut oldest: Option<SystemTime> = None;
    for (name, _) in LISTS {
        let path = dir.join(name);
        let Ok(text) = fs::read_to_string(&path) else {
            continue;
        };
        rules += text
            .lines()
            .filter(|l| !l.is_empty() && !l.starts_with('!') && !l.starts_with('['))
            .count();
        if let Some(date) = modified(&path) {
            oldest = Some(oldest.map_or(date, |o| o.min(date)));
        }
        set.add_filter_list(text, ParseOptions::default());
    }
    if rules == 0 {
        return;
    }
    let updated = oldest
        .and_then(|d| d.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs());
    let engine = Engine::new_with_filter_set(set);
    *LOADED.write().unwrap_or_else(PoisonError::into_inner) = Some(Loaded {
        engine,
        status: Status { rules, updated },
    });
}

fn download(url: &str) -> Option<String> {
    let text = ureq::get(url)
        .timeout(Duration::from_secs(60))
        .call()
        .ok()?
        .into_string()
        .ok()?;
    // Une page d'erreur ne doit pas remplacer une liste valide.
    (text.starts_with("[Adblock") && text.len() > 10_000).then_some(text)
}

/// Télécharge les listes absentes ou trop anciennes (toutes si `force`).
pub fn update(dir: &Path, force: bool) -> bool {
    let _ = fs::create_dir_all(dir);
    let mut changed = false;
    for (name, url) in LISTS {
        let path = dir.join(name);
        let fresh = modified(&path)
            .and_then(|d| d.elapsed().ok())
            .is_some_and(|age| age < MAX_AGE);
        if fresh && !force {
            continue;
        }
        if let Some(text) = download(url) {
            changed |= fs::write(&path, text).is_ok();
        }
    }
    if changed {
        install(dir);
    }
    changed
}

/// Au démarrage : listes déjà sur le disque, puis mise à jour, sans bloquer la fenêtre.
pub fn start(dir: PathBuf) {
    std::thread::spawn(move || {
        install(&dir);
        update(&dir, false);
    });
}

pub fn should_block(page: &str, url: &str, kind: &str) -> bool {
    let loaded = LOADED.read().unwrap_or_else(PoisonError::into_inner);
    let Some(loaded) = loaded.as_ref() else {
        return blocker::should_block(page, url);
    };
    Request::new(url, page, kind, "get")
        .map(|request| loaded.engine.check_network_request(&request).should_block())
        .unwrap_or(false)
}

/// Règles CSS qui masquent les emplacements publicitaires propres à cette page.
pub fn cosmetic_css(page: &str) -> String {
    let loaded = LOADED.read().unwrap_or_else(PoisonError::into_inner);
    let Some(loaded) = loaded.as_ref() else {
        return String::new();
    };
    // Une règle par sélecteur : un sélecteur refusé par le navigateur n'annule pas les autres.
    loaded
        .engine
        .url_cosmetic_resources(page)
        .hide_selectors
        .iter()
        .map(|selector| format!("{selector}{{display:none!important}}\n"))
        .collect()
}
