/** Gathering settings' system snapshot rail, mounted: each headline state, its counts, the world
 * state rows and the attention list, and the world clock and stamina pools re-read as the world
 * moves, through hooks it subscribes once and lets go on unmount. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const SNAPSHOT_PATH =
  'src/ui/svelte/apps/manager/gathering-settings/GatheringSystemSnapshot.svelte';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-snapshot-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/apps/manager/gathering-settings/gatheringSystemSnapshot.js',
    'src/ui/svelte/apps/manager/gathering-settings/gatheringSystemCounts.js',
    'src/systems/gatheringSwitchOffMarker.js',
    'src/systems/gatheringTaskModes.js',
    'src/systems/gatheringComposition.js',
    'src/systems/gatheringMatch.js',
    'src/utils/scalars.js',
    'src/ui/presenters/worldTimeLabel.js',
    'src/ui/svelte/apps/manager/environment/recordNodePool.js',
    'src/ui/svelte/apps/manager/gatheringDisplay.js',
    'src/ui/svelte/apps/manager/gatheringModeOptions.js',
    'src/gatheringImageDefaults.js',
    'src/ui/svelte/util/dropRateTier.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/FactList.svelte',
    'src/ui/svelte/components/FactRow.svelte',
    'src/ui/svelte/components/Rail.svelte',
    'src/ui/svelte/components/StatBox.svelte',
    SNAPSHOT_PATH,
  ],
  componentPath: SNAPSHOT_PATH,
});

/** The hook handlers live now, by hook name and id, as Foundry's `Hooks` keeps them. */
const hooks = new Map();
let nextHookId = 0;
/** Every subscription made, in order, so a re-subscription shows even after its clean-up. */
const subscribed = [];
const handlers = (name) => [...(hooks.get(name)?.values() ?? [])];
const fire = (name, ...args) => {
  for (const handler of handlers(name)) handler(...args);
  flushSync();
};
let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  Reflect.set(globalThis, 'Hooks', {
    on: (name, handler) => {
      subscribed.push(name);
      nextHookId += 1;
      if (!hooks.has(name)) hooks.set(name, new Map());
      hooks.get(name).set(nextHookId, handler);
      return nextHookId;
    },
    off: (name, id) => hooks.get(name)?.delete(id),
  });
});
after(() => {
  restoreI18n?.();
  Reflect.deleteProperty(globalThis, 'Hooks');
  harness.teardown();
});
afterEach(() => harness.remount());

const marker = { mode: 'routed', reason: 'otherMode' };
/** A ready d100 system: an enabled task that an active environment composes. */
function source(extra = {}) {
  return {
    validation: { issues: [] },
    resolution: { mode: 'd100', source: 'system' },
    slice: {
      tasks: [{ id: 't1' }, { id: 't2', enabled: false, modeSwitchOff: marker }],
      events: [{ id: 'e1' }, { id: 'e2' }],
      conditions: {
        weather: { values: [{ id: 'rain', label: 'Rain' }], current: 'rain' },
        timeOfDay: { values: [{ id: 'dusk', label: 'Dusk' }], current: 'dusk' },
      },
      rules: { eventVisibility: 'dangerLevelOnly' },
    },
    environments: [{ id: 'a', enabled: true }],
    environmentTaskCounts: { a: { availableTaskCount: 1 } },
    realms: { enabled: false, parties: [] },
    readClock: () => ({ day: 40, hour: 19, minute: 40 }),
    readStaminaPools: () => [],
    rules: {},
    ...extra,
  };
}

const NS = 'FABRICATE.Admin.Manager.GatheringSnapshot';
const copy = (leaf, data = null) => rendered(`${NS}.${leaf}`, data ?? undefined);
const clock = (time) => rendered('FABRICATE.App.Journal.Time.ClockHeader', { day: 41, time });
const textOf = (target, selector) => target.querySelector(selector)?.textContent ?? '';
const headline = (target) => target.querySelector('[data-gathering-snapshot-headline]');
/** Asserts the headline's tone and that it draws each piece of copy. */
function assertHeadline(target, tone, ...pieces) {
  assert.equal(headline(target).dataset.gatheringSnapshotHeadline, tone);
  for (const piece of pieces) assert.ok(headline(target).textContent.includes(piece), piece);
}

