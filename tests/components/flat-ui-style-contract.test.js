import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  STYLESHEET_ENTRY,
  STYLESHEET_PART_PATTERN,
  readStylesheet,
} from '../../scripts/lib/stylesheetSource.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const productRoots = [
  resolve(repoRoot, 'src/ui'),
  resolve(repoRoot, 'styles')
];
const allowedExtensions = new Set(['.js', '.svelte', '.css']);
const gradientPattern = /\b(?:linear|radial|conic)-gradient\s*\(/g;
const allowedGradientSelectors = [
  '.fabricate-manager .manager-tool-breakage-chance-control'
];

function collectProductFiles(rootPath) {
  const files = [];

  for (const entry of readdirSync(rootPath, { withFileTypes: true })) {
    const fullPath = resolve(rootPath, entry.name);

    if (entry.isDirectory()) {
      files.push(...collectProductFiles(fullPath));
      continue;
    }

    const file = relative(repoRoot, fullPath).replaceAll('\\', '/');
    if (allowedExtensions.has(extname(entry.name)) && !STYLESHEET_PART_PATTERN.test(file)) {
      files.push(fullPath);
    }
  }

  return files;
}

function isAllowedGradientUse(filePath, source, index) {
  if (filePath !== resolve(repoRoot, STYLESHEET_ENTRY)) return false;

  const ruleStart = source.lastIndexOf('}', index) + 1;
  const ruleOpen = source.lastIndexOf('{', index);
  if (ruleOpen < ruleStart) return false;

  const selectorText = source.slice(ruleStart, ruleOpen).trim();
  return allowedGradientSelectors.some(selector => selectorText.includes(selector));
}

describe('Flat UI style contract', () => {
  it('contains no gradients in product UI source files', () => {
    const offenders = productRoots
      .flatMap((rootPath) => collectProductFiles(rootPath))
      .filter((filePath) => {
        const source =
          filePath === resolve(repoRoot, STYLESHEET_ENTRY)
            ? readStylesheet()
            : readFileSync(filePath, 'utf8');
        let match;

        gradientPattern.lastIndex = 0;
        while ((match = gradientPattern.exec(source))) {
          if (!isAllowedGradientUse(filePath, source, match.index)) return true;
        }

        return false;
      })
      .map((filePath) => relative(repoRoot, filePath))
      .sort();

    assert.deepEqual(
      offenders,
      [],
      `product UI files should not contain unapproved gradients, but found: ${offenders.join(', ')}`
    );
  });

  it('uses no blur-based glass in product UI source files', () => {
    const blurPattern = /backdrop-filter\s*:|filter\s*:[^;]*\bblur\(/;
    const offenders = productRoots
      .flatMap((rootPath) => collectProductFiles(rootPath))
      .filter((filePath) =>
        blurPattern.test(
          filePath === resolve(repoRoot, STYLESHEET_ENTRY)
            ? readStylesheet()
            : readFileSync(filePath, 'utf8')
        )
      )
      .map((filePath) => relative(repoRoot, filePath))
      .sort((a, b) => a.localeCompare(b));

    assert.deepEqual(offenders, []);
  });

  it('loads every font face from the shipped font asset path', () => {
    const urls = [...readStylesheet().matchAll(/@font-face\s*\{[^}]*\}/g)].flatMap(([block]) =>
      [...block.matchAll(/url\(\s*["']?([^"')]+)/g)].map(([, url]) => url)
    );
    assert.ok(urls.length > 0, 'the sheet declares font faces');
    assert.deepEqual(
      urls.filter((url) => !url.startsWith('../assets/fonts/')),
      []
    );
  });
});
