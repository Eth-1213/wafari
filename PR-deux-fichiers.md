# Release en 2 fichiers (latest.json lu dans le dépôt)

## Ce que ça change
- La release ne contient plus que `Installer-Wafari.exe` et `Wafari_<version>_x64-setup.exe` (plus de `.sig`, de `latest.json` ni de `SHA256SUMS.txt`). La signature reste écrite dans `latest.json`.
- `latest.json` est publié à la racine du dépôt par la construction (commit automatique après la release). L'appli (`tauri.conf.json`) et l'installateur en ligne le lisent à `https://raw.githubusercontent.com/Gmo657/wafari/main/latest.json`.
- `scripts/release-arm64.mjs` lit et indique ce `latest.json` du dépôt.

## À savoir avant de fusionner
- **Les Wafari déjà installés** lisent encore l'ancienne adresse (`releases/latest/download/latest.json`). Une fois la nouvelle release publiée sans ce fichier, ils ne verront plus les mises à jour : il faudra réinstaller une fois avec le nouvel installateur.
- Le workflow pousse un commit sur `main` : à vérifier si la branche est protégée (sinon l'étape « Publier latest.json » échoue ; la release, elle, est déjà créée).
- Raw GitHub peut garder le fichier quelques minutes en cache.
- Premier lancement : `latest.json` n'existe pas encore dans le dépôt ; il apparaît après la première construction qui suit la fusion.

## Test
Syntaxe vérifiée (YAML, JSON, scripts, compilation NSIS). Pas encore essayé de bout en bout : la première construction après fusion le montrera.
