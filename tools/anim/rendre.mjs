// Pré-calcule l'animation 3D de l'installateur en images (installer/ui/assets/*.pack).
// Le programme natif (installer/ui) ne contient aucune page web : il rejoue ces images.
// Usage : node tools/anim/rendre.mjs        (nécessite playwright : npm i -D playwright)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const racine = resolve(import.meta.dirname, '../..');
const page_html = 'file://' + join(racine, 'installer/animation.html');
const sortie = join(racine, 'installer/ui/assets');
mkdirSync(sortie, { recursive: true });
const FPS = 24, QUALITE = +(process.env.QUALITE ?? 0.8);

const nav = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// Ouvre la page avec une horloge virtuelle : chaque image est calculée au temps voulu, sans dépendre de la vitesse de l'ordinateur.
async function ouvre(query) {
  const p = await nav.newPage({ viewport: { width: 480, height: 600 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.addInitScript(() => {
    let maintenant = 0, rappel = null;
    performance.now = () => maintenant;
    window.requestAnimationFrame = f => { rappel = f; return 1; };
    window.__image = (ms, q) => {
      maintenant = ms; const f = rappel; rappel = null; if (f) f(ms);
      const c = document.getElementById('cv');
      return [c.width, c.height, c.toDataURL('image/jpeg', q)];
    };
  });
  await p.goto(page_html + query);
  await p.waitForTimeout(800);
  return p;
}
async function images(p, temps) {
  const out = []; let dim = null;
  for (const t of temps) {
    const [w, h, url] = await p.evaluate(([ms, q]) => window.__image(ms, q), [t * 1000, QUALITE]);
    dim = [w, h]; out.push(Buffer.from(url.split(',')[1], 'base64'));
  }
  return { dim, out };
}
const suite = (n, dt) => Array.from({ length: n }, (_, i) => i * dt);

// Fichier .pack : "WAFP", nombre de segments ; par segment : nom (16 octets), largeur, hauteur, fps, nombre d'images ;
// puis pour chaque image : taille + octets JPEG.
function pack(segments) {
  const tetes = [];
  const parts = [Buffer.from('WAFP'), Buffer.alloc(4)];
  parts[1].writeUInt32LE(segments.length);
  for (const s of segments) {
    const t = Buffer.alloc(16 + 16); t.write(s.nom, 0, 'ascii');
    t.writeUInt32LE(s.dim[0], 16); t.writeUInt32LE(s.dim[1], 20); t.writeUInt32LE(s.fps, 24); t.writeUInt32LE(s.out.length, 28);
    parts.push(t);
    for (const b of s.out) { const l = Buffer.alloc(4); l.writeUInt32LE(b.length); parts.push(l, b); }
  }
  return Buffer.concat(parts);
}

// --- Installation : intro (11,5 s) puis, après le clic, W -> flèche (3,9 s) et boucle de la flèche (une période).
const pa = await ouvre('?demo');
const intro = await images(pa, suite(Math.round(11.5 * FPS) + 1, 1 / FPS));
await pa.close();
const pb = await ouvre('?demo&t=99&apres=0');
const RAMPE = 3.9, PERIODE = 2 * Math.PI / 2.6, NB_RAMPE = Math.round(RAMPE * FPS), NB_BOUCLE = Math.round(PERIODE * FPS);
const rampe = await images(pb, suite(NB_RAMPE, RAMPE / NB_RAMPE));
const boucle = await images(pb, Array.from({ length: NB_BOUCLE }, (_, i) => RAMPE + i * PERIODE / NB_BOUCLE));
await pb.close();
writeFileSync(join(sortie, 'installation.pack'), pack([
  { nom: 'intro', fps: FPS, ...intro }, { nom: 'rampe', fps: FPS, ...rampe }, { nom: 'boucle', fps: Math.round(NB_BOUCLE / PERIODE * 1000), ...boucle },
]));

// --- Désinstallation : corbeille immobile, puis couvercle qui s'ouvre (4 s ; la suite n'est qu'un fondu).
const pc = await ouvre('?desinstaller&demo');
const fixe = await images(pc, [0]);
await pc.close();
const pd = await ouvre('?desinstaller&demo&apres=0');
const des = await images(pd, suite(Math.round(4 * FPS) + 1, 1 / FPS));
await pd.close();
writeFileSync(join(sortie, 'desinstallation.pack'), pack([{ nom: 'fixe', fps: FPS, ...fixe }, { nom: 'ouvre', fps: FPS, ...des }]));
await nav.close();
const taille = s => s.out.reduce((a, b) => a + b.length, 0);
console.log('intro', intro.out.length, taille(intro), 'rampe', rampe.out.length, taille(rampe), 'boucle', boucle.out.length, taille(boucle), 'dim', intro.dim, 'des', des.out.length, taille(des), des.dim);
