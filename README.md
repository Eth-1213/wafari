# Wafari

Navigateur léger pour Windows, avec une interface inspirée de Safari et des protections actives par défaut.

## Fonctions

- Barre unifiée, onglets, barre latérale, page de départ avec favoris
- Historique et signets conservés localement
- Navigation privée par onglet (session InPrivate, rien n'est enregistré)
- Bouclier de protections : blocage réseau des traqueurs et des publicités (désactivable par site), compteur en direct, HTTPS par défaut, paramètres de suivi retirés des adresses
- Mode lecture, recherche dans la page, recherche instantanée, raccourcis clavier (actifs aussi quand la page a le focus)
- Interface claire ou sombre selon le système

## Moteur

Wafari s'appuie sur WebView2, le moteur déjà présent dans Windows 10 et 11. Les sites s'ouvrent dans des WebView natives intégrées à la fenêtre, ce qui permet aussi d'afficher les pages qui interdisent l'intégration en iframe.

## Installation

Télécharger le dernier installeur : [Releases](../../releases/latest)

L'installation se fait pour l'utilisateur courant, sans droits administrateur.

Wafari est un projet indépendant : il n'est pas affilié à Apple, et Safari est une marque d'Apple.

## Compilation

```bash
npm install
npm run tauri build
```

L'installeur est produit dans `src-tauri/target/release/bundle/nsis/`.

## Structure

- `dist/` : interface (HTML, CSS, JavaScript)
- `src-tauri/` : application Rust, configuration, icônes
- `src-tauri/src/blocker.rs` : liste et règles de blocage réseau
- `src-tauri/src/blocker.js` : masquage des emplacements publicitaires
- `src-tauri/src/native.rs` : intégration WebView2 (historique, raccourcis, blocage)

## Licence

GNU General Public License v3.0, voir [LICENSE](LICENSE).
