/**
 * `EditorValidationSurface`'s route hook, the `viewDataAttr` attribute a Fabricate site reads the
 * row's route off its View button by, followed through updates: no button without a target or an
 * address, the hook written when a target arrives, rewritten when it changes, and removed when the
 * row keeps only an address.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, it } from 'node:test';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-validation-route-hook-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES],
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/EditorValidationSurface.svelte',
  ],
  componentPath: 'src/ui/svelte/components/EditorValidationSurface.svelte',
});

before(() => harness.setup());
after(() => harness.teardown());

const HOOK = 'data-acme-route';
const groupsOf = (row) => [
  {
    id: 'checks',
    icon: '',
    label: 'Checks',
    rows: [{ id: 'a', status: 'warn', title: 'A', ...row }],
  },
];

it('writes, rewrites and removes the route hook as the row’s target comes, changes and goes', async () => {
  const target = await harness.mount({ viewDataAttr: HOOK, groups: groupsOf({}) });
  const view = () => target.querySelector('.manager-recipe-val-view');
  assert.ok(view() === null, 'no View button without a target or an address');
  await harness.setProps({ groups: groupsOf({ target: 'inputs' }) });
  assert.equal(view()?.getAttribute(HOOK), 'inputs', 'the button arrives carrying its route');
  await harness.setProps({ groups: groupsOf({ target: 'outputs' }) });
  assert.equal(view().getAttribute(HOOK), 'outputs', 'the hook follows the new route');
  await harness.setProps({ groups: groupsOf({ address: 'field-name' }) });
  assert.ok(view() !== null, 'an address alone still draws the button');
  assert.equal(view().hasAttribute(HOOK), false, 'and the route hook is removed');
  harness.remount();
});
