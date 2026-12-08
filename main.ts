// Derby 90 — hand-in program (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop browser
// loads offline (game/index.html and its ES modules, no library, no network request).
// This program hands it in: it copies game/ and screenshots/ from beside this file
// to /output and writes /output/dossier.json, the summary the judge reads, with the
// vendored make.fun library.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the rest
// refuse an entry the scorer would refuse (too many/large screenshots, too many
// files or bytes under game/, a game/ path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one and exit 1. The
  // grader keeps a run's output from you, so a local run is where you read this.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: every reason buildDossier could refuse, one line each ----

function walkTree(root: string, rel: string, files: { path: string; bytes: number }[], dirs: string[]): number {
  let entries = 0;
  let entriesHere: ReturnType<typeof readdirSync>;
  try {
    entriesHere = readdirSync(join(root, rel), { withFileTypes: true });
  } catch {
    return -1; // unreadable directory; the caller reports it.
  }
  for (const e of entriesHere) {
    const path = rel === '' ? e.name : `${rel}/${e.name}`;
    entries++;
    const st = lstatSync(join(root, path));
    if (st.isDirectory()) {
      dirs.push(path);
      const sub = walkTree(root, path, files, dirs);
      if (sub < 0) return -1;
      entries += sub;
    } else if (st.isFile()) {
      files.push({ path, bytes: st.size });
    } else {
      files.push({ path, bytes: -1 }); // symlink / special file: flagged by the caller.
    }
  }
  return entries;
}

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');

  // game/: plain files only, within the file/byte caps, index.html present and small.
  const gameDir = join(dir, 'game');
  const files: { path: string; bytes: number }[] = [];
  const dirs: string[] = [];
  let entries = 0;
  try {
    entries = walkTree(gameDir, '', files, dirs);
  } catch {
    entries = -1;
  }
  if (entries < 0) {
    found.push('dossier: game/ cannot be read');
  } else {
    for (const f of files) {
      if (f.bytes < 0) found.push(`dossier: game/${f.path} is a symbolic link or special file`);
      if (Buffer.byteLength(f.path) > (caps.game_path_max_bytes ?? 1000)) {
        found.push(`dossier cap: game/${f.path} is a path of ${n(Buffer.byteLength(f.path))} bytes`);
      }
    }
    if (entries > (caps.game_max_files ?? 993)) found.push(`dossier cap: game/ has ${n(entries)} files and directories (max ${n(caps.game_max_files ?? 993)})`);
    const total = files.reduce((s, f) => s + Math.max(f.bytes, 0), 0);
    if (total > (caps.game_max_bytes ?? 50331648)) found.push(`dossier cap: game/'s files come to ${n(total)} bytes (max ${n(caps.game_max_bytes ?? 50331648)})`);
    const index = files.find((f) => f.path === 'index.html');
    if (!index) found.push('dossier: game/index.html is missing');
    else if (index.bytes > 1048576) found.push(`dossier cap: game/index.html is ${n(index.bytes)} bytes (max 1,048,576)`);
  }

  // screenshots/: 1 to 4 PNG/JPEG files, each within the byte cap.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)})`);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: bad name (letters, digits and . _ -, not starting with . or -)`);
    const bytes = lstatSync(join(shotsDir, name)).size;
    if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
    // Read only the first 8 bytes: a screenshot can be 256 KiB, no need to load it whole.
    const head = Buffer.alloc(8);
    const fd = openSync(join(shotsDir, name), 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
