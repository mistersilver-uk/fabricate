/** Each Core Downtime preview frame asserts its own tab, panel, rail child and accessible name. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import { getCaseById } from '../scripts/lib/viewLabCases.js';
import {
  CORE_DOWNTIME_PREVIEW_TAB_IDS,
  downtimePreviewDefinition,
} from '../src/ui/svelte/apps/manager/downtime/worldDowntimePreviewProvider.js';

const lang = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));
const tabs = lang.FABRICATE.Admin.Manager.World.Downtime.Tabs;

for (const id of CORE_DOWNTIME_PREVIEW_TAB_IDS) {
  test(`the ${id} frame targets its own tab, panel, rail child and accessible name`, () => {
    const viewCase = getCaseById(`manager-world-downtime-${id}`);
    assert.ok(Boolean(viewCase), `${id} has a frame`);

    const tab = `[data-downtime-tab="${id}"]`;
    const tabSteps = viewCase.steps.filter((step) =>
      step.selector.startsWith('[data-downtime-tab=')
    );
    assert.deepEqual(
      tabSteps.map((step) => step.selector),
      [tab],
      'the frame selects its own tab, and no other'
    );
    assert.equal(viewCase.expectSelector, `[data-downtime-panel="${id}"]`);

    const attribute = (selector, name) =>
      viewCase.expectAttributes.find((entry) => entry.selector === selector && entry.name === name)
        ?.value;
    assert.equal(attribute(tab, 'aria-selected'), 'true');
    assert.equal(attribute(`[data-world-downtime-item="${id}"]`, 'aria-current'), 'true');
    assert.equal(attribute(tab, 'aria-describedby'), `world-downtime-tooltip-${id}`);

    const copy = tabs[downtimePreviewDefinition(id).key];
    assert.equal(
      attribute(tab, 'aria-label'),
      copy.AccessibleName.replace('{label}', copy.Label),
      'the accessible name is the shipped one with its label filled in'
    );
  });
}
