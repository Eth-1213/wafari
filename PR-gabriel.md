# Installateur, désinstalleur et mise à jour en fenêtre native animée

## Ce que ça change
- **Fenêtre native sans bordures** (`installer/ui`, Rust) : animation du logo en images pré-calculées, boutons en pilule « Annuler / Télécharger », fenêtre fixe (non déplaçable), icône de chargement dès le lancement.
- **Installateur en ligne** (`installer/web.nsi`) : pourcentage réel du téléchargement, version ARM64 choisie automatiquement quand elle existe dans la release.
- **Désinstalleur** : corbeille animée pendant toute l'opération, interrupteur « Garder mes données » (les données ne sont supprimées que si la case est décochée).
- **Mise à jour** : même fenêtre, flèche animée.
- **Outils** : `tools/anim/rendre.mjs` (rendu des animations), scripts de publication x64 / ARM64, cache de compilation Rust dans les workflows.

## À savoir avant de fusionner
- Conflit probable sur `.github/workflows/build-browser.yml` et `check.yml` (cache Rust déjà ajouté sur `main`) : garder la version de cette branche, qui ajoute aussi `installer/ui` au cache.
- Les animations (`installer/ui/assets/*.pack`, environ 30 Mo) sont versionnées.
- Les images ARM64 ne sont pas publiées par ce changement ; elles se construisent avec `scripts/release-arm64.mjs`.

## Test
- Compilation vérifiée pour `x86_64-pc-windows-msvc` et `aarch64-pc-windows-msvc`.
- Installation, mise à jour et désinstallation essayées sur une machine virtuelle Windows ARM64 (x64 émulé).
