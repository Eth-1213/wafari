// Crée la version signée de Wafari et rassemble les fichiers à publier dans la release GitHub.
// Usage (depuis PowerShell) : node scripts/release.mjs
//
// La clé de signature des mises à jour est propre à Wafari. Elle vient, dans cet ordre :
//   1. de la variable TAURI_SIGNING_PRIVATE_KEY (secret du dépôt GitHub, utilisé par le job « build-wafari ») ;
//   2. du fichier ~/.tauri/wafari.key (construction sur un PC).
// Elle n'est jamais affichée ni copiée, et ne doit jamais être publiée.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8'));
// Dépôt où les fichiers seront publiés (par défaut celui de Gabriel ; WAFARI_REPO sert à tester sur un fork).
const repo = process.env.WAFARI_REPO ?? 'https://github.com/Gmo657/wafari';

let cle = process.env.TAURI_SIGNING_PRIVATE_KEY;
if (!cle) {
  const fichier = join(homedir(), '.tauri/wafari.key');
  if (!existsSync(fichier)) {
    console.error('Clé de signature introuvable : définir TAURI_SIGNING_PRIVATE_KEY ou créer ~/.tauri/wafari.key.');
    process.exit(1);
  }
  cle = readFileSync(fichier, 'utf8').trim();
}

// Fenêtre native de l'installateur : à construire avant (le désinstalleur l'embarque).
execSync(`node "${join(root, 'scripts/build-ui.mjs')}"`, { stdio: 'inherit' });

execSync('npm run tauri build', {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    CARGO_BUILD_JOBS: process.env.CARGO_BUILD_JOBS ?? '4', // « 2 » si la mémoire manque
    TAURI_SIGNING_PRIVATE_KEY: cle,
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ?? '',
  },
});

const name = `Wafari_${version}_x64-setup.exe`;
const built = join(root, 'src-tauri/target/release/bundle/nsis', name);
const out = join(root, 'releases', `v${version}`);
mkdirSync(out, { recursive: true });
copyFileSync(built, join(out, name));
copyFileSync(`${built}.sig`, join(out, `${name}.sig`));
writeFileSync(join(out, 'latest.json'), JSON.stringify({
  version,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      signature: readFileSync(`${built}.sig`, 'utf8').trim(),
      // Le setup signé n'est pas dans la release principale : il vit dans la release « mises-a-jour » (voir build-browser.yml).
      url: `${repo}/releases/download/mises-a-jour/${name}`,
    },
  },
}, null, 2));
// L'installateur en ligne accompagne chaque version : son lien « latest » reste le même.
execSync(`node "${join(root, 'scripts/web-installer.mjs')}" "${out}"`, { stdio: 'inherit' });
console.log(`\nFichiers à publier (étiquette v${version}) : ${out}`);
