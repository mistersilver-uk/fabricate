/**
 * The published `SortableList` on Fabricate's real Svelte runtime, through a fresh seam registered
 * with the adapter's own table: its label and detail line, its reorder by the grip's keys, the
 * rocker and a row drop, its remove and disclosure callbacks, its controlled `expandedId`, the
 * caller's copy, and its `body` item slot, one host per item while a body is drawn, kept across
 * collapse, reopen and reorder and released with its item or once no body is drawn. `LinkField` is
 * `published-link-field-mounted.test.js`'s. Copy is asserted from the test's own input: a
 * published mount has no localizer.
 * Limit: happy-dom lays out nothing, so geometry is the rendered suites'.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const REFUSAL = 'Fabricate | published components: ';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-sortable-list-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let targets;
let stopRecording;

const ui = () =>
  shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(() => {
  stopRecording();
  return harness.teardown();
});

beforeEach(() => {
  reports = [];
  escaped = [];
  targets = [];
});

afterEach(() => {
  for (const shell of targets) shell.remove();
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
  assert.deepEqual(reports, [], 'no callback or render fault was reported');
});

const STAGES = Object.freeze([
  { id: 'prep', label: 'Prepare', detail: '2 hours' },
  { id: 'cast', label: 'Cast' },
  { id: 'cure', label: 'Cure', detail: '1 day' },
]);

function mountList(props = {}, seam = ui()) {
  const calls = { reorder: recorder(), remove: recorder(), toggle: recorder() };
  const target = fabricateTarget(targets);
  const given = {
    items: STAGES,
    ariaLabel: 'Stages',
    onReorder: calls.reorder.record,
    onRemove: calls.remove.record,
    onToggle: calls.toggle.record,
    ...props,
  };
  const handle = seam.mount('SortableList', { target, props: given });
  const rows = () => [...target.querySelectorAll('.fabricate-sortable-list-row')];
  return { target, handle, given, calls, rows };
}

/** A keydown of `key` on `element`, bubbling and cancelable as the browser dispatches it. */
function press(element, key) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event;
}

const bodyOf = (row) => row.querySelector(':scope > .fabricate-sortable-list-body');

