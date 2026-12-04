/**
 * A subject read from a Foundry parity capture rather than booted live: each screen is one matrix
 * row's page bundle, served back on the origin it was taken from with JavaScript off, at the
 * viewport it was taken at, so both passes measure Fabricate as Foundry drew it.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { assetPath } from '../../foundry-smoke/parity/bundle.mjs';
import { rectDrift } from '../../foundry-smoke/parity/manifest.mjs';

import { installRuntime } from './page-runtime.js';
import { servedFile } from './prototype-page.js';

/** The capture's manifest, its reached rows by id. */
export function readCapture(dir) {
  const manifest = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8'));
  return new Map(
    manifest.entries.filter((entry) => entry.status === 'reached').map((entry) => [entry.id, entry])
  );
}

/** The path a captured row's page is served at, beside its assets. */
const PAGE_PREFIX = '/__parity/';

/** Serve the capture in `dir` to `page` on `origin`: row pages, then their assets, nothing else. */
export async function serveCapture(page, dir, origin) {
  const root = resolve(dir);
  await page.route('**/*', (route) => {
    const href = route.request().url();
    if (!href.startsWith(`${origin}/`)) return route.abort();
    const { pathname } = new URL(href);
    if (pathname.startsWith(PAGE_PREFIX)) {
      const file = servedFile(root, `/${pathname.slice(PAGE_PREFIX.length)}`);
      return file
        ? route.fulfill({ path: file, contentType: 'text/html; charset=utf-8' })
        : route.abort();
    }
    const asset = assetPath(href, origin);
    const file = asset ? servedFile(root, `/${asset}`, { decoded: true }) : null;
    return file ? route.fulfill({ path: file }) : route.abort();
  });
}

/** Open a captured row in `page`, at its viewport; answers its replayed window rect. */
export async function openCapturedRow(page, row, origin) {
  await page.setViewportSize(row.viewport);
  await page.goto(`${origin}${PAGE_PREFIX}${encodeURIComponent(row.html)}`, { waitUntil: 'load' });
  // Foundry loads its fonts eagerly; a static page loads a face only once text uses it, so ask for
  // each one the live page had. Every one must then load, or the replay measures a fallback.
  await page.evaluate(async (faces) => {
    const { fonts } = globalThis.document;
    await Promise.all(
      faces.map((family) =>
        fonts.load(`16px ${/^["']/.test(family) ? family : JSON.stringify(family)}`).catch(() => [])
      )
    );
    await fonts.ready;
  }, row.fontsLoaded ?? []);
  const lost = await page.evaluate((faces) => {
    const loaded = new Set(
      [...globalThis.document.fonts]
        .filter((face) => face.status === 'loaded')
        .map((face) => face.family)
    );
    return faces.filter((family) => !loaded.has(family));
  }, row.fontsLoaded ?? []);
  if (lost.length > 0) {
    throw new Error(
      `row ${row.id}: the replay did not load ${lost.join(', ')}, which the live page had`
    );
  }
  return await page.evaluate((root) => {
    const box = globalThis.document.querySelector(root)?.getBoundingClientRect();
    return box ? { left: box.left, top: box.top, width: box.width, height: box.height } : null;
  }, row.root);
}

/**
 * The `subject` half of a spec over the capture in `dir`. `rowOf(screen)` names the matrix row a
 * spec screen is measured on. The subject root is the row's own recorded window.
 */
export function snapshotSubject({
  dir,
  origin = 'http://localhost:30100',
  rowOf = (screen) => screen,
  ...rest
}) {
  const rows = readCapture(dir);
  let context = null;
  return {
    ...rest,
    root: null,
    async open(browser) {
      context = await browser.newContext({ javaScriptEnabled: false, deviceScaleFactor: 1 });
      const page = await context.newPage();
      await serveCapture(page, dir, origin);
      return { page, dispose: () => context.close() };
    },
    async navigate(page, screen) {
      const row = rows.get(rowOf(screen));
      if (!row) throw new Error(`screen "${screen}": the capture holds no reached row for it`);
      const drift = rectDrift(row.rect, await openCapturedRow(page, row, origin));
      if (drift) {
        throw new Error(
          `screen "${screen}" (row ${row.id}): the replayed window is not where Foundry drew it — ${drift}`
        );
      }
      // A navigation replaces the document, and the parity runtime with it.
      await installRuntime(page);
      this.root = row.root;
    },
  };
}
