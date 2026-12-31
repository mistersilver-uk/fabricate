#!/usr/bin/env node
/**
 * Capture one tutorial: its window shots, its caption and card lettering, and `manifest.json`.
 *
 *   node scripts/tutorials/capture.mjs <episode> [--lettering] [--foundry <url>]
 *
 * The output is `tmp/tutorials/<episode>/` (gitignored), a directory this tool owns.
 * `compose.py` turns it into the video. `--lettering` keeps the capture that is there and redraws
 * only its captions and cards, for a change of wording.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { chromium } from 'playwright';

import { missingChromeMessage, resolveChromeCache } from '../lib/foundryChromeCache.js';
import { LAUNCH_ARGS } from '../lib/primitiveLabBrowser.js';
import { startLabServer } from '../lib/primitiveLabSmoke.js';

import { Director, SHOT_SCALE, WINDOW } from './director.mjs';
import { renderLettering } from './lettering.mjs';
import { MapDirector } from './mapDirector.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
/** Foundry's map needs the graphics card. */
const CANVAS_ARGS = ['--use-angle=d3d11', '--ignore-gpu-blocklist'];
const OURS = /^(\d{4}|caption-[\w-]+|card-[\w-]+|cursor)\.png$|^manifest\.json$/;

/** Empty the output directory of this tool's own files, refusing one that holds anything else. */
function prepare(output) {
  mkdirSync(output, { recursive: true });
  const names = readdirSync(output);
  const foreign = names.filter((name) => !OURS.test(name));
  if (foreign.length > 0) throw new Error(`refusing ${output}: it holds ${foreign.join(', ')}`);
  for (const name of names) rmSync(join(output, name));
}

/** Redraw the wording of a finished capture, whose timeline must not need anything it lacks. */
async function reletter({ episode, output, font }) {
  const { timeline } = JSON.parse(readFileSync(join(output, 'manifest.json'), 'utf8'));
  for (const { type, caption, card } of timeline) {
    const known = type === 'caption' ? episode.captions[caption] : episode.cards[card];
    if ((type === 'caption' || type === 'card') && !known) {
      throw new Error(`the capture uses ${type} "${caption ?? card}", now gone; film it again`);
    }
  }
  const browser = await chromium.launch({ headless: true, args: LAUNCH_ARGS });
  try {
    await renderLettering(browser, { episode, output, font });
    console.log(`relettered ${output}`);
  } finally {
    await browser.close();
  }
}

async function main() {
  const { values: options, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      lettering: { type: 'boolean' },
      foundry: { type: 'string' },
    },
  });
  const [wanted = ''] = positionals;
  const script = readdirSync(HERE).find((name) => name === `${wanted}.mjs`);
  if (!script) throw new Error(`no tutorial "${wanted}" in scripts/tutorials`);
  const { default: episode } = await import(pathToFileURL(join(HERE, script)).href);
  if (!episode?.run) throw new Error(`"${wanted}" is not a tutorial`);
  const { id } = episode;
  const cache = resolveChromeCache(ROOT);
  if (!cache) throw new Error(missingChromeMessage(ROOT));
  const output = join(ROOT, 'tmp', 'tutorials', id);
  const font = (name) => readFileSync(join(ROOT, 'assets/fonts', name), 'base64');
  if (options.lettering) {
    await reletter({ episode, output, font });
    return;
  }
  if (episode.world && !options.foundry) {
    throw new Error(`"${id}" is filmed in Foundry: pass --foundry <url>`);
  }
  prepare(output);

  const server = episode.world
    ? { baseUrl: options.foundry, close: async () => {} }
    : await startLabServer(ROOT);
  const browser = await chromium.launch({
    headless: true,
    args: episode.world ? CANVAS_ARGS : LAUNCH_ARGS,
  });
  try {
    await renderLettering(browser, { episode, output, font });
    const Stage = episode.world ? MapDirector : Director;
    const take = new Stage({
      browser,
      baseUrl: server.baseUrl,
      output,
      captions: episode.captions,
      notices: episode.notices,
    });
    if (episode.world) await take.boot(episode.world, join(ROOT, 'tmp', 'maps'));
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
