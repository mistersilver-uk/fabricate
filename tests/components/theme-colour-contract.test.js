import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  STYLESHEET_PART_PATTERN,
  readStylesheet,
} from '../../scripts/lib/stylesheetSource.js';
import {
  dropRateTierColor,
  hazardFill,
  rampColour
} from '../../src/ui/svelte/util/dropRateTier.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const cssPath = resolve(repoRoot, 'styles/fabricate.css');
const productRoots = [
  resolve(repoRoot, 'src/ui'),
  resolve(repoRoot, 'styles')
];
const allowedExtensions = new Set(['.js', '.svelte', '.css']);
// The READ corpus is deliberately wider than `productRoots` above (issue 1499). Tokens are read
// from outside `src/ui` — `src/config/playerCharacterTypesMenu.js` does — and from `.mjs`, which
// `allowedExtensions` omits.
const readCorpusRoots = [resolve(repoRoot, 'src'), resolve(repoRoot, 'styles')];
const readCorpusExtensions = new Set(['.js', '.mjs', '.svelte', '.css']);
// `--fab-tag-*` is read as `var(--fab-tag-${token})`, which no static scan can see.
const dynamicTagReadSites = Object.freeze([
  { path: 'src/ui/svelte/util/managerColorTokens.js', marker: 'var(--fab-tag-${' },
  { path: 'src/ui/svelte/components/Medallion.svelte', marker: 'var(--fab-tag-${' },
  {
    path: 'src/ui/svelte/apps/manager/scoped/essenceScoped.js',
    marker: 'getPropertyValue(`--fab-tag-${'
  }
]);
const dynamicallyReadTokenPattern = /^--fab-tag-/;
// A theme foundation read only by the premium companion.
const companionReadTokens = Object.freeze(['--fab-on-info']);
const colourLiteralPattern = /(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|(?<![-\w])(?:white|black)(?![-\w]))/g;
const themeSelectors = Object.freeze({
  fabricate: ':root,\n:root[data-fabricate-theme="fabricate"],\n.fabricate[data-fabricate-theme="fabricate"]',
  mythwright: ':root[data-fabricate-theme="mythwright"],\n.fabricate[data-fabricate-theme="mythwright"]',
  'ironblood-forge': ':root[data-fabricate-theme="ironblood-forge"],\n.fabricate[data-fabricate-theme="ironblood-forge"]',
  'hearth-herb': ':root[data-fabricate-theme="hearth-herb"],\n.fabricate[data-fabricate-theme="hearth-herb"]',
  'starglass-arcana': ':root[data-fabricate-theme="starglass-arcana"],\n.fabricate[data-fabricate-theme="starglass-arcana"]',
  sovereign: ':root[data-fabricate-theme="sovereign"],\n.fabricate[data-fabricate-theme="sovereign"]',
  'foundry-native': ':root[data-fabricate-theme="foundry-native"],\n.fabricate[data-fabricate-theme="foundry-native"]'
});
const themePaletteAnchors = Object.freeze({
  fabricate: ['#111A23', '#15212B', '#1B2833', '#2C3B49', '#F1D1B5', '#D9B89C', '#E8C6A7', '#9AB89C', '#B97C78'],
  mythwright: ['#071116', '#0B1720', '#101D27', '#152633', '#F2F7F5', '#63D47B', '#58B7E8', '#F4C04F', '#FF5252'],
  'ironblood-forge': ['#141214', '#1F1A1D', '#2C2428', '#5A4A50', '#F0E2D4', '#C58B5A', '#8E9A8F', '#92A78B', '#A86D66'],
  'hearth-herb': ['#161C19', '#1F2924', '#2B3831', '#53695E', '#F1E9D8', '#C8A36E', '#9BB79E', '#AFC7A4', '#B98378'],
  'starglass-arcana': ['#121824', '#1A2232', '#243147', '#40506B', '#F2ECFF', '#9FC5E8', '#C7A6E6', '#9DC9BD', '#C78A96'],
  sovereign: ['#0A0E1A', '#101627', '#182036', '#2A3550', '#F2EAD6', '#CFC198', '#E4C066', '#81BE96', '#C96E66'],
  // `foundry-native` carries a TENTH anchor. `#BC8963` was this palette's accent AND its
  // warning, byte-identical, so one anchor pinned two roles and the accent could be re-pointed
  // without moving an anchor at all (issue 1096 re-pointed it to `#D9B06D`). Both are listed:
  'foundry-native': ['#0C0A14', '#111018', '#30282F', '#2E2833', '#F3F3F5', '#BC8963', '#D9B06D', '#706B70', '#617054', '#A16C60']
});

