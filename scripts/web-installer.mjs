// Construit « Installer-Wafari.exe », le petit installateur qui télécharge la dernière version.
// Usage : node scripts/web-installer.mjs [dossier de sortie]   (appelé aussi par release.mjs)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(process.argv[2] ?? join(root, 'releases'));
mkdirSync(out, { recursive: true });
// makensis est téléchargé par Tauri lors de la première construction.
const makensis = join(process.env.LOCALAPPDATA, 'tauri', 'NSIS', 'makensis.exe');
const file = join(out, 'Installer-Wafari.exe'); // nom fixe : le lien « latest » ne change jamais
const { version } = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8'));
execFileSync(makensis, ['/V2', '/INPUTCHARSET', 'UTF8', `/DOUTFILE=${file}`, `/DVERSION=${version}`, ...(process.env.WAFARI_REPO ? [`/DREPO=${process.env.WAFARI_REPO}`] : []), join(root, 'installer', 'web.nsi')], { stdio: 'inherit' });
console.log(`Installateur en ligne : ${file}`);
