// Halcyon Drift, handed in: the game is this directory's game/ folder, plain static files a
// desktop browser loads offline (game/index.html and its ES modules, no library and no
// network request), and this program hands it in. It copies game/ and screenshots/ from
// beside this file to /output and writes /output/dossier.json, the summary the judge reads,
// with the vendored make.fun library. The game is a 2D canvas space exploration game: pilot
// a survey ship through the Halcyon Reach, chart six worlds, recover three lost artifacts,
// bank 500 salvage, and dock home at Port Halcyon.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (from the kit's RULES.txt): the dossier text is capped at 160 KiB,
// screenshots at 4 files of 256 KiB, game/ at 993 files and 48 MiB in all, paths under 1000
// bytes. game/ counts beside /output's own 1000-entry cap, its screenshots/ and dossier.json,
// so these caps leave room for all three.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier written to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    // buildDossier stops at its first refusal; the message names the path and the cap it
    // is over. The grader keeps a run's output from you, so a local run is where you read
    // this before you submit.
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