function collectProductFiles(rootPath, extensions = allowedExtensions) {
  const files = [];

  for (const entry of readdirSync(rootPath, { withFileTypes: true })) {
    const fullPath = resolve(rootPath, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectProductFiles(fullPath, extensions));
      continue;
    }

    if (extensions.has(extname(entry.name)) && !isStylesheetPart(fullPath)) {
      files.push(fullPath);
    }
  }

  return files;
}

/** A partial is read as part of the module sheet, never on its own (issue 1711). */
function isStylesheetPart(fullPath) {
  return STYLESHEET_PART_PATTERN.test(relative(repoRoot, fullPath).replaceAll('\\', '/'));
}

function readProductFile(filePath) {
  return filePath === cssPath ? readStylesheet() : readFileSync(filePath, 'utf8');
}

function lineNumber(source, index) {
  return source.slice(0, index).split(/\r?\n/).length;
}

function isInsideApprovedThemeBlock(filePath, source, index) {
  if (filePath !== cssPath) return false;

  // The theme block ends where the first product rule begins.
  const productStylesStart = source.indexOf('.fabricate :where(.window-content) h1');
  return productStylesStart !== -1 && index < productStylesStart;
}

function isSvelteBlockSyntax(source, index) {
  return source[index] === '#' && source[index - 1] === '{';
}

function blockFor(source, selector) {
  const start = source.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `missing block for ${selector}`);
  const bodyStart = source.indexOf('{', start) + 1;
  let depth = 1;

  for (let index = bodyStart; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') depth -= 1;
    if (depth === 0) return source.slice(bodyStart, index);
  }

  assert.fail(`unterminated block for ${selector}`);
}

function tokenNames(source) {
  return [...new Set([...source.matchAll(/--fab-[A-Za-z0-9-]+(?=\s*:)/g)].map(match => match[0]))].sort();
}

