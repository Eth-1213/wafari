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
const ECHELLE_INS = +(process.env.ECHELLE_INS ?? 1.3); // l'animation d'installation : 1,5× la résolution (plus net, fichier plus gros)
const FPS = 24, QUALITE = +(process.env.QUALITE ?? 0.8);

const nav = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// Ouvre la page avec une horloge virtuelle : chaque image est calculée au temps voulu, sans dépendre de la vitesse de l'ordinateur.
async function ouvre(query, echelle = 1, vp = { width: 480, height: 600 }) {
  const p = await nav.newPage({ viewport: vp, deviceScaleFactor: echelle });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.addInitScript(() => {
    let maintenant = 0, rappel = null;
    performance.now = () => maintenant;
    window.requestAnimationFrame = f => { rappel = f; return 1; };
    window.__image = (ms, q, intro, rect) => {
      maintenant = ms; const f = rappel; rappel = null; if (f) f(ms);
      // Fond transparent : on sépare la couleur (multipliée par l'opacité, sur noir) et l'opacité (image en gris).
      const c = document.getElementById('cv'), w = c.width, h = c.height;
      const t = document.createElement('canvas'); t.width = w; t.height = h;
      const x = t.getContext('2d'); x.drawImage(c, 0, 0);
      const d = x.getImageData(0, 0, w, h), px = d.data;
      const rgb = x.createImageData(w, h), ma = x.createImageData(w, h);
      // Bords de l'intro (variante « E3 ») : la caméra passe tout près du logo, qui sortirait du cadre et serait coupé net.
      // Un flou progressif (de plus en plus fort vers le bord) et un fondu en ovale, qui atteint zéro avant le bord du cadre :
      // aucune limite visible. Tout se resserre à mesure que le logo se pose, puis disparaît (t >= 11,5 s : image finale inchangée).
      const lisse = u => { u = Math.min(1, Math.max(0, u)); return u * u * u * (u * (u * 6 - 15) + 10); };
      const sf = intro ? 1 - lisse((ms / 1000 - 7.5) / 4.0) : 0;
      if (sf > 0.001) {
        const echelle = w / c.clientWidth, flou = 44 * sf * echelle;
        const niv = [0, 0.08, 0.25, 0.55, 1].map(k => k * flou);
        const imgs = niv.map(r => {
          if (r < 0.3) return px;
          const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
          const x2 = c2.getContext('2d'); x2.filter = `blur(${r}px)`; x2.drawImage(c, 0, 0);
          return x2.getImageData(0, 0, w, h).data;
        });
        const rfin = 1.0 + (1 - sf) * 1.0, larg = 0.50 * sf + 0.02 * (1 - sf);
        const sortie = new Uint8ClampedArray(px.length);
        for (let k = 0; k < w * h; k++) {
          const X = k % w, Y = (k / w) | 0, r = Math.hypot((X - w / 2) / (w / 2), (Y - h / 2) / (h / 2)), j = 4 * k;
          if (r >= rfin) continue;
          const idx = Math.min(1, Math.max(0, (r - 0.18) / (rfin - 0.18))) * 4, i0 = Math.min(3, Math.floor(idx)), tt = idx - i0;
          const A = imgs[i0], B = imgs[i0 + 1], a1 = A[j + 3] / 255, a2 = B[j + 3] / 255;
          const pa = a1 * (1 - tt) + a2 * tt;
          if (pa <= 0) continue;
          const f = Math.min(1, Math.max(0, lisse((rfin - r) / larg) + (Math.random() - 0.5) * 0.024));
          for (let c3 = 0; c3 < 3; c3++) sortie[j + c3] = ((A[j + c3] * a1) * (1 - tt) + (B[j + c3] * a2) * tt) / pa;
          sortie[j + 3] = pa * f * 255;
        }
        px.set(sortie);
      }
      if (rect) {
        // Fondu de sécurité sur les bords du cadre (rectangulaire, très doux) : pendant la mise en place le logo peut encore
        // le toucher ; il se resserre ensuite jusqu'à une marge fixe, que le logo final ne touche pas.
        const mr = 0.05 + (intro ? 0.12 * (1 - lisse((ms / 1000 - 8.8) / 2.4)) : 0);
        const mx = Math.max(1, mr * w), my = Math.max(1, mr * h);
        for (let k = 0; k < w * h; k++) {
          const X = k % w, Y = (k / w) | 0;
          px[4 * k + 3] *= lisse(Math.min(X, w - 1 - X) / mx) * lisse(Math.min(Y, h - 1 - Y) / my);
        }
      }
      for (let i = 0; i < px.length; i += 4) {
        const a = px[i + 3] / 255;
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
async function images(p, temps, intro = false, rect = false) {
  const out = []; let dim = null;
  for (const t of temps) {
    const [w, h, url, masque] = await p.evaluate(([ms, q, intro, rect]) => window.__image(ms, q, intro, rect), [t * 1000, QUALITE, intro, rect]);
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
const VP = { width: 720, height: 800 }; // canvas de 720 × 672 = toute la fenêtre (au lieu de 480 × 472) : on voit beaucoup plus autour du logo
  const pa = await ouvre('?demo', ECHELLE_INS, VP);
if (process.env.APERCU) { // essai : quelques images (couleur + opacité) dans le dossier donné, puis on s'arrête
  for (const t of [1, 2, 3, 5, 7, 9, 10.5, 11.5]) {
    const { out, dim } = await images(pa, [t], true, true); if (t === 1) console.log("dim", dim);
    writeFileSync(join(process.env.APERCU, `c${t}.jpg`), out[0][0]); writeFileSync(join(process.env.APERCU, `m${t}.jpg`), out[0][1]);
  }
  await nav.close(); process.exit(0);
}
intro = await images(pa, suite(Math.round(11.5 * FPS) + 1, 1 / FPS), true, true);
await pa.close();
const pb = await ouvre('?demo&t=99&apres=0', ECHELLE_INS, VP);
const RAMPE = 3.9, PERIODE = 2 * Math.PI / 2.6, NB_RAMPE = Math.round(RAMPE * FPS), NB_BOUCLE = Math.round(PERIODE * FPS);
rampe = await images(pb, suite(NB_RAMPE, RAMPE / NB_RAMPE), false, true);
boucle = await images(pb, Array.from({ length: NB_BOUCLE }, (_, i) => RAMPE + i * PERIODE / NB_BOUCLE), false, true);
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
const des = await images(pd, suite(29, 1 / FPS));                                   // 0 → 1,17 s : le couvercle s'ouvre
const desBoucle = await images(pd, Array.from({ length: 38 }, (_, i) => 1.2 + i / FPS)); // 1,58 s : la corbeille « respire », en boucle
await pd.close();
writeFileSync(join(sortie, 'desinstallation.pack'), pack([{ nom: 'fixe', fps: FPS, ...fixe }, { nom: 'ouvre', fps: FPS, ...des }, { nom: 'boucle', fps: FPS, ...desBoucle }]));
await nav.close();
const taille = s => s.out.reduce((a, [b, m]) => a + b.length + m.length, 0);
if (!SEUL) console.log('intro', intro.out.length, taille(intro), 'rampe', rampe.out.length, taille(rampe), 'boucle', boucle.out.length, taille(boucle), 'dim', intro.dim);
console.log('des', des.out.length, taille(des), des.dim);
