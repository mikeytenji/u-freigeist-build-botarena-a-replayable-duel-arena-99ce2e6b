// BotArena entrypoint for the make.fun sandbox.
//
// The sandbox runs this file and then collects whatever lands in the output
// directory, so the whole job here is packaging: mirror the playable game
// and its screenshots into the output, then ask the vendored kit to fold
// those copies into a single dossier.json describing the entry.
//
// Output location comes from MAKEFUN_OUTPUT_DIR when the sandbox sets it,
// and falls back to /output otherwise. Everything is copied in sorted name
// order and nothing time-based is written, so repeated runs over the same
// repo produce exactly the same bytes.

import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Fail loudly and early when a required piece of the entry is absent,
// instead of handing the sandbox a half-empty output directory.
function requirePath(path: string, what: string): void {
  if (!existsSync(path)) {
    throw new Error(`BotArena packaging stopped: missing ${what} at ${path}`);
  }
}

// Copy one directory tree into its mirror under the output. Entries are
// visited in sorted order for determinism, subdirectories are recreated,
// and only plain regular files are carried over — anything else (links,
// sockets, devices) is left behind.
function copyTree(sourceDir: string, targetDir: string): number {
  mkdirSync(targetDir, { recursive: true });
  let copied = 0;
  const names = readdirSync(sourceDir).sort();
  for (const name of names) {
    const source = join(sourceDir, name);
    const target = join(targetDir, name);
    const info = statSync(source);
    if (info.isDirectory()) {
      copied += copyTree(source, target);
    } else if (info.isFile()) {
      copyFileSync(source, target);
      copied += 1;
    }
  }
  return copied;
}

function main(): void {
  const gameSource = join(repoRoot, 'game');
  const shotsSource = join(repoRoot, 'screenshots');

  requirePath(join(gameSource, 'index.html'), 'game/index.html');
  requirePath(shotsSource, 'the screenshots directory');

  mkdirSync(outputDir, { recursive: true });

  // Step one: mirror the game and the screenshots into the output, keeping
  // their relative layout so relative links inside the game still resolve.
  const gameFiles = copyTree(gameSource, join(outputDir, 'game'));
  const shotFiles = copyTree(shotsSource, join(outputDir, 'screenshots'));
  if (shotFiles === 0) {
    throw new Error('BotArena packaging stopped: screenshots/ holds no files to hand in');
  }

  // Step two: build the dossier from the copies that just landed in the
  // output (the kit reads <dir>/game and <dir>/screenshots itself), and
  // write the returned bytes verbatim as dossier.json. The text cap is
  // generous enough to show every source file whole.
  const dossier = buildDossier(outputDir, { text_max_bytes: 163840 });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);

  console.log(
    `BotArena packaged: ${gameFiles} game file(s), ${shotFiles} screenshot(s), ` +
      `dossier.json ${dossier.length} byte(s) -> ${outputDir}`,
  );
}

main();
