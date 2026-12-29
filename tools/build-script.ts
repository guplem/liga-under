// Bundles the Google Apps Script into dist/script/: main.js, appsscript.json, and build.txt with a short hash of both.
// The deployment adds config.js, which holds the addresses and never enters Git.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));

/** The functions that Google calls by their name. */
export const ENTRY_POINTS = ['doGet', 'doPost', 'onOpen', 'authorise', 'setAdminPassword', 'onSheetEdit', 'everyFiveMinutes'] as const;

export function bundleScript(): string {
  const { outputFiles } = buildSync({
    entryPoints: [`${root}script/src/main.ts`], bundle: true, write: false, format: 'iife', globalName: 'LigaUnder', target: 'es2020',
    charset: 'utf8', legalComments: 'none', alias: { zod: `${root}script/src/zod.ts` }, logLevel: 'warning',
    // Apps Script finds the functions by reading the text, so they must be plain and at the top level.
    footer: { js: ENTRY_POINTS.map((name) => `function ${name}(event) { return LigaUnder.${name}(event); }`).join('\n') },
  });
  return outputFiles[0]!.text;
}

function build(): void {
  const main = bundleScript();
  const manifest = readFileSync(`${root}script/appsscript.json`, 'utf8');
  const hash = createHash('sha256').update(main).update(manifest).digest('hex').slice(0, 12);
  mkdirSync(`${root}dist/script`, { recursive: true });
  writeFileSync(`${root}dist/script/main.js`, main);
  writeFileSync(`${root}dist/script/appsscript.json`, manifest);
  writeFileSync(`${root}dist/script/build.txt`, `${hash}\n`);
  console.log(`dist/script: ${Math.round(main.length / 1024)} KB, build ${hash}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
