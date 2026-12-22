/** Guard against CSS bleed out of Fabricate's windows. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { readStylesheet } from '../scripts/lib/stylesheetSource.js';

// Selector preludes that are allowed to apply globally. `:root` carries the
// `--fab-*` custom property definitions (inert until referenced, so no bleed).
function isNamespaced(selector) {
  return selector.startsWith('.fabricate') || selector.startsWith(':root');
}

// Strip /* ... */ comments so braces/commas inside them aren't parsed as syntax.
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

// Split a selector list on commas that separate selectors, ignoring commas
// nested inside `:is(...)`, `:where(...)`, `:not(...)`, etc.
function splitTopLevelCommas(prelude) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of prelude) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts;
}

/**
 * Collect every selector prelude in the stylesheet, and every `@keyframes` name. We track brace
 * depth and read the text preceding each `{`. A keyframes block's `from`, `to` and percentage stops
 * select nothing, so they are skipped; its name is global, so it is collected instead.
 */
function collectPreludes(css) {
  const selectors = [];
  const keyframes = [];
  let buffer = '';
  let depth = 0;
  let keyframesDepth = -1;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '{') {
      const prelude = buffer.trim();
      buffer = '';
      depth++;
      if (prelude.startsWith('@keyframes')) {
        keyframes.push(prelude.slice('@keyframes'.length).trim());
        keyframesDepth = depth;
      } else if (keyframesDepth < 0 && prelude && !prelude.startsWith('@')) {
        for (const part of splitTopLevelCommas(prelude)) {
          const selector = part.trim();
          if (selector) selectors.push(selector);
        }
      }
      // For `@media`/`@container` blocks the inner rules sit at the next level;
      // because we never skip ahead, the loop keeps reading and validates them.
    } else if (ch === '}') {
      buffer = '';
      if (depth === keyframesDepth) keyframesDepth = -1;
      depth = Math.max(0, depth - 1);
    } else {
      buffer += ch;
    }
  }
  return { selectors, keyframes };
}

const { selectors, keyframes } = collectPreludes(stripComments(readStylesheet()));

describe('fabricate.css namespacing', () => {
  it('parses a non-trivial number of selectors', () => {
    // Sanity check so a parser regression can't make the guard vacuously pass.
    assert.ok(selectors.length > 100, `expected many selectors, got ${selectors.length}`);
  });

  it('namespaces every selector under .fabricate (or :root)', () => {
    const offenders = selectors.filter((selector) => !isNamespaced(selector));
    assert.deepEqual(
      offenders,
      [],
      `Unscoped selectors will bleed into other modules' sheets. Namespace them ` +
        `under a .fabricate* root class:\n  ${offenders.join('\n  ')}`
    );
  });

  it('names every keyframes block under fabricate-, since an animation name is global', () => {
    assert.ok(keyframes.length > 0, 'the module sheet declares the data table edge cues');
    const offenders = keyframes.filter((name) => !name.startsWith('fabricate-'));
    assert.deepEqual(offenders, [], `Unprefixed keyframes: ${offenders.join(', ')}`);
  });
});
