// BIG BITE! — Splash Fishing (hand-in entrypoint)
//
// The game itself is a static page under game/ (plain HTML/CSS/JS,
// canvas-drawn art, synthesized sound, no build step, no network).
// Running this file validates the hand-in, copies game/ and
// screenshots/ into the output directory, and writes dossier.json
// describing the entry, so the hand-in is reproducible byte-for-byte
// apart from the file list it reports.
//
//   Play it:      node serve.ts        (then open the printed URL)
//   Local check:  MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const TITLE = 'BIG BITE! — Splash Fishing';
const TAGLINE = 'Hold to cast, tap on the !, reel in the Crown Carp before sunset.';
const REQUIRED = ['game/index.html', 'game/style.css', 'game/game.js'];

function listFiles(dir: string, prefix = ''): { path: string; bytes: number }[] {
  const found: { path: string; bytes: number }[] = [];
  for (const name of readdirSync(dir).sort()) {
    if (name.startsWith('.')) continue;
    const full = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) found.push(...listFiles(full, rel));
    else found.push({ path: rel, bytes: statSync(full).size });
  }
  return found;
}

console.log(`${TITLE}`);
console.log(TAGLINE);

for (const rel of REQUIRED) {
  if (!existsSync(join(here, rel))) {
    console.error(`missing required file: ${rel}`);
    process.exit(1);
  }
}
const gameJs = readFileSync(join(here, 'game/game.js'), 'utf8');
const speciesCount = (gameJs.match(/rarity:\d/g) ?? []).length;
if (speciesCount < 10) {
  console.error(`expected at least 10 species in game.js, found ${speciesCount}`);
  process.exit(1);
}
if (/https?:\/\//.test(gameJs.replace(/\/\/[^\n]*/g, ''))) {
  console.error('game.js must not reference external URLs (offline game)');
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const dossier = {
  title: TITLE,
  tagline: TAGLINE,
  kind: 'fishing game',
  howToPlay: [
    'Hold anywhere (or SPACE) to charge the cast, release to throw. Farther casts reach deeper, rarer fish.',
    'Wait for the big ! over the bobber, then tap instantly to hook.',
    'Hold to reel and release to ease off: keep the tension needle in the green, let go when the fish surges.',
    'Earn 1200 coins before the 2-minute sunset. Spend coins on better bait and rod upgrades.',
    'Fill the 10-species fish log, including the legendary Crown Carp.',
  ],
  controls: 'SPACE / mouse / touch (one button), 1-4 bait, M mute, P pause, R new day',
  species: speciesCount,
  files: listFiles(out),
};
writeFileSync(join(out, 'dossier.json'), JSON.stringify(dossier, null, 2) + '\n');
console.log(`hand-in ready in ${out}: ${dossier.files.length} files, ${speciesCount} species`);
