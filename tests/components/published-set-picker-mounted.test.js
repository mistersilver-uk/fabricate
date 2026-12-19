/**
 * The published `SetPicker` on Fabricate's real Svelte runtime, through a fresh seam registered
 * with the adapter's own table, with no localizer: the panel its dashed Add opens and the query
 * field it holds, the names its group, panel, rows, field and buttons take, its one-argument
 * `onChange` from Apply, from a choice and from a token's remove, its copy keys drawn in place of
 * its English, the option members the seam drops, the private props a mount refuses and the
 * Fabricate window root it requires. Asserted by hook and prop, never by English the picker
 * supplies.
 * Limit: happy-dom lays out nothing, so the picker's look is the View Lab's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync } from 'svelte';

import { englishOf } from '../helpers/manager/managerLocalization.js';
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
  tmpPrefix: 'fabricate-published-set-picker-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let targets;
let handles;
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
  handles = [];
});

afterEach(() => {
  for (const handle of handles) handle.destroy();
  for (const shell of targets) shell.remove();
  assert.ok(!document.querySelector('[role="listbox"]'), 'no list outlives its mount');
  assert.deepEqual(reports, [], 'the seam reported nothing');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

const REALMS = Object.freeze(
  ['Ashfall', 'Brinemoor', 'Cinderreach', 'Duskwold', 'Emberlee'].map((label) => ({
    id: label.toLowerCase(),
    label,
    meta: `${label} realm`,
  }))
);
const COPY = Object.freeze({
  label: 'Realms',
  searchLabel: 'Find a realm',
  emptyLabel: 'No realm matches',
  addLabel: 'Add realm',
  moreTemplate: '{count} further realms',
});

/** A picker mounted with `props` over five realms, its `onChange` recorded. */
function mountPicker(props = {}, target = fabricateTarget(targets)) {
  const change = recorder();
  const all = { options: REALMS, value: [], ...COPY, onChange: change.record, ...props };
  const handle = ui().mount('SetPicker', { target, props: all });
  handles.push(handle);
  flushSync();
  return { target, handle, props: all, calls: change.calls };
}

const panel = () => document.querySelector('.fabricate-set-picker-popover');
const options = () => [...document.querySelectorAll('[role="option"]')];
const addIn = (target) => target.querySelector(':scope .fabricate-picker > button');

async function open(target) {
  addIn(target).click();
  flushSync();
  await settle();
  return panel();
}

describe('the published SetPicker opens its list', () => {
  it('opens the panel from the dashed Add, with its query field and every option', async () => {
    const { target } = mountPicker();
    assert.equal(addIn(target).textContent.trim(), COPY.addLabel);
    const opened = await open(target);
    assert.ok(opened, 'the panel is drawn');
    assert.ok(opened.querySelector('input'), 'the query field is drawn');
    assert.equal(options().length, REALMS.length);
  });
});

describe('the published SetPicker names', () => {
  it('names the token group and the panel by label, the field by searchLabel, each row by its option', async () => {
    const { target } = mountPicker({ value: ['ashfall'] });
    const group = target.querySelector('.fabricate-set-picker-tokens');
    const labelledBy = target.ownerDocument.querySelector(
      `[id="${group.getAttribute('aria-labelledby')}"]`
    );
    assert.equal(labelledBy?.textContent.trim(), COPY.label);
    const opened = await open(target);
    assert.equal(opened.getAttribute('aria-label'), COPY.label);
    assert.equal(opened.querySelector('input').getAttribute('aria-label'), COPY.searchLabel);
    assert.deepEqual(
      options().map((row) => row.textContent.replaceAll(/\s+/g, ' ').trim()),
      REALMS.map(({ label, meta }) => `${label} ${meta}`)
    );
  });

  it('names the group and the panel by ariaLabel where no label is passed', async () => {
    const { target } = mountPicker({ label: '', ariaLabel: 'Offered realms', value: ['ashfall'] });
    const group = target.querySelector('.fabricate-set-picker-tokens');
    assert.equal(group.getAttribute('aria-label'), 'Offered realms');
    const opened = await open(target);
    assert.equal(opened.getAttribute('aria-label'), 'Offered realms');
  });

  it('names each removable token’s remove control by removeTemplate over its label', () => {
    const { target } = mountPicker({
      value: ['ashfall', 'duskwold'],
      removableTokens: true,
      removeTemplate: 'Drop {name} from the realms',
    });
    assert.deepEqual(
      [...target.querySelectorAll(':scope [data-chip-remove]')].map((cross) =>
        cross.getAttribute('aria-label')
      ),
      ['Drop Ashfall from the realms', 'Drop Duskwold from the realms']
    );
  });

  it('names a remove control by Fabricate’s own words, holding the token’s label, without removeTemplate', () => {
    const { target } = mountPicker({ value: ['ashfall'], removableTokens: true });
    assert.equal(
      target.querySelector(':scope [data-chip-remove]').getAttribute('aria-label'),
      englishOf('FABRICATE.Common.SetPicker.Remove', { name: 'Ashfall' })
    );
  });

  it('draws and names the further count by moreTemplate', () => {
    const { target } = mountPicker({ value: REALMS.map(({ id }) => id), maxTokens: 2 });
    const more = target.querySelector('[data-set-picker-more]');
    assert.equal(more.textContent.trim(), '3 further realms');
    assert.equal(more.getAttribute('aria-label'), null, 'its words name it');
  });
});

