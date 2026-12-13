/** The Checks section strip speaks each section's count with the unit it counts. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
  APP_LOCALIZER_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-checks-tabs-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...APP_LOCALIZER_RAW_MODULES,
  ],
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EditorTabs.svelte',
    'src/ui/svelte/apps/manager/checks/ChecksEditorTabs.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/ChecksEditorTabs.svelte',
});

const COUNTS = 'FABRICATE.Admin.Manager.TabCounts';
let restoreI18n;
let mountAsRoot;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  // `EditorTabs` joins a tab's name through `APP_LOCALIZER`, which the app's root mount provides.
  const { mountWithLocalizer } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
  const { localize, foundryTooltips } = await harness.loadRawModule(
    'src/ui/svelte/util/foundryBridge.js'
  );
  mountAsRoot = mountWithLocalizer(
    (props, options) => harness.mount(props, options),
    localize,
    foundryTooltips
  );
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const section = (id, labelFallback, extra = {}) => ({
  id,
  icon: 'fas fa-list',
  labelKey: `FABRICATE.Admin.Manager.Checks.Sections.${labelFallback}`,
  labelFallback,
  count: null,
  issues: 0,
  ...extra,
});

describe('ChecksEditorTabs names its section counts', () => {
  it('states the unit per section, singular at one, and keeps the dot`s name in the tab name', async () => {
    const root = await mountAsRoot({
      sections: [
        section('outcomes', 'Outcomes', { count: 3, issues: 2 }),
        section('triggers', 'Triggers', { count: 1 }),
        section('modifiers', 'Modifiers', { count: 0 }),
        section('roll', 'Roll', { count: 2 }),
      ],
      activeSection: 'outcomes',
    });
    const button = (id) => root.querySelector(`[data-checks-section-button="${id}"]`);
    const name = (id) => button(id).getAttribute('aria-label');
    const tabName = (id, ...counts) =>
      rendered(`${COUNTS}.TabNameWithCounts`, {
        label: button(id).querySelector('span').textContent,
        counts: counts.join(', '),
      });
    assert.equal(
      name('outcomes'),
      tabName(
        'outcomes',
        rendered(`${COUNTS}.OutcomesOther`, { count: 3 }),
        rendered('FABRICATE.Admin.Manager.Checks.Sections.IssueCountOther', { count: 2 })
      )
    );
    assert.equal(
      name('triggers'),
      tabName('triggers', rendered(`${COUNTS}.TriggersOne`, { count: 1 }))
    );
    assert.equal(name('modifiers'), null, 'a zero count draws nothing and names nothing');
    assert.equal(name('roll'), null, 'a section with no unit draws its numeral unnamed');
    assert.equal(root.querySelector('[data-checks-section-count="roll"]')?.textContent.trim(), '2');
  });
});
