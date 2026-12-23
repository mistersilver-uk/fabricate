/** `<ListRow frame>` — the unpublished opt-in that drops a dense row's own box, so a caller frames a list of rows. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const component = (name) => `src/ui/svelte/components/${name}.svelte`;
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-list-row-frame-',
  compiledModules: ['Medallion', 'ListRow'].map(component),
  componentPath: component('ListRow'),
});
const leading = createRawSnippet(() => ({ render: () => '<i aria-hidden="true"></i>' }));

describe('ListRow frame', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  const frameless = async (props) =>
    (await harness.mount({ name: 'Ada', leading, ...props }))
      .querySelector('.fabricate-list-row')
      .classList.contains('is-frameless');

  it('writes is-frameless for frame="none" and "flush", and for no other value', async () => {
    assert.equal(await frameless({ frame: 'none' }), true);
    harness.remount();
    assert.equal(await frameless({ frame: 'flush' }), true);
    harness.remount();
    assert.equal(await frameless({}), false, 'the default');
    harness.remount();
    assert.equal(await frameless({ frame: 'box' }), false);
    harness.remount();
    assert.equal(await frameless({ frame: 'bogus' }), false, 'an unknown value');
    harness.remount();
    assert.equal(await frameless({ frame: true }), false, 'a truthy value');
  });

  it('is inert at the default density and at the card layout', async () => {
    assert.equal(await frameless({ frame: 'none', density: 'default' }), false);
    harness.remount();
    assert.equal(await frameless({ frame: 'none', layout: 'card' }), false);
  });
});
