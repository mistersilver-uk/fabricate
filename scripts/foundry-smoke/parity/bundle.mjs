/**
 * A self-contained snapshot of the live page: its markup with every stylesheet inlined in cascade
 * order (imported, layered and constructed sheets included), and the fonts and images those
 * sheets and the markup reference, saved once under `assets/` by their path on the Foundry
 * server. A replay serves `assets/` back on the same origin, so nothing is re-fetched or re-run.
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';

/** The CSS keywords and numbers a font-weight or font-style descriptor may hold; else a default. */
const descriptor = (value, fallback) =>
  /^[\w\s.-]+$/.test(String(value ?? '')) ? String(value) : fallback;

/** A unicode-range descriptor, when the definition gives a well-formed one. */
const unicodeRange = (value) =>
  typeof value === 'string' &&
  /^\s*U\+[\da-f?]+(-[\da-f]+)?(\s*,\s*U\+[\da-f?]+(-[\da-f]+)?)*\s*$/i.test(value)
    ? ` unicode-range: ${value.trim()};`
    : '';

/**
 * `@font-face` rules for Foundry's font definitions (`CONFIG.fontDefinitions` and the `core.fonts`
 * setting). Foundry loads those through the FontFace API, so no sheet declares them and a static
 * snapshot would draw their text in a fallback face.
 */
export function fontFaceRules(definitions) {
  const rules = [];
  for (const [family, definition] of Object.entries(definitions ?? {})) {
    for (const font of definition?.fonts ?? []) {
      const urls = (font?.urls ?? []).filter((url) => typeof url === 'string' && url.length > 0);
      if (urls.length === 0) continue;
      const src = urls.map((url) => `url(${JSON.stringify(url)})`).join(', ');
      rules.push(
        `@font-face { font-family: ${JSON.stringify(family)}; src: ${src}; ` +
          `font-weight: ${descriptor(font.weight, '400')}; font-style: ${descriptor(font.style, 'normal')};` +
          `${unicodeRange(font.unicodeRange)} }`
      );
    }
  }
  return rules.join('\n');
}

/** Core and world font definitions together; Foundry loads both, so a shared family keeps both lists. */
export function mergeFontDefinitions(core, world) {
  const merged = {};
  for (const source of [core, world]) {
    for (const [family, definition] of Object.entries(source ?? {})) {
      merged[family] = { fonts: [...(merged[family]?.fonts ?? []), ...(definition?.fonts ?? [])] };
    }
  }
  return merged;
}

/** In-page: Foundry's core and world font definitions, as `mergeFontDefinitions` takes them. */
export function fontDefinitions() {
  let world;
  try {
    world = globalThis.game?.settings?.get?.('core', 'fonts');
  } catch {
    world = undefined;
  }
  return { core: globalThis.CONFIG?.fontDefinitions, world };
}

const WEIGHT_KEYWORDS = { normal: '400', bold: '700' };

