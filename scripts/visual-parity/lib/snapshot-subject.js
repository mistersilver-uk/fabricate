/**
 * A subject read from a Foundry parity capture rather than booted live: each screen is one matrix
 * row's MHTML snapshot, replayed with JavaScript off at the viewport it was taken at, so both passes
 * measure Fabricate as Foundry drew it (core CSS, the system sheet, window chrome, loaded fonts).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { rectDrift } from '../../foundry-smoke/parity/manifest.mjs';

import { installRuntime } from './page-runtime.js';

/** The capture's manifest, its reached rows by id. */
export function readCapture(dir) {
  const manifest = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8'));
  return new Map(
    manifest.entries.filter((entry) => entry.status === 'reached').map((entry) => [entry.id, entry])
  );
}

/**
 * The `subject` half of a spec over the capture in `dir`. `rowOf(screen)` names the matrix row a
 * spec screen is measured on. The subject root is the row's own recorded window, so a spec cannot
 * point it anywhere else.
 */
export function snapshotSubject({ dir, rowOf = (screen) => screen, ...rest }) {
  const rows = readCapture(dir);
  let context = null;
  return {
    ...rest,
    root: null,
    async open(browser) {
      context = await browser.newContext({ javaScriptEnabled: false, deviceScaleFactor: 1 });
      const page = await context.newPage();
      return { page, dispose: () => context.close() };
    },
    async navigate(page, screen) {
      const row = rows.get(rowOf(screen));
      if (!row) throw new Error(`screen "${screen}": the capture holds no reached row for it`);
      await page.setViewportSize(row.viewport);
      await page.goto(pathToFileURL(resolve(dir, row.mhtml)).href, { waitUntil: 'load' });
      const replayed = await page.evaluate((root) => {
        const box = globalThis.document.querySelector(root)?.getBoundingClientRect();
        return box ? { left: box.left, top: box.top, width: box.width, height: box.height } : null;
      }, row.root);
      const drift = rectDrift(row.rect, replayed);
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