function tokenReferences(source) {
  return [...new Set([...source.matchAll(/var\((--fab-[A-Za-z0-9-]+)/g)].map(match => match[1]))].sort();
}

function fallbackBackedTokens(source) {
  return new Set([...source.matchAll(/var\((--fab-[A-Za-z0-9-]+)\s*,/g)].map(match => match[1]));
}

/** Source with `/* … *\/` runs removed, so prose cannot be mistaken for code. */
function stripCommentedSource(source) {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '');
}

/** Every `--fab-*` token the product reads through `var()`, across `styles/` and all of `src/`. */
function tokensReadByProduct() {
  const read = new Set();

  for (const filePath of readCorpusRoots.flatMap(root =>
    collectProductFiles(root, readCorpusExtensions)
  )) {
    for (const token of tokenReferences(stripCommentedSource(readProductFile(filePath)))) {
      read.add(token);
    }
  }

  return read;
}

/**
 * A parenthesised issue number `(#1066)` is a citation, not a colour: all digits, a `(` that does
 * not close a call such as `url(`, and a closing `)`. The repo's own citation form is `(issue N)`.
 */
function isIssueCitation(source, index, text) {
  return (
    /^#\d+$/.test(text) &&
    source[index - 1] === '(' &&
    !/\w/.test(source[index - 2] ?? ' ') &&
    source[index + text.length] === ')'
  );
}

/** The colour-literal sites of one file's source, as `path:line literal` strings. */
function colourLiteralOffendersIn(source, filePath) {
  const offenders = [];

  for (const match of source.matchAll(colourLiteralPattern)) {
    if (
      isInsideApprovedThemeBlock(filePath, source, match.index) ||
      isSvelteBlockSyntax(source, match.index) ||
      isIssueCitation(source, match.index, match[1])
    ) {
      continue;
    }

    offenders.push(`${relative(repoRoot, filePath)}:${lineNumber(source, match.index)} ${match[1]}`);
  }

  return offenders;
}

/** The base triples and the rung count one theme block gives an overlay ladder (`dark` or `light`). */
function overlayBases(block, ladder) {
  const source = stripCommentedSource(block);
  const declared = [...source.matchAll(new RegExp(String.raw`--fab-overlay-${ladder}-\d+\s*:`, 'g'))].length;
  const bases = [...source.matchAll(new RegExp(String.raw`--fab-overlay-${ladder}-\d+:\s*rgba?\(([^/)]+)`, 'g'))]
    .map(match => match[1].trim());

  return { declared, matched: bases.length, bases: new Set(bases) };
}

// Exact rung counts: a rung rewritten as hex or `color-mix` drops out of the base match.
const OVERLAY_RUNGS = Object.freeze({ dark: 11, light: 9 });

function findColourLiteralOffenders() {
  // Not `flatMap(collectProductFiles)`: `flatMap` passes the INDEX as the second argument.
  return productRoots
    .flatMap(root => collectProductFiles(root))
    .flatMap(filePath => colourLiteralOffendersIn(readProductFile(filePath), filePath));
}

describe('Theme colour contract', () => {
  it('defines the full supported theme catalog with complete Fabricate token coverage', () => {
    const css = readStylesheet();
    const rootBlock = blockFor(css, ':root');
    const themeBlocks = Object.fromEntries(
      Object.entries(themeSelectors).map(([themeId, selector]) => [themeId, blockFor(css, selector)])
    );
    const referenceThemeTokens = tokenNames(themeBlocks.fabricate);
    const rootTokens = new Set(tokenNames(rootBlock));
    const allDefinedTokens = new Set(tokenNames(css));
    const allReferencedFabTokens = tokenReferences(css);
    const tokensWithFallbacks = fallbackBackedTokens(css);

    // A floor, not a count: it catches a theme block gutted to a stub.
    assert.ok(referenceThemeTokens.length > 90, 'theme blocks should define the full Fabricate theme token surface');

    for (const [themeId, block] of Object.entries(themeBlocks)) {
      assert.deepEqual(
        tokenNames(block),
        referenceThemeTokens,
        `${themeId} should define the same theme-token surface as fabricate`
      );

      for (const value of themePaletteAnchors[themeId]) {
        assert.ok(block.includes(value), `${themeId} palette should define ${value}`);
      }
    }

    const unresolvedReferencedTokens = allReferencedFabTokens.filter(token =>
      !referenceThemeTokens.includes(token)
      && !rootTokens.has(token)
      && !allDefinedTokens.has(token)
      && !tokensWithFallbacks.has(token)
    );
    assert.deepEqual(
      unresolvedReferencedTokens,
      [],
      `all shared Fabricate token references should resolve from either the root token layer or every theme block:\n${unresolvedReferencedTokens.join('\n')}`
    );
  });

  // The only absolute presence check here.
  it('declares every companion-read token in every theme block', () => {
    const css = readStylesheet();
    const themeIdsInSheet = [
      ...new Set([...css.matchAll(/\[data-fabricate-theme="([^"]+)"\]/g)].map(match => match[1]))
    ].sort();

    assert.deepEqual(
      Object.keys(themeSelectors).sort(),
      themeIdsInSheet,
      `themeSelectors must name every theme block the sheet declares, or this assertion is `
        + `absolute only over a hand-written list: an unlisted theme is skipped here AND by the `
        + `parity assertion above, and the bare \`:root\` compound would resolve its companion `
        + `tokens to fabricate's values rather than leaving them unresolved`
    );

    const missing = Object.entries(themeSelectors).flatMap(([themeId, selector]) => {
      const declaredInBlock = tokenNames(stripCommentedSource(blockFor(css, selector)));

      return companionReadTokens
        .filter(token => !declaredInBlock.includes(token))
        .map(token => `${themeId} is missing ${token}`);
    });

    assert.deepEqual(
      missing,
      [],
      `every theme block must declare every companion-read token — the premium companion reads `
        + `them, and an unresolvable var() in an inherited property computes the inherited value, `
        + `so a missing declaration paints the theme's body ink instead of failing:\n`
        + `${missing.join('\n')}`
    );
  });

  it('declares no root-layer token the product never reads', () => {
    const css = readStylesheet();
    const declared = new Set([
      ...tokenNames(stripCommentedSource(blockFor(css, ':root'))),
      ...tokenNames(stripCommentedSource(blockFor(css, themeSelectors.fabricate)))
    ]);

    for (const site of dynamicTagReadSites) {
      const source = readFileSync(resolve(repoRoot, site.path), 'utf8');
      assert.ok(
        source.includes(site.marker),
        `${site.path} should still read a tag token dynamically via \`${site.marker}\` — the `
          + `--fab-tag-* exemption below is sound only while these reads exist, and without them `
          + `the exemption would keep nine dead tokens permanently invisible to this gate`
      );
    }

    const read = tokensReadByProduct();
    const unread = [...declared]
      .filter(
        token =>
          !read.has(token)
          && !dynamicallyReadTokenPattern.test(token)
          && !companionReadTokens.includes(token)
      )
      .sort();

    assert.deepEqual(
      unread,
      [],
      `every token declared in the root layer must be read by at least one var() in styles/ or `
        + `src/ — a declared token nothing reads is dead weight in seven theme blocks and in every `
        + `world's stylesheet download:\n${unread.join('\n')}`
    );
  });

  // Issue 1782: a banded fill is a ramp key or a semantic tone, so the ramp's tokens are the whole
  // of what a fill can paint. A token this module emits that no theme declares paints nothing.
  it('declares every token the drop-rate ramp emits, and the banded bars mix no colour', () => {
    const css = readStylesheet();
    const declared = tokenNames(stripCommentedSource(blockFor(css, themeSelectors.fabricate)));
    // Every fill the ramp can resolve, read through its own functions rather than its text.
    const fills = [
      ...Array.from({ length: 101 }, (_, rate) => dropRateTierColor(rate)),
      ...Array.from({ length: 101 }, (_, percent) => rampColour(hazardFill(percent))),
    ];
    const emitted = [...new Set(fills.flatMap(fill => tokenReferences(fill)))];

    assert.ok(emitted.includes('--fab-hazard-mid'), 'the risk scale resolves its named midpoint');
    assert.deepEqual(
      emitted.filter(token => !declared.includes(token)),
      [],
      'every token util/dropRateTier.js emits is declared in the fabricate theme block'
    );

    for (const path of [
      'src/ui/svelte/apps/gathering/ChanceBar.svelte',
      'src/ui/svelte/components/BandedBar.svelte',
    ]) {
      // ratchet-exempt(source-pin): issue 1782 V&A 4 names this absence; a mix is invisible to a mount
      const source = readFileSync(resolve(repoRoot, path), 'utf8');
      assert.doesNotMatch(source, /color-mix\(/u, `${path} names a theme token instead of a mix`);
    }
  });

  it('anchors the end of the theme block on one product rule', () => {
    const source = readStylesheet();
    const anchor = '.fabricate :where(.window-content) h1';
    assert.equal(source.split(anchor).length - 1, 1);
  });

  it('keeps product UI colour literals inside theme token declarations', () => {
    const offenders = findColourLiteralOffenders();

    assert.deepEqual(
      offenders,
      [],
      `product UI colour literals must use theme variables outside approved theme blocks; cite an `
        + `issue as \`(issue N)\`, which reads as prose:\n${offenders.join('\n')}`
    );
  });

  // Issue 1770: `mythwright` bases its ladder on `0 0 0`, not on `--fab-bg-0`, so the invariant is
  // one base per theme and ladder, never a fixed derivation.
  it('expresses each overlay ladder of every theme from one base triple', () => {
    const css = readStylesheet();

    for (const [themeId, selector] of Object.entries(themeSelectors)) {
      for (const [ladder, rungs] of Object.entries(OVERLAY_RUNGS)) {
        const { declared, matched, bases } = overlayBases(blockFor(css, selector), ladder);

        assert.equal(declared, rungs, `${themeId} declares ${rungs} --fab-overlay-${ladder}-* rungs`);
        assert.equal(matched, rungs, `${themeId} writes every ${ladder} rung as rgb(r g b / a)`);
        assert.equal(
          bases.size,
          1,
          `${themeId} should express every --fab-overlay-${ladder}-* rung from one base triple, found: ${[...bases].join(' | ')}`
        );
      }
    }
  });

  it('reports a ladder with two bases and a rung that no longer reads as rgb', () => {
    const twoBases = '--fab-overlay-dark-05: rgb(0 0 0 / 5%);\n--fab-overlay-dark-10: rgb(1 1 1 / 10%);';
    const hexRung = '--fab-overlay-dark-05: rgb(0 0 0 / 5%);\n--fab-overlay-dark-10: #000;';
    const commented = '/* --fab-overlay-dark-10: rgb(9 9 9 / 10%); */\n--fab-overlay-dark-05: rgb(0 0 0 / 5%);';

    assert.deepEqual([...overlayBases(twoBases, 'dark').bases], ['0 0 0', '1 1 1']);
    assert.notEqual(overlayBases(hexRung, 'dark').matched, overlayBases(hexRung, 'dark').declared);
    assert.deepEqual([...overlayBases(commented, 'dark').bases], ['0 0 0'], 'a commented rung is not read');
    assert.equal(overlayBases(twoBases, 'light').declared, 0, 'the light ladder is read separately');
  });

  it('exempts a parenthesised issue citation and flags every other issue-number form', () => {
    const scan = source => colourLiteralOffendersIn(source, resolve(repoRoot, 'src/ui/x.js'));

    assert.deepEqual(scan('// see (#1066)'), [], 'a parenthesised citation is not a colour');
    assert.deepEqual(scan('(#1066)'), [], 'a citation at offset 0 is exempt');
    for (const flagged of [
      '// see #1066',
      '/* #1066 */',
      '(#1a2)',
      'url(#123)',
      'fill: url(#1066)',
      'x(#1066)',
      '(#1066, #1067)',
      'a { color: #1066; }'
    ]) {
      assert.notDeepEqual(scan(flagged), [], `${flagged} still reads as a colour literal`);
    }
  });
});