/** A loaded face as one comparable key: its family unquoted, its weight as a number, its style. */
export function faceKey({ family, weight, style }) {
  const name = String(family).replaceAll(/^["']|["']$/g, '');
  const heavy = WEIGHT_KEYWORDS[String(weight)] ?? String(weight);
  return `${name}|${heavy}|${style}`;
}

/**
 * In-page: the document as static markup, and every same-origin URL it still needs. `fontRules`
 * declares the faces Foundry adds by script; they go last, as script-added faces follow the sheets'
 * own in the live page's font set, so the later face wins for matching descriptors there too.
 */
export function serializePage(fontRules = '') {
  const urls = new Set();
  const absolute = (value, base) => {
    try {
      return new URL(value, base).href;
    } catch {
      return value;
    }
  };
  const rewrite = (text, base) =>
    text.replaceAll(/url\((["']?)([^"')]+)\1\)/g, (match, _quote, value) => {
      if (value.startsWith('data:') || value.startsWith('#')) return match;
      const href = absolute(value, base);
      urls.add(href);
      return `url("${href}")`;
    });
  const grouping = (rule) =>
    [
      'CSSMediaRule',
      'CSSSupportsRule',
      'CSSLayerBlockRule',
      'CSSContainerRule',
      'CSSScopeRule',
    ].includes(rule.constructor.name);
  const unreadable = [];
  const sheetText = (sheet, base) => {
    let rules;
    try {
      rules = [...sheet.cssRules];
    } catch {
      unreadable.push(sheet.href ?? 'an inline sheet');
      return '';
    }
    return rules.map((rule) => ruleText(rule, sheet.href ?? base)).join('\n');
  };
  function ruleText(rule, base) {
    if (rule.constructor.name === 'CSSImportRule') {
      const inner = rule.styleSheet ? sheetText(rule.styleSheet, rule.styleSheet.href ?? base) : '';
      const media = rule.media?.mediaText;
      const layer = rule.layerName;
      let text = inner;
      if (rule.supportsText) text = `@supports ${rule.supportsText}{${text}}`;
      if (media) text = `@media ${media}{${text}}`;
      if (layer !== null && layer !== undefined)
        text = `@layer${layer ? ` ${layer}` : ''}{${text}}`;
      return text;
    }
    if (grouping(rule)) {
      const head = rule.cssText.slice(0, rule.cssText.indexOf('{'));
      return `${head}{${[...rule.cssRules].map((inner) => ruleText(inner, base)).join('\n')}}`;
    }
    return rewrite(rule.cssText, base);
  }
  const sheets = [...document.styleSheets]
    .filter((sheet) => !sheet.disabled)
    .map((sheet) => {
      const media = sheet.media?.mediaText;
      const text = sheetText(sheet, document.baseURI);
      return media && media !== 'all' ? `@media ${media}{${text}}` : text;
    });
  for (const sheet of document.adoptedStyleSheets ?? [])
    sheets.push(sheetText(sheet, document.baseURI));
  if (fontRules) sheets.push(rewrite(fontRules, document.baseURI));

  const clone = document.documentElement.cloneNode(true);
  for (const node of clone.querySelectorAll(
    'script, link[rel~="stylesheet"], style, link[rel="preload"]'
  )) {
    node.remove();
  }
  for (const node of clone.querySelectorAll('[src]')) {
    const href = absolute(node.getAttribute('src'), document.baseURI);
    node.setAttribute('src', href);
    urls.add(href);
  }
  for (const node of clone.querySelectorAll('[style*="url("]')) {
    node.setAttribute('style', rewrite(node.getAttribute('style'), document.baseURI));
  }
  const head = clone.querySelector('head');
  for (const text of sheets) {
    const style = document.createElement('style');
    style.textContent = text;
    head.append(style);
  }
  return {
    html: `<!DOCTYPE html>\n${clone.outerHTML}`,
    urls: [...urls].filter((href) => href.startsWith(location.origin)),
    unreadable,
    origin: location.origin,
  };
}

/** Where an asset's URL lives under `assets/`, or `null` for one that would leave it. */
export function assetPath(href, origin) {
  if (!href.startsWith(`${origin}/`)) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(new URL(href).pathname);
  } catch {
    return null;
  }
  const path = normalize(decoded).replace(/^[/\\]+/, '');
  return path.startsWith('..') || path.length === 0 ? null : join('assets', path);
}

/**
 * Write `page` as `<outDir>/<id>.html` and fetch each asset not already saved. Answers the html
 * file name, the assets that could not be fetched and the sheets that could not be read.
 */
export async function writeBundle({ page, id, outDir, saved }) {
  const { core, world } = await page.evaluate(fontDefinitions);
  const fontRules = fontFaceRules(mergeFontDefinitions(core, world));
  const { html, urls, origin, unreadable } = await page.evaluate(serializePage, fontRules);
  const file = `${id}.html`;
  await writeFile(join(outDir, file), html);
  const missing = [];
  for (const href of urls) {
    const path = assetPath(href, origin);
    if (!path || saved.has(path)) continue;
    const response = await page.request.get(href).catch(() => null);
    if (!response?.ok()) {
      missing.push(href);
      continue;
    }
    saved.add(path);
    await mkdir(dirname(join(outDir, path)), { recursive: true });
    await writeFile(join(outDir, path), await response.body());
  }
  return { file, missing, unreadable };
}
