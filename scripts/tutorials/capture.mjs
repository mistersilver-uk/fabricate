#!/usr/bin/env node
/**
 * Capture one tutorial: its window shots, its caption and card lettering, and `manifest.json`.
 *
 *   node scripts/tutorials/capture.mjs <episode> [output-dir]
 *
 * The output defaults to `tmp/tutorials/<episode>/` (gitignored), a directory this tool owns.
 * `compose.py` turns it into the video.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from 'playwright';

import { missingChromeMessage, resolveChromeCache } from '../lib/foundryChromeCache.js';
import { LAUNCH_ARGS } from '../lib/primitiveLabBrowser.js';
import { startLabServer } from '../lib/primitiveLabSmoke.js';

import { Director, SHOT_SCALE, WINDOW } from './director.mjs';
import { renderLettering } from './lettering.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const OURS = /^(\d{4}|caption-[\w-]+|card-[\w-]+|cursor)\.png$|^manifest\.json$/;

/** Empty the output directory of this tool's own files, refusing one that holds anything else. */
function prepare(output) {
  mkdirSync(output, { recursive: true });
  const names = readdirSync(output);
  const foreign = names.filter((name) => !OURS.test(name));
  if (foreign.length > 0) throw new Error(`refusing ${output}: it holds ${foreign.join(', ')}`);
  for (const name of names) rmSync(join(output, name));
}

async function main() {
  const [id, target] = process.argv.slice(2);
  const file = join(HERE, `${id}.mjs`);
  if (!id || !existsSync(file)) throw new Error(`no tutorial "${id ?? ''}" in scripts/tutorials`);
  const { default: episode } = await import(pathToFileURL(file).href);
  const cache = resolveChromeCache(ROOT);
  if (!cache) throw new Error(missingChromeMessage(ROOT));
  const output = resolve(target ?? join(ROOT, 'tmp', 'tutorials', id));
  prepare(output);

  const server = await startLabServer(ROOT);
  const browser = await chromium.launch({ headless: true, args: LAUNCH_ARGS });
  try {
    const font = (name) => readFileSync(join(ROOT, 'assets/fonts', name), 'base64');
    await renderLettering(browser, { episode, output, font });
    const take = new Director({
      browser,
      baseUrl: server.baseUrl,
      output,
      captions: episode.captions,
      notices: episode.notices,
    });
    await episode.run(take);
    const manifest = {
      id,
      foundryVersion: cache.version,
      window: WINDOW,
      shotScale: SHOT_SCALE,
      timeline: take.timeline,
    };
    writeFileSync(join(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`wrote ${take.shots} shots to ${output}`);
  } finally {
    await browser.close();
    await server.close();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
// Explicitly, so a handle the lab server left open cannot keep the process alive.
process.exit(process.exitCode ?? 0);
