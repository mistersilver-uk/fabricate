/**
 * The publishable-subset reader over a manifest that spreads a sibling module's entries: they are
 * read in place, so an entry there counts as published, and a candidate neither spread nor listed
 * still fails.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MANIFEST_PATH } from './helpers/designSystemRatchet.js';
import {
  EXCLUSIONS_PATH,
  EXCLUSION_FAILURE_CODES as ISSUE,
  PUBLISHED_MANIFEST_PATH,
  contextOf,
  exclusionOutcome,
} from './helpers/publishedComponentPublishable.js';

const path = (name) => `src/ui/svelte/components/${name}.svelte`;
const entry = (name) =>
  `Object.freeze({ name: '${name}', path: '${path(name)}', version: 1, props: Object.freeze({}), rest: false, root: 'any' })`;
const SIBLING = 'src/ui/publishedSiblingManifest.js';

/**
 * A tree whose manifest publishes `own` and spreads the sibling's `spread`, beside two candidates;
 * `sibling` replaces the sibling module's text, `null` leaving the file absent.
 */
function tree(
  own,
  spread,
  sibling = `export const SIBLING = Object.freeze([${spread.map(entry).join(',')}]);\n`
) {
  const files = {
    [MANIFEST_PATH]: JSON.stringify({
      designSystemPrimitives: ['Alpha', 'Beta'].map((name) => ({
        path: path(name),
        scope: 'shared',
      })),
      notAPrimitive: [],
    }),
    [EXCLUSIONS_PATH]: JSON.stringify({ exclusions: [] }),
    [PUBLISHED_MANIFEST_PATH]: `import { SIBLING } from './publishedSiblingManifest.js';\nexport const PUBLISHED_COMPONENT_MANIFEST = Object.freeze([${own.map(entry).join(',')}, ...SIBLING]);\n`,
    [SIBLING]: sibling ?? undefined,
    [path('Alpha')]: '<script></script>\n<div>a</div>\n',
    [path('Beta')]: '<script></script>\n<div>b</div>\n',
  };
  return contextOf((file) => files[file]);
}

describe('a manifest spreading a sibling module', () => {
  it('reads the spread entries in place, after the manifest’s own', () => {
    assert.deepEqual(
      tree(['Alpha'], ['Beta']).manifest.map(({ name }) => name),
      ['Alpha', 'Beta']
    );
  });

  it('counts a spread entry as published', () => {
    assert.deepEqual(exclusionOutcome(tree(['Alpha'], ['Beta'])).identities, []);
  });

  it('still fails a publishable candidate that neither the manifest nor its sibling publishes', () => {
    assert.deepEqual(exclusionOutcome(tree(['Alpha'], [])).identities, [
      [ISSUE.PUBLISHABLE_UNACCOUNTED, path('Beta')],
    ]);
  });

  it('names its own error when the sibling module is absent or exports no such list', () => {
    const fault = (why) => ({ name: 'PublishableGateError', message: new RegExp(why) });
    assert.throws(() => tree(['Alpha'], [], null).manifest, fault(`${SIBLING} is absent`));
    assert.throws(
      () => tree(['Alpha'], [], 'export const OTHER = [];\n').manifest,
      fault(`${SIBLING} does not export it`)
    );
  });
});
