/**
 * The GM Downtime route below the 680px Manager rung: its side rail stacks above the workspace,
 * as every stacked Manager route's rail does, a strip capped at 320px and ruled off beneath, so
 * the companion's board is handed the Manager's whole width; the workspace stays a bounded row,
 * so the board keeps its own scroller. Above the rung the rail stays beside the workspace.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { openLayoutContext } from '../helpers/layout-harness.js';

import { css } from './manager-layout-shared.js';

/** Thirty nav rows, more than the strip holds, so the cap is measured and not just declared. */
const ROWS = Array.from({ length: 30 }, (_, at) => `<div style="height:28px">Row ${at}</div>`);

/** The Downtime route at `managerWidth` by `managerHeight`, its rail's box against the workspace's. */
async function readRail(managerWidth, managerHeight = 760) {
  const context = await openLayoutContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  try {
    await page.setContent(
      `<style>${css}</style><div style="width:${managerWidth}px;height:${managerHeight}px">` +
        `<div class="fabricate-manager" data-manager-view="world-downtime">` +
        `<div class="manager-titlebar">titlebar</div>` +
        // The route header a companion's tab draws: a trail, a title and a line under it.
        `<div class="fabricate-page-header manager-header" style="height:190px">header</div>` +
        `<div class="manager-body"><aside class="manager-rail">${ROWS.join('')}</aside>` +
        `<main class="manager-main"><div style="height:2000px">board</div></main>` +
        `</div></div></div>`
    );
    return await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const rail = box('.manager-rail');
      const main = box('.manager-main');
      const body = box('.manager-body');
      const style = getComputedStyle(document.querySelector('.manager-rail'));
      return {
        stacked: rail.bottom <= main.top + 0.5 && Math.abs(rail.left - main.left) < 0.5,
        beside: rail.right <= main.left + 0.5 && Math.abs(rail.top - main.top) < 0.5,
        railHeight: Math.round(rail.height),
        mainWidth: Math.round(main.width),
        bodyWidth: Math.round(body.width),
        mainBounded: Math.round(main.bottom) <= Math.round(body.bottom),
        mainHeight: Math.round(main.height),
        bodyHeight: Math.round(body.height),
        rule: [style.borderRightWidth, style.borderBottomWidth].join(' '),
      };
    });
  } finally {
    await context.close();
  }
}

test('the Downtime rail stacks above the workspace at 680px and below, and stays beside it above', async () => {
  for (const width of [900, 700, 681]) {
    const read = await readRail(width);
    assert.ok(read.beside && !read.stacked, `the rail sits beside the workspace at ${width}px`);
    assert.equal(read.rule, '1px 0px', `ruled off at its side at ${width}px`);
  }
  for (const width of [680, 679, 600, 480]) {
    const read = await readRail(width);
    assert.ok(read.stacked, `the rail stacks above the workspace at ${width}px`);
    assert.equal(read.mainWidth, read.bodyWidth, `the board takes the whole width at ${width}px`);
    assert.ok(read.railHeight <= 320, `the strip is capped at 320px at ${width}px`);
    assert.equal(read.rule, '0px 1px', `and ruled off beneath at ${width}px`);
    assert.ok(read.mainBounded, `the workspace stays inside the body at ${width}px`);
    assert.ok(read.mainHeight > 0, `and keeps a real height at ${width}px (${read.mainHeight})`);
  }
});

test('the stacked Downtime strip leaves the board the larger share of a short Manager', async () => {
  for (const [width, height] of [
    [480, 640],
    [600, 720],
  ]) {
    const read = await readRail(width, height);
    const at = `${width} x ${height}`;
    assert.ok(read.stacked, `stacked at ${at}`);
    assert.ok(read.mainHeight > read.railHeight, `the board outgrows the strip at ${at}`);
    assert.ok(
      read.mainHeight >= read.bodyHeight * 0.6 - 1,
      `the board keeps at least 60% of the body at ${at} (${read.mainHeight} of ${read.bodyHeight})`
    );
    assert.ok(read.railHeight >= 96, `the strip still shows its navigation at ${at}`);
  }
});
