// Vorschaubilder der Videos in src/assets/video-poster/<id>.webp ablegen. Die Website liefert sie
// selbst aus: Beim Aufruf einer Seite entsteht so keine Verbindung zu YouTube, erst der Klick auf
// ein Video lädt etwas von dort.
//
// Geholt werden alle fehlenden Bilder zu src/data/videos.json und zu <YouTube id="…" /> in den
// Inhalten. Läuft im Build nach gen-videos.mjs, damit auch neue Videos aus dem nächtlichen Lauf ein
// Bild haben. Scheitert ein Abruf, geht der Build weiter: Das Video erscheint mit schwarzer Fläche.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(SITE, 'src/assets/video-poster');
const CONTENT = path.join(SITE, 'src/content');

const ids = new Set(JSON.parse(fs.readFileSync(path.join(SITE, 'src/data/videos.json'), 'utf8')).map((v) => v.id));
for (const file of fs.readdirSync(CONTENT, { recursive: true })) {
  if (!/\.mdx?$/.test(file)) continue;
  const text = fs.readFileSync(path.join(CONTENT, file), 'utf8');
  for (const m of text.matchAll(/<YouTube\s[^>]*\bid="([^"]+)"/g)) ids.add(m[1]);
}

fs.mkdirSync(OUT, { recursive: true });

// maxresdefault gibt es nicht für jedes Video, hqdefault immer.
async function fetchPoster(id) {
  for (const name of ['maxresdefault', 'hqdefault']) {
    const res = await fetch(`https://i.ytimg.com/vi/${encodeURIComponent(id)}/${name}.jpg`, { signal: AbortSignal.timeout(15_000) });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
  }
  throw new Error('kein Vorschaubild gefunden');
}

let added = 0;
await Promise.all(
  [...ids].map(async (id) => {
    // Die ID wird zum Dateinamen.
    if (!/^[\w-]+$/.test(id)) return console.warn(`gen-video-posters: ungültige Video-ID übersprungen (${id})`);
    const file = path.join(OUT, `${id}.webp`);
    if (fs.existsSync(file)) return;
    try {
      await sharp(await fetchPoster(id)).webp({ quality: 86 }).toFile(file);
      added++;
    } catch (e) {
      console.warn(`gen-video-posters: ${id} ohne Vorschaubild (${e.message})`);
    }
  }),
);
console.log(`gen-video-posters: ${added} neue Vorschaubilder`);
