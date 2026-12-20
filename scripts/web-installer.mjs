// Construit « Installer-Wafari.exe », le petit installateur qui télécharge la dernière version.
// Usage : node scripts/web-installer.mjs [dossier de sortie]   (appelé aussi par release.mjs)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(process.argv[2] ?? join(root, 'releases'));
mkdirSync(out, { recursive: true });
// makensis est téléchargé par Tauri lors de la première construction ; selon la version de Tauri,
// il n'est pas toujours au même endroit : on le cherche (dossier de Tauri, puis installation normale de NSIS).
function cherche(dossier, profondeur = 4) {
  if (profondeur < 0 || !existsSync(dossier)) return null;
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    if (e.isFile() && e.name.toLowerCase() === 'makensis.exe') return join(dossier, e.name);
  }
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    if (e.isDirectory()) { const r = cherche(join(dossier, e.name), profondeur - 1); if (r) return r; }
  }
  return null;
}
const makensis = cherche(join(process.env.LOCALAPPDATA, 'tauri'))
  ?? ['ProgramFiles(x86)', 'ProgramFiles'].map(v => join(process.env[v] ?? '', 'NSIS', 'makensis.exe')).find(existsSync);
if (!makensis) throw new Error('makensis.exe est introuvable (ni dans le dossier de Tauri, ni dans Program Files).');
console.log(`makensis : ${makensis}`);
const file = join(out, 'Installer-Wafari.exe'); // nom fixe : le lien « latest » ne change jamais
const { version } = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8'));
execFileSync(makensis, ['/V2', '/INPUTCHARSET', 'UTF8', `/DOUTFILE=${file}`, `/DVERSION=${version}`, ...(process.env.WAFARI_NSIS_DIAG ? ['/DDIAG'] : []), ...(process.env.WAFARI_REPO ? [`/DREPO=${process.env.WAFARI_REPO}`, `/DLATEST=${process.env.WAFARI_LATEST ?? `${process.env.WAFARI_REPO.replace('https://github.com/', 'https://raw.githubusercontent.com/')}/${process.env.WAFARI_BRANCHE ?? 'main'}/latest.json`}`] : []), join(root, 'installer', 'web.nsi')], { stdio: 'inherit' });
console.log(`Installateur en ligne : ${file}`);
