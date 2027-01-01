/**
 * The shared player top bar on the Gathering tab shows crafting's Component Sources bar only while
 * the gathering listing names a task whose attempt consumes items, the flag the gathering view
 * sets on the actor bar; otherwise the tab draws its conditions alone.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  createMountedComponentHarness,
  SEARCHABLE_POPOVER_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-sources-bar-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/gatheringConditionIcons.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/SearchablePopover.svelte',
    'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    'src/ui/svelte/components/Avatar.svelte',
    'src/ui/svelte/components/FillBar.svelte',
    'src/ui/svelte/components/Meter.svelte',
    'src/ui/svelte/apps/crafting/ComponentSourcesBar.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/SetPicker.svelte',
    'src/ui/svelte/apps/ActorBarBackButton.svelte',
    'src/ui/svelte/apps/ActorSelectTopBar.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/ActorSelectTopBar.svelte',
  rootClass: 'fabricate-app',
});

const ACTOR = { id: 'a1', uuid: 'Actor.a1', name: 'Aria', img: null };

/** A plain store with the actor bar's read surface and the gathering flag under test. */
const storeWith = (gatheringConsumes) => ({
  selectableActors: [ACTOR],
  selectedActorId: 'a1',
  selectedActor: ACTOR,
  staminaPool: null,
  conditions: { weather: 'clear', timeOfDay: 'day' },
  conditionVisibility: { weather: true, timeOfDay: true },
  realmContext: { enabled: false, realms: [] },
  gatheringConsumes,
  loaded: true,
  selectActor: () => {},
});

const sourcesBarOf = (root) => root.querySelector(':scope [data-crafting-sources]');

describe('ActorSelectTopBar Component Sources on the Gathering tab', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('shows the bar while a task the player reads consumes items', async () => {
    const root = await harness.mount({ store: storeWith(true), activeTab: 'gathering' });
    assert.ok(sourcesBarOf(root), 'the bar shows');
  });

  it('hides it when no task does, keeping the conditions', async () => {
    const root = await harness.mount({ store: storeWith(false), activeTab: 'gathering' });
    assert.ok(sourcesBarOf(root) === null, 'no bar');
    assert.ok(root.querySelector(':scope .actor-bar-right'), 'the conditions still show');
  });

  it('reads the flag on the Gathering tab alone', async () => {
    const root = await harness.mount({ store: storeWith(true), activeTab: 'journal' });
    assert.ok(sourcesBarOf(root) === null, 'no bar on the Journal tab');
  });
});
