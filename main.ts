// Meridian Post — the hand-in program (Node 22, standard library only).
//
// The game lives in game/ as plain static files. This program copies
// game/ and screenshots/ into the output directory and writes the
// dossier the judge reads, using the kit's own buildDossier so the
// bytes match the scorer's rebuild exactly. It runs twice in grading;
// copying the same files and rebuilding the same dossier keeps both
// runs byte-identical.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's own caps, so a hand-in this program produces is one the
// scorer accepts: at most 4 screenshots of 256 KiB, at most 993 files
// and 48 MiB under game/, dossier text capped at 160 KiB.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

console.log(`Meridian Post handed in: game/ and screenshots/ copied to ${out}, dossier.json written.`);
