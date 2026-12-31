# Wafari

Navigateur léger pour Windows, avec une interface inspirée de Safari et des protections actives par défaut.

Ce dépôt ([Eth-1213/wafari](https://github.com/Eth-1213/wafari)) est un fork de [Gmo657/wafari](https://github.com/Gmo657/wafari). La version indiquée dans le code de cette branche est **1.4.3** (`package.json`, `src-tauri/tauri.conf.json`).

## Fonctions

- Barre unifiée, onglets, barre latérale, page de départ avec favoris et « Fréquemment visités »
- Historique et signets conservés localement
- Navigation privée par onglet (session InPrivate de WebView2 : les pages visitées n'entrent pas dans l'historique, et l'onglet n'est pas restauré)
- Bouclier de protections : blocage réseau des traqueurs et des publicités (désactivable par site), compteur en direct, HTTPS par défaut, paramètres de suivi retirés des adresses. Les listes EasyList, EasyPrivacy et Liste FR sont téléchargées au démarrage ; une liste réduite intégrée sert de secours
- Mode lecture, recherche dans la page, recherche rapide (Ctrl+K), raccourcis clavier (une partie reste active quand la page a le focus)
- Liste de lecture, téléchargements (dossier Téléchargements), zoom, mode nuit par site
- Coffre de mots de passe local, protégé par un code
- Interface claire ou sombre selon le système, ou thème forcé dans les réglages
- Mises à jour proposées, jamais installées sans un clic

## Moteur

Wafari s'appuie sur WebView2, le moteur déjà présent dans Windows 10 et 11. Les sites s'ouvrent dans des WebView natives intégrées à la fenêtre, ce qui permet aussi d'afficher les pages qui interdisent l'intégration en iframe.

## Installation

Voir [INSTALLATION.md](INSTALLATION.md).

L'installateur publié du projet d'origine : [Releases de Gmo657/wafari](https://github.com/Gmo657/wafari/releases/latest). L'installateur en ligne et les mises à jour de ce code lisent ce dépôt d'origine (`latest.json`, `Installer-Wafari.exe`).

Les [Releases de ce fork](https://github.com/Eth-1213/wafari/releases/latest) peuvent être en retard sur le code de `main`. Pour obtenir la version 1.4.3 de cette branche, compiler depuis les sources.

L'installation se fait pour l'utilisateur courant, sans droits administrateur.

Wafari est un projet indépendant : il n'est pas affilié à Apple, et Safari est une marque d'Apple.

## Compilation

Prérequis, sur Windows : [Node.js](https://nodejs.org/) (la CI utilise Node 20), [Rust](https://rustup.rs/) (chaîne MSVC), les outils de compilation C++ de Visual Studio (« Desktop development with C++ ») et WebView2.

La fenêtre native de l'installateur doit être construite avant l'application : `src-tauri/tauri.conf.json` l'embarque dans le désinstalleur.

```bash
npm install
node scripts/build-ui.mjs
npm run tauri build
```

`npm run build` lance la même construction que `npm run tauri build`. Pour ouvrir l'application sans produire d'installeur : `npm run dev` (après `npm install` et `node scripts/build-ui.mjs`).

L'installeur NSIS (`Wafari_<version>_x64-setup.exe`) est produit dans `src-tauri/target/release/bundle/nsis/`.

## Scripts

- `scripts/build-ui.mjs` : compile `installer/ui` (fenêtre native de l'installateur, du désinstalleur et de la mise à jour)
- `scripts/web-installer.mjs` : produit `Installer-Wafari.exe`, qui télécharge ensuite la dernière version. À lancer après une première construction Tauri (NSIS / `makensis`). Dossier de sortie optionnel
- `scripts/release.mjs` : construit la fenêtre native, signe l'installeur NSIS, écrit `latest.json` et appelle l'installateur en ligne. Les fichiers sont rangés dans `releases/v<version>/`. La clé de signature vient de `TAURI_SIGNING_PRIVATE_KEY` ou de `~/.tauri/wafari.key`
- `scripts/release-arm64.mjs` : même préparation pour Windows ARM64 (`Wafari_<version>_arm64-setup.exe`). Prérequis indiqués en tête du script (`nsis`, `llvm`, cible `aarch64-pc-windows-msvc`, `cargo-xwin`). Ce script ne publie rien

`WAFARI_REPO` permet de pointer l'installateur en ligne et `latest.json` vers un autre dépôt (essais sur un fork).

## Structure

- `dist/` : interface (HTML, CSS, JavaScript)
- `src-tauri/` : application Rust, configuration, icônes
- `src-tauri/src/blocker.rs` : liste de secours et règles de blocage réseau
- `src-tauri/src/blocker.js` : masquage des emplacements publicitaires
- `src-tauri/src/filters.rs` : listes EasyList, EasyPrivacy et Liste FR
- `src-tauri/src/native.rs` : intégration WebView2 (historique, raccourcis, blocage)
- `src-tauri/src/autofill.js` : détection des champs de connexion pour le coffre
- `src-tauri/src/maj.rs` : fenêtre native de mise à jour
- `installer/` : installateur en ligne (`web.nsi`, `telecharger.ps1`) et fenêtre native (`installer/ui/`)
- `scripts/` : construction de l'interface native, de l'installateur et des versions
- `tools/` : aperçu local de l'interface, calcul des fonds et des images de l'installateur
- `latest.json` : manifeste lu par les mises à jour (dans le projet d'origine, sur la branche `main`)
- `favoris.json` : liste de favoris lue depuis le dépôt d'origine

## Licence

GNU General Public License v3.0, voir [LICENSE](LICENSE).
