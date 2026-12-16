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
const SEUL = process.env.SEULEMENT; // « des » : ne refait que la corbeille
const ECHELLE_DES = +(process.env.ECHELLE_DES ?? 2); // la corbeille est dessinée en double résolution (écrans nets)
const ECHELLE_INS = +(process.env.ECHELLE_INS ?? 1.5); // l'animation d'installation : 1,5× la résolution (plus net, fichier plus gros)
const FPS = 24, QUALITE = +(process.env.QUALITE ?? 0.8);

const nav = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// Ouvre la page avec une horloge virtuelle : chaque image est calculée au temps voulu, sans dépendre de la vitesse de l'ordinateur.
async function ouvre(query, echelle = 1) {
  const p = await nav.newPage({ viewport: { width: 480, height: 600 }, deviceScaleFactor: echelle });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.addInitScript(() => {
    let maintenant = 0, rappel = null;
    performance.now = () => maintenant;
    window.requestAnimationFrame = f => { rappel = f; return 1; };
    window.__image = (ms, q, intro) => {
      maintenant = ms; const f = rappel; rappel = null; if (f) f(ms);
      // Fond transparent : on sépare la couleur (multipliée par l'opacité, sur noir) et l'opacité (image en gris).
      const c = document.getElementById('cv'), w = c.width, h = c.height;
      const t = document.createElement('canvas'); t.width = w; t.height = h;
      const x = t.getContext('2d'); x.drawImage(c, 0, 0);
      const d = x.getImageData(0, 0, w, h), px = d.data;
      const rgb = x.createImageData(w, h), ma = x.createImageData(w, h);
      // Bords en fondu (intro) : la caméra passe tout près du logo, qui sortirait du cadre et serait coupé net.
      // Un dégradé très progressif (smootherstep, courbe sans cassure) estompe les bords ; il se resserre à mesure que le
      // logo se pose, et disparaît quand il tient entièrement dans le cadre (t >= 11,5 s : image finale inchangée).
      const lisse = u => { u = Math.min(1, Math.max(0, u)); return u * u * u * (u * (u * 6 - 15) + 10); };
      const m = intro ? 0.34 * (1 - lisse((ms / 1000 - 7.5) / 4.0)) : 0;
      const mx = Math.max(1, m * w), my = Math.max(1, m * h);
      for (let i = 0; i < px.length; i += 4) {
        let a = px[i + 3] / 255;
        if (m > 0.001) {
          const k = i / 4, X = k % w, Y = (k / w) | 0;
          a *= lisse(Math.min(X, w - 1 - X) / mx) * lisse(Math.min(Y, h - 1 - Y) / my);
          px[i + 3] = a * 255 * 1;
        }
        rgb.data[i] = px[i] * a; rgb.data[i + 1] = px[i + 1] * a; rgb.data[i + 2] = px[i + 2] * a; rgb.data[i + 3] = 255;
        ma.data[i] = ma.data[i + 1] = ma.data[i + 2] = px[i + 3]; ma.data[i + 3] = 255;
      }
      const sortie = im => { x.putImageData(im, 0, 0); return t.toDataURL('image/jpeg', q); };
      return [w, h, sortie(rgb), sortie(ma)];
    };
  });
  await p.goto(page_html + query + (query.includes('?') ? '&' : '?') + 'alpha');
  await p.waitForTimeout(800);
  return p;
}
async function images(p, temps, intro = false) {
  const out = []; let dim = null;
  for (const t of temps) {
    const [w, h, url, masque] = await p.evaluate(([ms, q, intro]) => window.__image(ms, q, intro), [t * 1000, QUALITE, intro]);
    dim = [w, h]; out.push([Buffer.from(url.split(',')[1], 'base64'), Buffer.from(masque.split(',')[1], 'base64')]);
  }
  return { dim, out };
}
const suite = (n, dt) => Array.from({ length: n }, (_, i) => i * dt);

