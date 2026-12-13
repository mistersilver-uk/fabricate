/** The gathering task editor's card, mounted: the shared card on the page, with its own head. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { assertPageCard } from '../helpers/containerLevels.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const CARD = 'src/ui/svelte/apps/manager/gathering-task/GatheringTaskCard.svelte';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-card-',
  compiledModules: ['src/ui/svelte/components/InspectorCard.svelte', CARD],
  componentPath: CARD,
});

describe('GatheringTaskCard', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('draws the shared card, carrying its class and hook, headed by its title and hint', async () => {
    const props = { class: 'manager-task-stamina-card', title: 'Stamina', hint: 'Per attempt.' };
    const root = await harness.mount({ ...props, 'data-gathering-task-stamina': '' });
    const card = root.querySelector('[data-gathering-task-stamina]');
    assertPageCard(card, 'the task card');
    assert.ok(card.classList.contains('manager-task-stamina-card'), 'it keeps the caller class');
    const head = card.querySelector(':scope > .fab-card-head');
    assert.ok(Boolean(head.querySelector('h3.fab-card-title')), 'the card`s own level-3 title');
    assert.ok(Boolean(head.querySelector('.fab-card-note')), 'the hint is the card`s note');
    assert.ok(Boolean(card.querySelector(':scope > .manager-task-card-body')), 'then the body');
  });

  it('draws no hint line without a hint', async () => {
    const root = await harness.mount({ class: 'manager-task-dc-card', title: 'DC' });
    assertPageCard(root.querySelector('.manager-task-dc-card'), 'the task card');
    assert.ok(Boolean(root.querySelector(':scope .fab-card-head h3')), 'the title still heads it');
    assert.ok(!root.querySelector(':scope .fab-card-note'), 'no hint line');
  });
});
