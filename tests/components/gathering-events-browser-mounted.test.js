/** The gathering events browser's row controls, mounted. */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, unmount } from 'svelte';

import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/GatheringEventsBrowserView.svelte';

const EVENTS = Object.freeze([
  { id: 'ev-selected', name: 'Rockfall', enabled: true },
  { id: 'ev-off', name: 'Thorn Snare', enabled: false },
  { id: 'ev-on', name: 'Clear Skies', enabled: true },
]);

const EVENT_COPY = 'FABRICATE.Admin.Manager.Environment.Events.';
const eventCopy = (key, name) => rendered(`${EVENT_COPY}${key}`, { name });

let View;
let restoreI18n;
let mounted;
let target;

function mountView(props = {}) {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, {
    target,
    props: {
      events: EVENTS,
      selectedEventId: 'ev-selected',
      selectedSystemId: 'alchemy',
      ...props,
    },
  });
  flushSync();
  return target;
}

const toggleOf = (id) =>
  target.querySelector(`[data-gathering-event-id="${id}"] .manager-status-cell button`);

describe('the gathering events browser row toggle', () => {
  before(async () => {
    View = await managerComponent(VIEW);
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await new Promise((settled) => setImmediate(settled));
  });

  after(() => {
    restoreI18n?.();
    return disposeManagerSuite();
  });

  it('flips the row’s own event in both directions, never the selected one', () => {
    const toggled = [];
    mountView({
      onToggleEventEnabled: (...args) => {
        toggled.push(args);
      },
    });

    toggleOf('ev-off').click();
    toggleOf('ev-on').click();

    assert.deepEqual(toggled, [
      ['alchemy', 'ev-off', true],
      ['alchemy', 'ev-on', false],
    ]);
  });

  it('names each toggle for its own event', () => {
    mountView();
    assert.equal(
      toggleOf('ev-off').getAttribute('aria-label'),
      eventCopy('ToggleNamed', EVENTS[1].name)
    );
  });

  it('names a row’s controls literally for an event whose name carries $ patterns', () => {
    const name = "Pit $& $` $' end";
    mountView({ events: [{ id: 'ev-dollar', name, enabled: true }] });
    const labels = [
      ...target.querySelectorAll(':scope [data-gathering-event-id="ev-dollar"] [aria-label]'),
    ].map((control) => control.getAttribute('aria-label'));
    for (const expected of [
      eventCopy('ToggleNamed', name),
      eventCopy('EditNamed', name),
      eventCopy('ActionsFor', name),
    ]) {
      assert.ok(labels.includes(expected), `${expected} among ${JSON.stringify(labels)}`);
    }
  });

  it('counts the shown events of the total, and offers Clear filters only while a filter is active', async () => {
    const count = (shown) =>
      rendered('FABRICATE.Admin.Manager.SearchCount', { shown, total: EVENTS.length });
    const chipText = () =>
      target.querySelector(':scope .fabricate-filter-bar .manager-chip').textContent.trim();
    mountView();
    assert.equal(chipText(), count(EVENTS.length));
    assert.ok(
      !target.querySelector('[data-clear-filters="gathering-events"]'),
      'no filter, no clear'
    );

    const search = target.querySelector('input[type="search"]');
    search.value = EVENTS[0].name;
    search.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(chipText(), count(1));
    const clear = target.querySelector('[data-clear-filters="gathering-events"]');
    assert.equal(clear.textContent.trim(), rendered('FABRICATE.Admin.Manager.ClearFilters'));

    clear.click();
    flushSync();
    assert.equal(chipText(), count(EVENTS.length));
    assert.ok(!target.querySelector('[data-clear-filters="gathering-events"]'), 'cleared');
  });
});