// Fichier .pack : "WAFP", nombre de segments ; par segment : nom (16 octets), largeur, hauteur, fps, nombre d'images ;
// puis pour chaque image : taille + JPEG de la couleur (multipliée par l'opacité), taille + JPEG de l'opacité.
function pack(segments) {
  const tetes = [];
  const parts = [Buffer.from('WAFP'), Buffer.alloc(4)];
  parts[1].writeUInt32LE(segments.length);
  for (const s of segments) {
    const t = Buffer.alloc(16 + 16); t.write(s.nom, 0, 'ascii');
    t.writeUInt32LE(s.dim[0], 16); t.writeUInt32LE(s.dim[1], 20); t.writeUInt32LE(s.fps, 24); t.writeUInt32LE(s.out.length, 28);
    parts.push(t);
    for (const [b, m] of s.out) { const l = Buffer.alloc(4); l.writeUInt32LE(b.length); const l2 = Buffer.alloc(4); l2.writeUInt32LE(m.length); parts.push(l, b, l2, m); }
  }
  return Buffer.concat(parts);
}

// --- Installation : intro (11,5 s) puis, après le clic, W -> flèche (3,9 s) et boucle de la flèche (une période).
let intro, rampe, boucle;
if (!SEUL) {
const pa = await ouvre('?demo', ECHELLE_INS);
if (process.env.APERCU) { // essai : quelques images (couleur + opacité) dans le dossier donné, puis on s'arrête
  for (const t of [1, 2, 3, 5, 7, 9, 10.5, 11.5]) {
    const { out } = await images(pa, [t], true);
    writeFileSync(join(process.env.APERCU, `c${t}.jpg`), out[0][0]); writeFileSync(join(process.env.APERCU, `m${t}.jpg`), out[0][1]);
  }
  await nav.close(); process.exit(0);
}
intro = await images(pa, suite(Math.round(11.5 * FPS) + 1, 1 / FPS), true);
await pa.close();
const pb = await ouvre('?demo&t=99&apres=0', ECHELLE_INS);
const RAMPE = 3.9, PERIODE = 2 * Math.PI / 2.6, NB_RAMPE = Math.round(RAMPE * FPS), NB_BOUCLE = Math.round(PERIODE * FPS);
rampe = await images(pb, suite(NB_RAMPE, RAMPE / NB_RAMPE));
boucle = await images(pb, Array.from({ length: NB_BOUCLE }, (_, i) => RAMPE + i * PERIODE / NB_BOUCLE));
await pb.close();
writeFileSync(join(sortie, 'installation.pack'), pack([
  { nom: 'intro', fps: FPS, ...intro }, { nom: 'rampe', fps: FPS, ...rampe }, { nom: 'boucle', fps: Math.round(NB_BOUCLE / PERIODE * 1000), ...boucle },
]));

// --- Mise à jour : seulement la flèche qui oscille (boucle).
writeFileSync(join(sortie, 'maj.pack'), pack([{ nom: 'boucle', fps: Math.round(NB_BOUCLE / PERIODE * 1000), ...boucle }]));
}

// --- Désinstallation : corbeille immobile, puis couvercle qui s'ouvre (4 s ; la suite n'est qu'un fondu).
const pc = await ouvre('?desinstaller&demo', ECHELLE_DES);
const fixe = await images(pc, [0]);
await pc.close();
const pd = await ouvre('?desinstaller&demo&apres=0', ECHELLE_DES);
const des = await images(pd, suite(Math.round(4 * FPS) + 1, 1 / FPS));
await pd.close();
writeFileSync(join(sortie, 'desinstallation.pack'), pack([{ nom: 'fixe', fps: FPS, ...fixe }, { nom: 'ouvre', fps: FPS, ...des }]));
await nav.close();
const taille = s => s.out.reduce((a, [b, m]) => a + b.length + m.length, 0);
if (!SEUL) console.log('intro', intro.out.length, taille(intro), 'rampe', rampe.out.length, taille(rampe), 'boucle', boucle.out.length, taille(boucle), 'dim', intro.dim);
console.log('des', des.out.length, taille(des), des.dim);