describe('the published SetPicker callbacks', () => {
  it('hands onChange one argument, the whole next membership, on Apply', async () => {
    const { target, calls } = mountPicker({ value: ['ashfall'] });
    await open(target);
    options()[1].click();
    await settle();
    assert.deepEqual(calls, [], 'a staged choice writes nothing before Apply');
    document.querySelector('[data-set-picker-apply]').click();
    await settle();
    assert.deepEqual(calls, [[['ashfall', 'brinemoor']]]);
  });

  it('hands onChange the next membership on each choice in the choose form', async () => {
    const { target, calls } = mountPicker({ commit: 'choose', value: [] });
    await open(target);
    options()[2].click();
    await settle();
    assert.deepEqual(calls, [[['cinderreach']]]);
  });

  it('hands onChange the smaller membership from a removable token’s cross', async () => {
    const { target, calls } = mountPicker({
      value: ['ashfall', 'duskwold'],
      removableTokens: true,
    });
    target.querySelector(':scope [data-set-picker-token="ashfall"] [data-chip-remove]').click();
    await settle();
    assert.deepEqual(calls, [[['duskwold']]]);
  });

  it('draws the membership the companion passes back, not its own guess', async () => {
    const { target, handle, props } = mountPicker({ value: ['ashfall'] });
    const tokens = () =>
      [...target.querySelectorAll('[data-set-picker-token]')].map((token) =>
        token.getAttribute('data-set-picker-token')
      );
    assert.deepEqual(tokens(), ['ashfall']);
    handle.update({ ...props, value: ['emberlee'] });
    await settle();
    assert.deepEqual(tokens(), ['emberlee']);
  });
});

describe('the published SetPicker copy and members', () => {
  it('draws emptyLabel in a panel with no candidate', async () => {
    const { target } = mountPicker({ options: [] });
    const opened = await open(target);
    assert.ok(opened.textContent.includes(COPY.emptyLabel));
  });

  it('drops an option’s private members, so a data member draws nothing', async () => {
    const offered = [{ ...REALMS[0], data: { 'data-realm': 'x' }, disabled: true }];
    const { target } = mountPicker({ options: offered });
    await open(target);
    const [row] = options();
    assert.equal(row.getAttribute('data-realm'), null);
    assert.notEqual(row.getAttribute('aria-disabled'), 'true');
    assert.deepEqual(offered[0].data, { 'data-realm': 'x' }, 'the caller’s option is untouched');
  });
});

describe('the published SetPicker option images', () => {
  it('passes an option’s img, drawn as its row’s avatar', async () => {
    const offered = [{ ...REALMS[0], img: 'icons/svg/mystery-man.svg' }, REALMS[1]];
    const { target } = mountPicker({ options: offered });
    await open(target);
    const [pictured, plain] = options();
    assert.equal(
      pictured.querySelector(':scope .fab-avatar-img')?.getAttribute('src'),
      offered[0].img
    );
    assert.ok(plain.querySelector(':scope .fab-avatar') === null, 'no avatar without img');
  });
});

describe('the published SetPicker root and refusals', () => {
  it('is refused in a companion’s shell with no Fabricate window ancestor', () => {
    const target = companionTarget(targets);
    assert.throws(() => mountPicker({}, target), {
      name: 'TypeError',
      message: `${REFUSAL}SetPicker needs a Fabricate window ancestor`,
    });
    assert.equal(target.childNodes.length, 0);
  });

  it('refuses a picker with neither label nor ariaLabel', () => {
    const target = fabricateTarget(targets);
    assert.throws(() => mountPicker({ label: '', ariaLabel: '' }, target), {
      name: 'TypeError',
      message: `${REFUSAL}SetPicker requires a non-empty "label"`,
    });
  });

  for (const key of ['source', 'trigger', 'addProps', 'ariaDescribedBy', 'class']) {
    it(`refuses the private ${key}, drawing nothing`, () => {
      const target = fabricateTarget(targets);
      assert.throws(() => mountPicker({ [key]: 'x' }, target), {
        name: 'TypeError',
        message: `${REFUSAL}"${key}" is not a data attribute`,
      });
      assert.equal(target.childNodes.length, 0);
    });
  }
});
