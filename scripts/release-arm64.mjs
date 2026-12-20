// Crée la version Windows ARM64 (PC Snapdragon, Surface Pro X…) depuis un Mac (ou un PC) et prépare les fichiers à publier.
// Usage : node scripts/release-arm64.mjs
//
// À installer une fois (Mac) :
//   brew install nsis llvm
//   rustup target add aarch64-pc-windows-msvc
//   cargo install --locked cargo-xwin        (télécharge tout seul le SDK Windows)
// La clé de signature des mises à jour vient de TAURI_SIGNING_PRIVATE_KEY ou de ~/.tauri/wafari.key
// (comme release.mjs ; elle n'est jamais affichée ni copiée).
//
// Ce script ne publie rien : il écrit releases/v<version>/ (Wafari_<version>_arm64-setup.exe, .sig, latest.json fusionné
// avec la ligne x64) et affiche la commande « gh release upload » à lancer quand tu veux publier.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8'));
const repo = process.env.WAFARI_REPO ?? 'https://github.com/Gmo657/wafari';
const cible = 'aarch64-pc-windows-msvc';

const absent = (cmd, args = ['--version']) => spawnSync(cmd, args, { stdio: 'ignore' }).status !== 0;
if (absent('cargo-xwin', ['--version']) && absent('cargo', ['xwin', '--version'])) {
  console.error('cargo-xwin est introuvable : cargo install --locked cargo-xwin');
  process.exit(1);
}
if (process.platform !== 'win32' && absent('makensis', ['-VERSION'])) {
  console.error('makensis est introuvable : brew install nsis');
  process.exit(1);
}

let cle = process.env.TAURI_SIGNING_PRIVATE_KEY;
if (!cle) {
  const fichier = join(homedir(), '.tauri/wafari.key');
  if (!existsSync(fichier)) {
    console.error('Clé de signature introuvable : définir TAURI_SIGNING_PRIVATE_KEY ou créer ~/.tauri/wafari.key.');
    process.exit(1);
  }
  cle = readFileSync(fichier, 'utf8').trim();
}

// 1. Fenêtre native de l'installateur et du désinstalleur, en ARM64. Le fichier est posé à l'endroit où tauri.conf.json
//    l'attend (installer/ui/target/release/wafari-ui.exe) : le désinstalleur de cette version l'embarque.
const ui = join(root, 'installer/ui');
execFileSync('cargo', ['xwin', 'build', '--release', '--target', cible, '--manifest-path', join(ui, 'Cargo.toml')], { stdio: 'inherit', cwd: ui });
mkdirSync(join(ui, 'target/release'), { recursive: true });
copyFileSync(join(ui, 'target', cible, 'release/wafari-ui.exe'), join(ui, 'target/release/wafari-ui.exe'));

// 2. Wafari et son installeur (NSIS), signés pour la mise à jour automatique.
execFileSync('npm', ['run', 'tauri', 'build', '--', '--runner', 'cargo-xwin', '--target', cible, '--bundles', 'nsis'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    CARGO_BUILD_JOBS: process.env.CARGO_BUILD_JOBS ?? '4',
    TAURI_SIGNING_PRIVATE_KEY: cle,
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ?? '',
  },
});

const nom = `Wafari_${version}_arm64-setup.exe`;
const construit = join(root, 'src-tauri/target', cible, 'release/bundle/nsis', nom);
if (!existsSync(construit)) throw new Error(`Installeur ARM64 introuvable : ${construit}`);
const sortie = join(root, 'releases', `v${version}`);
mkdirSync(sortie, { recursive: true });
copyFileSync(construit, join(sortie, nom));
copyFileSync(`${construit}.sig`, join(sortie, `${nom}.sig`));

// 3. latest.json : on garde la ligne x64 (déjà publiée par la construction principale) et on ajoute windows-aarch64.
let latest = null;
const local = join(sortie, 'latest.json');
if (existsSync(local)) latest = JSON.parse(readFileSync(local, 'utf8'));
else {
  try { const r = await fetch(`${repo.replace('https://github.com/', 'https://raw.githubusercontent.com/')}/main/latest.json`); if (r.ok) latest = await r.json(); } catch { /* pas de réseau : on repart de zéro */ }
}
latest ??= { version, pub_date: new Date().toISOString(), platforms: {} };
latest.platforms['windows-aarch64'] = {
  signature: readFileSync(`${construit}.sig`, 'utf8').trim(),
  url: `${repo}/releases/download/v${version}/${nom}`,
};
writeFileSync(local, JSON.stringify(latest, null, 2));
if (!latest.platforms['windows-x86_64']) console.warn('\nAttention : latest.json ne contient pas encore la ligne windows-x86_64 (publie d\'abord la version x64).');

console.log(`\nFichiers ARM64 : ${sortie}`);
console.log(`Pour publier (quand tu es prêt) :
  1. gh release upload v${version} "${join(sortie, nom)}" --clobber -R ${repo.replace('https://github.com/', '')}
  2. copier ${local} à la racine du dépôt (latest.json), puis commit et push sur main : c'est ce fichier que les mises à jour lisent.`);