describe('the published SortableList', () => {
  it('draws each item’s label and detail, names the list, and drops any other item member', async () => {
    const items = [{ id: 'prep', label: 'Prepare', detail: '2 hours', rowClass: 'x' }];
    const { target, rows, given } = mountList({ items });
    await settle();
    assert.equal(target.querySelector('ul').getAttribute('aria-label'), given.ariaLabel);
    const [row] = rows();
    assert.equal(row.querySelector('.fabricate-sortable-list-label').textContent, items[0].label);
    assert.equal(row.querySelector('.fabricate-sortable-list-detail').textContent, items[0].detail);
    assert.ok(!row.classList.contains('x'), 'no stray member reaches the row');
    assert.equal(items[0].rowClass, 'x', 'the caller’s item is untouched');
  });

  it('calls onReorder with the two indices on a grip’s ArrowDown, and names the grip by the label', async () => {
    const { calls, rows } = mountList();
    await settle();
    const grip = rows()[0].querySelector('[data-sortable-grip]');
    assert.ok(grip.getAttribute('aria-label').includes(STAGES[0].label), 'the grip names its row');
    assert.equal(press(grip, 'ArrowDown').defaultPrevented, true);
    assert.deepEqual(calls.reorder.calls, [[0, 1]]);
    press(rows()[0].querySelector('[data-sortable-grip]'), 'ArrowUp');
    assert.deepEqual(calls.reorder.calls, [[0, 1]], 'the first row moves no higher');
  });

  it('names the grip and delete by the caller’s templates and speaks its own move sentence', async () => {
    const copy = {
      gripLabel: 'Drag {name}',
      removeLabel: 'Drop {name}',
      announcementTemplate: '{name} is now {position} of {total}',
    };
    const { handle, given, rows, target } = mountList({ removable: true, ...copy });
    await settle();
    const [first] = rows();
    const { label } = STAGES[0];
    const fill = (template, data) =>
      Object.entries(data).reduce(
        (text, [slot, value]) => text.replace(`{${slot}}`, value),
        template
      );
    assert.equal(
      first.querySelector('[data-sortable-grip]').getAttribute('aria-label'),
      fill(copy.gripLabel, { name: label })
    );
    assert.equal(
      first.querySelector('[data-sortable-remove]').getAttribute('aria-label'),
      fill(copy.removeLabel, { name: label })
    );
    press(first.querySelector('[data-sortable-grip]'), 'ArrowDown');
    handle.update({ ...given, items: [STAGES[1], STAGES[0], STAGES[2]] });
    await settle();
    const status = target.querySelector('[data-sortable-list-status]');
    const sentence = { name: label, position: 2, total: STAGES.length };
    assert.equal(status.textContent, fill(copy.announcementTemplate, sentence));
  });

  it('calls onReorder from the rocker’s chevrons and from a row drop armed on a grip', async () => {
    const { calls, rows } = mountList();
    await settle();
    rows()[1].querySelector('[data-sortable-move="down"]').click();
    rows()[1].querySelector('[data-sortable-move="up"]').click();
    assert.deepEqual(calls.reorder.calls, [
      [1, 2],
      [1, 0],
    ]);
    const grip = rows()[0].querySelector('[data-sortable-grip]');
    grip.dispatchEvent(new Event('dragstart', { bubbles: true }));
    const dropped = new Event('drop', { bubbles: true, cancelable: true });
    rows()[2].dispatchEvent(dropped);
    assert.deepEqual(calls.reorder.calls.at(-1), [0, 2]);
    assert.equal(dropped.defaultPrevented, true);
    rows()[2].dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    assert.equal(calls.reorder.calls.length, 3, 'a drop with no armed grip moves nothing');
  });

  it('calls onRemove with the item on its delete', async () => {
    const { calls, rows } = mountList({ removable: true });
    await settle();
    rows()[1].querySelector('[data-sortable-remove]').click();
    assert.deepEqual(calls.remove.calls, [[{ id: 'cast', label: 'Cast' }]]);
  });

  it('refuses removable with no onRemove, a repeated id and a withheld key', () => {
    for (const [props, tail] of [
      [
        { removable: true, onRemove: undefined },
        'SortableList requires a non-empty "onRemove" when "removable" is truthy',
      ],
      [{ items: [STAGES[0], STAGES[0]] }, '"items[1].id" repeats "prep"'],
      [{ itemLabel: 'x' }, '"itemLabel" is not a data attribute'],
    ]) {
      const target = fabricateTarget(targets);
      const given = { items: STAGES, ...props };
      assert.throws(() => ui().mount('SortableList', { target, props: given }), {
        name: 'TypeError',
        message: REFUSAL + tail,
      });
      assert.equal(target.childNodes.length, 0, 'nothing is rendered');
    }
  });

  it('is refused in a companion’s shell with no Fabricate window ancestor', () => {
    const target = companionTarget(targets);
    assert.throws(() => ui().mount('SortableList', { target, props: { items: STAGES } }), {
      name: 'TypeError',
      message: `${REFUSAL}SortableList needs a Fabricate window ancestor`,
    });
  });

  it('calls onToggle with the opened id, then with the empty id on a second press', async () => {
    const { calls, rows, handle } = mountList({ expandable: true, body: true });
    await settle();
    const disclosure = () => rows()[1].querySelector('[data-sortable-disclosure]');
    disclosure().click();
    await settle();
    assert.deepEqual(calls.toggle.calls, [['cast']]);
    assert.equal(handle.value('expandedId'), undefined, 'expandedId is data, not a value key');
    assert.ok(!bodyOf(rows()[1]).hidden, 'the opened row’s body shows');
    disclosure().click();
    await settle();
    assert.deepEqual(calls.toggle.calls, [['cast'], ['']]);
    assert.ok(bodyOf(rows()[1]).hidden, 'the closed body stays, hidden');
  });

  it('opens the row an update passes as expandedId, and keeps open only what each update passes', async () => {
    const { rows, handle, given } = mountList({ expandable: true, body: true });
    await settle();
    rows()[1].querySelector('[data-sortable-disclosure]').click();
    await settle();
    handle.update({ ...given, expandable: true, body: true, expandedId: 'cast' });
    await settle();
    assert.ok(!bodyOf(rows()[1]).hidden, 'the id passed back keeps its row open');
    handle.update({ ...given, expandable: true, body: true, expandedId: 'cure' });
    await settle();
    assert.ok(bodyOf(rows()[1]).hidden && !bodyOf(rows()[2]).hidden, 'the passed id opens');
    handle.update({ ...given, expandable: true, body: true });
    await settle();
    assert.ok(
      rows().every((row) => bodyOf(row).hidden),
      'an update that leaves expandedId out closes every row'
    );
  });
});

