// Lantern Coast Courier — entry for the make.fun bounty
// best-flight-game-20261219-1200 ("Make the best flight game").
//
// The game is the static site under game/: a chase-view sunset flight over
// an island coast. Take off from the grass strip, thread eight glowing
// lantern rings over the harbour, the ridge and the lighthouse, watch
// altitude, speed, heading, throttle, fuel and climb on lit instruments,
// then land back on the runway. It runs offline in a desktop browser with
// no build step and no network request (game/index.html plus ES modules
// under game/src/).
//
// This program hands the entry in: it copies game/ and screenshots/ from
// beside this file to /output and writes /output/dossier.json with the
// vendored make.fun library (vendor/makefun-game.ts, copied unchanged
// from the competition kit). Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps for this competition: at most 4 screenshots of at most
// 256 KiB each, a bounded game/ tree, and a dossier text budget. Refusing
// here, loudly, beats handing in an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots')).filter((f) => /\.(png|jpe?g)$/i.test(f));
  console.log(`Lantern Coast Courier: dossier written (${dossier.length} bytes, ${shots.length} screenshots: ${shots.join(', ')}) to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