describe('GatheringSystemSnapshot', () => {
  it('reads Ready to run, with the counts, the world state and the attention rows', async () => {
    const target = await harness.mount({ source: source() });
    assertHeadline(target, 'success', copy('Ready'), copy('ReadyText'));
    const count = (id) => textOf(target, `[data-gathering-snapshot-count="${id}"]`);
    assert.ok(
      count('environments').includes('1') && count('environments').includes(copy('Environments'))
    );
    assert.ok(count('tasks').includes('1') && count('tasks').includes(copy('Tasks')));
    assert.ok(count('events').includes('2') && count('events').includes(copy('Events')));
    const fact = (id) => textOf(target, `[data-gathering-snapshot-fact="${id}"]`);
    const row = (id) => target.querySelector(`[data-gathering-snapshot-fact="${id}"]`);
    assert.equal(textOf(row('weather'), '.fact-row-label'), copy('Weather'));
    assert.equal(textOf(row('weather'), '.fact-row-value'), 'Rain');
    assert.ok(row('weather').matches('[data-fact-row]'), 'each fact is a fact row');
    assert.ok(row('weather').parentElement.matches('[data-gathering-snapshot-world]'));
    assert.ok(fact('timeOfDay').includes(copy('TimeOfDay')) && fact('timeOfDay').includes('Dusk'));
    assert.ok(fact('worldTime').includes(clock('19:40')));
    assert.ok(!target.querySelector('[data-gathering-snapshot-fact="partyRealm"]'), 'travel off');
    const list = target.querySelector('[data-gathering-snapshot-attention]');
    assert.equal(list.dataset.calloutTone, 'neutral');
    assert.ok(!list.querySelector(':scope > i'), 'the items carry the only glyphs');
    const rows = [...list.querySelectorAll('[role="listitem"]')];
    assert.ok(rows[0].querySelector('i').classList.contains('fa-circle-minus'), 'off is a minus');
    assert.deepEqual(
      rows.map((row) => row.textContent.trim()),
      [
        copy('StaminaOff'),
        copy('NodesOff'),
        copy('VisibilityDanger'),
        copy('SwitchedOffOne', { count: 1 }),
      ]
    );
  });

  it('reads Needs attention, naming the cause, when every environment is off', async () => {
    const environments = [{ id: 'a', enabled: false }];
    const target = await harness.mount({ source: source({ environments }) });
    assertHeadline(target, 'warning', copy('NeedsAttention'), copy('NoEnvironmentOn'));
  });

  it('reads Blocked with the critical count, ahead of a warning', async () => {
    const issues = [
      { kind: 'system', entityKind: 'gatheringCheck', severity: 'critical' },
      { kind: 'environment', severity: 'warning' },
    ];
    const target = await harness.mount({ source: source({ validation: { issues } }) });
    assertHeadline(target, 'danger', copy('Blocked'), copy('BlockedOne', { count: 1 }));
  });

  it('follows the open settings tab: its copy points below on Readiness, and Show findings asks for them', async () => {
    const issues = [{ kind: 'system', entityKind: 'gatheringCheck', severity: 'critical' }];
    let shown = 0;
    const settings = {
      tab: 'economy',
      showFindings: () => {
        shown += 1;
      },
    };
    const target = await harness.mount({ source: source({ validation: { issues }, settings }) });
    assertHeadline(target, 'danger', copy('Blocked'), copy('BlockedOne', { count: 1 }));
    target.querySelector('[data-gathering-snapshot-show-findings]').click();
    assert.equal(shown, 1);
    await harness.setProps({
      source: source({ validation: { issues }, settings: { ...settings, tab: 'readiness' } }),
    });
    assertHeadline(target, 'danger', copy('Blocked'), copy('BlockedBelowOne', { count: 1 }));
  });

  it('names the pending upgrade, with no mode, in a world not yet upgraded', async () => {
    const resolution = { mode: null, source: 'none' };
    const target = await harness.mount({ source: source({ resolution }) });
    assertHeadline(target, 'warning', copy('NotUpgradedTitle'), copy('NotUpgraded'));
    assert.ok(textOf(target, '[data-gathering-snapshot-count="mode"]').includes('—'));
  });

  it('shows the party realm with travel on, and reads the clock again as world time moves', async () => {
    let hour = 19;
    const realms = {
      enabled: true,
      parties: [{ currentRealmEvidence: { realms: [{ id: 'r', name: 'Stonecrown Range' }] } }],
    };
    const readClock = () => ({ day: 40, hour, minute: 0 });
    const target = await harness.mount({ source: source({ realms, readClock }) });
    const fact = (id) => textOf(target, `[data-gathering-snapshot-fact="${id}"]`);
    assert.ok(fact('partyRealm').includes(copy('PartyRealm')));
    assert.ok(fact('partyRealm').includes('Stonecrown Range'));
    assert.ok(fact('worldTime').includes(clock('19:00')));
    hour = 21;
    fire('updateWorldTime');
    assert.ok(fact('worldTime').includes(clock('21:00')));
  });

  it('re-reads the stamina pools when a pool is written, and on no other actor change', async () => {
    let pools = [{ max: 5 }];
    const economy = { stamina: { enabled: true } };
    const live = source({ readStaminaPools: () => pools });
    const target = await harness.mount({ source: { ...live, slice: { ...live.slice, economy } } });
    const stamina = () =>
      textOf(target, '[data-gathering-snapshot-attention] [role="listitem"]').trim();
    assert.equal(stamina(), copy('StaminaOne', { count: 1 }));
    pools = [{ max: 5 }, { max: 3 }];
    fire('updateActor', {}, { system: { hp: 3 } });
    assert.equal(stamina(), copy('StaminaOne', { count: 1 }), 'an HP tick reads nothing');
    fire('updateActor', {}, { flags: { fabricate: { gatheringState: { stamina: { s: {} } } } } });
    assert.equal(stamina(), copy('StaminaOther', { count: 2 }), 'a pool write re-reads');
    pools = [];
    fire('deleteActor', {});
    assert.equal(stamina(), copy('StaminaOther', { count: 0 }), 'a deleted actor re-reads');
  });

  it('subscribes once, keeps one handler as its source changes, and lets go on unmount', async () => {
    const watched = ['updateWorldTime', 'updateActor', 'createActor', 'deleteActor'];
    const counts = () => watched.map((name) => handlers(name).length);
    assert.deepEqual(counts(), [0, 0, 0, 0], 'nothing is subscribed before mount');
    let reads = 0;
    const readClock = () => {
      reads += 1;
      return { day: 40, hour: 19, minute: 0 };
    };
    subscribed.length = 0;
    await harness.mount({ source: source({ readClock }) });
    assert.deepEqual(counts(), [1, 1, 1, 1], 'one handler on each hook');
    await harness.setProps({ source: source({ readClock }) });
    await harness.setProps({ source: source({ readClock, validation: { issues: [] } }) });
    assert.deepEqual(counts(), [1, 1, 1, 1], 'a new source never adds a handler');
    const byName = (a, b) => a.localeCompare(b);
    assert.deepEqual(
      subscribed.sort(byName),
      [...watched].sort(byName),
      'and never subscribes again'
    );
    const before = reads;
    fire('updateWorldTime');
    assert.equal(reads, before + 1, 'one world-time tick reads the clock once');
    harness.remount();
    assert.deepEqual(counts(), [0, 0, 0, 0], 'every handler is gone after unmount');
  });
});