describe('the published SortableList body item slot', () => {
  it('reports the itemSlot kind and answers null for an unknown id or an unrequested slot', async () => {
    assert.deepEqual(ui().describe('SortableList').props.body, {
      kind: 'itemSlot',
      required: false,
    });
    const { handle } = mountList({ expandable: true, body: true });
    await settle();
    assert.ok(!handle.slot('body', 'nope'), 'an unknown id');
    assert.ok(!handle.slot('body'), 'no id');
    const bare = mountList({ expandable: true });
    assert.ok(!bare.handle.slot('body', 'prep'), 'a body never requested');
    const flat = mountList({ body: true });
    assert.ok(
      !flat.handle.slot('body', 'prep'),
      'a body no row draws, neither expandable nor open'
    );
  });

  it('releases every host once no body is drawn, and draws fresh ones when it is again', async () => {
    const { handle, given, rows } = mountList({ expandable: true, body: true });
    await settle();
    const first = handle.slot('body', 'prep');
    handle.update({ ...given, expandable: true, body: false });
    await settle();
    assert.ok(!handle.slot('body', 'prep') && !first.isConnected, 'released and detached');
    assert.ok(!bodyOf(rows()[0]), 'no body is drawn');
    handle.update({ ...given, expandable: true, body: true });
    await settle();
    const fresh = handle.slot('body', 'prep');
    assert.ok(fresh && fresh !== first, 'a fresh host, never the released one');
    assert.ok(bodyOf(rows()[0]).contains(fresh));
  });

  it('gives an id that leaves and returns a fresh host, never answering the released one', async () => {
    const { handle, given } = mountList({ alwaysOpen: true, body: true });
    await settle();
    const first = handle.slot('body', 'cast');
    handle.update({ ...given, alwaysOpen: true, body: true, items: [STAGES[0], STAGES[2]] });
    await settle();
    assert.equal(handle.slot('body', 'cast'), null);
    handle.update({ ...given, alwaysOpen: true, body: true });
    await settle();
    const returned = handle.slot('body', 'cast');
    assert.ok(returned && returned !== first && !first.isConnected);
  });

  it('ends a mount nested in a host when the list is destroyed', async () => {
    const seam = ui();
    const { handle } = mountList({ alwaysOpen: true, body: true }, seam);
    await settle();
    const host = handle.slot('body', 'prep');
    const nestedTarget = document.createElement('div');
    host.append(nestedTarget);
    const nested = seam.mount('Kicker', { target: nestedTarget, props: { children: 'Prep' } });
    await settle();
    handle.destroy();
    await settle();
    assert.equal(nested.update({ children: 'Again' }), false, 'the nested mount ended');
    assert.ok(!host.isConnected, 'the host is detached');
    assert.equal(handle.slot('body', 'prep'), null);
  });

  it('hosts one element per item in its row’s body, collapsed or open', async () => {
    const { handle, rows } = mountList({ expandable: true, body: true });
    await settle();
    for (const [index, { id }] of STAGES.entries()) {
      const host = handle.slot('body', id);
      assert.ok(Boolean(host), `${id} has a host`);
      assert.equal(host.style.display, 'contents');
      assert.ok(bodyOf(rows()[index]).contains(host), `${id}’s host is in its own row`);
    }
  });

  it('keeps each id’s element and its content across collapse, reopen and reorder', async () => {
    const { handle, given, rows } = mountList({ expandable: true, body: true });
    await settle();
    const host = handle.slot('body', 'cast');
    const field = document.createElement('input');
    field.value = 'uncommitted';
    host.append(field);
    const disclosure = () => rows()[1].querySelector('[data-sortable-disclosure]');
    disclosure().click();
    await settle();
    disclosure().click();
    await settle();
    disclosure().click();
    await settle();
    assert.ok(handle.slot('body', 'cast') === host, 'the same host after collapse and reopen');
    handle.update({
      ...given,
      expandable: true,
      body: true,
      items: [STAGES[1], STAGES[0], STAGES[2]],
    });
    await settle();
    assert.ok(handle.slot('body', 'cast') === host, 'the same host after a reorder');
    assert.ok(bodyOf(rows()[0]).contains(host), 'drawn in the moved row');
    assert.equal(host.querySelector('input').value, 'uncommitted', 'its content survives');
  });

  it('releases a removed item’s element and ends a mount inside it', async () => {
    const seam = ui();
    const { handle, given } = mountList({ alwaysOpen: true, body: true }, seam);
    await settle();
    const host = handle.slot('body', 'cure');
    const nestedTarget = document.createElement('div');
    host.append(nestedTarget);
    const nested = seam.mount('Kicker', { target: nestedTarget, props: { children: 'Cure' } });
    await settle();
    assert.equal(
      handle.update({ ...given, alwaysOpen: true, body: true, items: STAGES.slice(0, 2) }),
      true
    );
    await settle();
    assert.ok(!handle.slot('body', 'cure'), 'the released id answers null');
    assert.ok(!host.isConnected, 'the released host is detached');
    assert.equal(nested.update({ children: 'Again' }), false, 'the nested mount ended');
    assert.ok(Boolean(handle.slot('body', 'prep')), 'a kept item keeps its host');
  });
});
