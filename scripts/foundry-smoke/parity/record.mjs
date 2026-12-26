/**
 * One matrix row's record: a PNG of the Fabricate window, a tall PNG of its whole content, a
 * static page bundle (`bundle.mjs`), its structure outline and digest (`structure.mjs`), and the
 * manifest facts a replay needs to stand in for the page.
 */

import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { faceKey, writeBundle } from './bundle.mjs';
import { structureDigest, structureOutline, structureText } from './structure.mjs';

/** The families the capture expects Foundry to have loaded before anything is recorded. */
const EXPECTED_FONTS = ['Signika'];

/** In-page: wait for fonts and animations, and copy every live form value into markup. */
export async function settleAndMirror(root) {
  await document.fonts.ready;
  const element = document.querySelector(root);
  if (!element) return { missing: true };
  // A busy spinner never finishes, so it is held on its first frame instead of waited for.
  const finished = (animation) => {
    if (animation.effect?.getComputedTiming().endTime !== Infinity) {
      return animation.finished.catch(() => {});
    }
    animation.pause();
    animation.currentTime = 0;
    return null;
  };
  await Promise.all(element.getAnimations({ subtree: true }).map(finished));
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  for (const input of document.querySelectorAll(
    'input:not([type="password"]):not([type="hidden"])'
  )) {
    input.setAttribute('value', input.value);
    if (input.checked) input.setAttribute('checked', '');
    else input.removeAttribute('checked');
  }
  for (const area of document.querySelectorAll('textarea')) area.textContent = area.value;
  for (const select of document.querySelectorAll('select')) {
    for (const option of select.options) {
      if (option.selected) option.setAttribute('selected', '');
      else option.removeAttribute('selected');
    }
  }
  const rect = element.getBoundingClientRect();
  const focused = document.activeElement;
  const describe = (node) =>
    node && node !== document.body
      ? `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${[...node.classList]
          .slice(0, 3)
          .map((name) => `.${name}`)
          .join('')}`
      : null;
  const dialogs = [...document.querySelectorAll('.application.dialog, dialog[open]')].map((node) =>
    node.textContent.trim().replaceAll(/\s+/g, ' ').slice(0, 160)
  );
  return {
    rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    focused: describe(focused),
    dialogs,
    fonts: [...document.fonts]
      .filter((face) => face.status === 'loaded')
      .map(({ family, weight, style }) => ({ family, weight, style })),
  };
}

/** In-page: computed styles and rects of the root and its first descendants, for the fidelity check. */
function probe(root) {
  const element = document.querySelector(root);
  const nodes = [element, ...element.querySelectorAll('*')].slice(0, 60);
  const keys = [
    'color',
    'backgroundColor',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'paddingLeft',
    'borderTopWidth',
    'borderRadius',
    'gap',
  ];
  return nodes.map((node, index) => {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    return {
      index,
      tag: node.tagName.toLowerCase(),
      styles: Object.fromEntries(keys.map((key) => [key, style[key]])),
      rect: [box.left, box.top, box.width, box.height].map((value) => Math.round(value * 10) / 10),
    };
  });
}

/** Record `row` from `page`, whose Fabricate window is `root`; answers the manifest entry. */
export async function recordRow({
  page,
  row,
  root,
  outDir,
  saved,
  tall,
  probeRow = false,
  note = null,
  pngOnly = false,
}) {
  await page.bringToFront();
  const facts = await page.evaluate(settleAndMirror, root);
  if (facts.missing) throw new Error(`the window ${root} is not on the page`);
  const missingFonts = EXPECTED_FONTS.filter((family) =>
    facts.fonts.every((loaded) => loaded.family.replaceAll(/["']/g, '') !== family)
  );
  if (missingFonts.length > 0) {
    throw new Error(`fonts not loaded before the snapshot: ${missingFonts.join(', ')}`);
  }
  const outline = await page.evaluate(structureOutline, root);
  const structure = {
    file: `${row.id}.structure.txt`,
    digest: structureDigest(outline, facts.dialogs),
  };
  await writeFile(join(outDir, structure.file), structureText(outline, facts.dialogs));
  const png = `${row.id}.png`;
  const { left: x, top: y, width, height } = facts.rect;
  await page.screenshot({
    path: join(outDir, png),
    clip: { x, y, width, height },
    timeout: 20_000,
  });
  const bundle = await writeBundle({ page, id: row.id, outDir, saved });
  const probeFile = probeRow ? `${row.id}.probe.json` : null;
  if (probeFile) {
    await writeFile(join(outDir, probeFile), JSON.stringify(await page.evaluate(probe, root)));
  }
  let tallPng = null;
  if (tall) {
    tallPng = `${row.id}.tall.png`;
    await tall(join(outDir, tallPng));
  }
  return {
    id: row.id,
    status: 'reached',
    app: row.app,
    root,
    viewport: page.viewportSize(),
    deviceScaleFactor: 1,
    rect: facts.rect,
    focused: facts.focused,
    dialogs: facts.dialogs,
    structure,
    png,
    tallPng,
    html: bundle.file,
    missingAssets: bundle.missing,
    probe: probeFile,
    note,
    pngOnly,
    fontsLoaded: [...new Set(facts.fonts.map(faceKey))].sort((a, b) => a.localeCompare(b)),
    unreadableSheets: bundle.unreadable,
  };
}
