/**
 * The Premium page that the Manager links to. The Manager targets `/premium/#downtime` and
 * `/premium/#relic`, so the permalink and both heading ids are a contract. This file pins
 * identifiers, paths and the conditional Relic links, never the page's wording.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS_ROOT = path.join(REPO_ROOT, 'docs');
const PAGE = readFileSync(path.join(DOCS_ROOT, 'premium', 'index.md'), 'utf8').replaceAll(
  '\r\n',
  '\n'
);

/** The front-matter block between the opening and closing `---` lines. */
const FRONT_MATTER = PAGE.split('\n---\n', 1)[0];

/** An `<h2>` or Kramdown heading line that ends in the given `{#id}` attribute. */
const headingWithId = (id) => new RegExp(String.raw`^## .+\{#${id}\}\s*$`, 'm');

test('the page is published at /premium/ in the default layout', () => {
  assert.match(FRONT_MATTER, /^layout: default$/m);
  assert.match(FRONT_MATTER, /^permalink: \/premium\/$/m);
});

test('the downtime and relic anchors are bound to level-two headings', () => {
  assert.match(PAGE, headingWithId('downtime'));
  assert.match(PAGE, headingWithId('relic'));
});

test('every image the page names exists on disk', () => {
  const sources = [
    ...PAGE.matchAll(/(?:src|href)="\{\{ '([^']+\.webp)' \| relative_url \}\}"/g),
  ].map((m) => m[1]);
  assert.ok(sources.length > 0);
  for (const source of sources) {
    assert.ok(existsSync(path.join(DOCS_ROOT, source)), `${source} is missing`);
  }
});

test('no root-relative link or image skips the base path', () => {
  const rootRelative = [...PAGE.matchAll(/(?:src|href)="(\/[^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(rootRelative, []);
  assert.doesNotMatch(PAGE, /\]\(\/[^)]*\)/);
});

test('each Relic link is printed only when its front-matter URL is set', () => {
  for (const key of ['relic_sample_url', 'relic_shop_url']) {
    assert.match(
      FRONT_MATTER,
      new RegExp(String.raw`^${key}:\s*$`, 'm'),
      `${key} should ship empty`
    );
    assert.match(
      PAGE,
      new RegExp(String.raw`\{%-? if page\.${key}[ %]`),
      `${key} link is not guarded`
    );
    const hrefs = [...PAGE.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    assert.ok(hrefs.includes(`{{ page.${key} }}`));
  }
});

test('no Kramdown attribute is left unbound', () => {
  const body = PAGE.slice(FRONT_MATTER.length);
  for (const line of body.split('\n')) {
    assert.doesNotMatch(line, /^\{:/);
  }
});
