// Construit la fenêtre native de l'installateur et du désinstalleur (installer/ui, en Rust).
// À lancer avant « tauri build » (le désinstalleur l'embarque) et avant l'installateur en ligne.
// Les images de l'animation (installer/ui/assets/*.pack) sont déjà prêtes : tools/anim/rendre.mjs les recalcule.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const racine = resolve(import.meta.dirname, '..');
execFileSync('cargo', ['build', '--release', '--manifest-path', join(racine, 'installer/ui/Cargo.toml')], { stdio: 'inherit', cwd: join(racine, 'installer/ui') }); // cwd : cargo lit .cargo/config.toml du dossier courant, pas de celui du manifeste
const exe = join(racine, 'installer/ui/target/release/wafari-ui.exe');
if (process.platform === 'win32' && !existsSync(exe)) throw new Error(`Fenêtre native introuvable : ${exe}`);
console.log(`Fenêtre native : ${exe}`);
