/** A hint-only Select (the Check tier's) draws its trigger where a bare one does (issue 3087 U-L3). */

import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { renderWithCascade } from '../helpers/layout-harness.js';
import {
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const OPTIONS = [{ value: 'a', label: 'Alpha' }];

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-select-hint-',
  rawModules: SEARCHABLE_POPOVER_RAW_MODULES,
  compiledModules: [
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/Select.svelte',
  ],
  componentPath: 'src/ui/svelte/components/Select.svelte',
});

describe('3087 Select hint without a label', () => {
  before(harness.setup);
  after(harness.teardown);

  it('keeps the trigger at the same offset as a bare Select, and names it', async () => {
    const bare = (await harness.mount({ options: OPTIONS, value: 'a', ariaLabel: 'Tier' }))
      .innerHTML;
    const hinted = (
      await harness.mount({ options: OPTIONS, value: 'a', ariaLabel: 'Tier', hint: 'A hint' })
    ).innerHTML;
    const view = await renderWithCascade(
      `<div class="fabricate fabricate-manager" style="width:300px">
        <div id="bare">${bare}</div><div id="hinted">${hinted}</div></div>`,
      [readStylesheet()]
    );
    try {
      const top = async (host) => {
        const root = (await view.measure(`#${host}`)).box;
        const trigger = (await view.measure(`#${host} .fabricate-select-trigger`)).box;
        return { offset: trigger.top - root.top, height: trigger.height };
      };
      const measured = { bare: await top('bare'), hinted: await top('hinted') };
      assert.deepEqual(measured.hinted, measured.bare, JSON.stringify(measured));
      assert.equal(
        hinted.includes('fabricate-select-note'),
        true,
        'the hint is still drawn after the trigger'
      );
    } finally {
      await view.close();
    }
  });
});
