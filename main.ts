// STARFALL CARTOGRAPHER — make.fun hand-in program (Node 22, standard
// library only). It copies this repository's game/ and screenshots/ to
// /output and writes /output/dossier.json with the vendored make.fun
// library, then reads the dossier back and checks it parses with the
// right schema, so a bad hand-in fails loudly here instead of silently
// at the gate. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for
// /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest
// refuse an entry the scorer would refuse (more than 4 screenshots or
// one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossierBytes = buildDossier(out, caps);
writeFileSync(join(out, 'dossier.json'), dossierBytes);

// Read-back self-check: the dossier we just wrote must parse, carry the
// makefun dossier schema, and name every screenshot we handed in.
const dossierPath = join(out, 'dossier.json');
const dossier = JSON.parse(readFileSync(dossierPath, 'utf8')) as {
  schema?: string;
  images?: unknown[];
  text?: string;
};
if (dossier.schema !== 'makefun/dossier/v1') {
  throw new Error(`main.ts: dossier schema mismatch: ${String(dossier.schema)}`);
}
const shotCount = Array.isArray(dossier.images) ? dossier.images.length : 0;
if (shotCount < 3 || shotCount > 4) {
  throw new Error(`main.ts: dossier holds ${shotCount} screenshots, expected 3 or 4`);
}
if (typeof dossier.text !== 'string' || !dossier.text.includes('## Game')) {
  throw new Error('main.ts: dossier text is missing the ## Game block');
}
// Extended read-back self-check: the copied output tree itself must hold
// the playable page and every screenshot inside the 256 KiB cap, so a
// copy that silently dropped a file cannot pass as a good hand-in.
const indexPath = join(out, 'game', 'index.html');
if (!existsSync(indexPath)) {
  throw new Error('main.ts: output game/index.html is missing after copy');
}
const shotNames = ['1-start.jpg', '2-play.jpg', '3-end.jpg'];
for (const name of shotNames) {
  const shotPath = join(out, 'screenshots', name);
  if (!existsSync(shotPath)) throw new Error(`main.ts: output screenshots/${name} is missing after copy`);
  const bytes = readFileSync(shotPath).length;
  if (bytes > 262144) throw new Error(`main.ts: output screenshots/${name} is ${bytes} bytes, over the 256 KiB cap`);
}
console.log(`main.ts: wrote ${dossierPath} (${dossierBytes.length} bytes, ${shotCount} screenshots)`);
