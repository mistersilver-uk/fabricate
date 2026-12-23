/**
 * The published `Notice`'s `action` and `secondAction` `ariaLabel`, `disabled` and `disabledReason`
 * and the published `DataTable`'s `pagerShowPage`, on Fabricate's real Svelte runtime through a
 * fresh seam: the full name, the unavailable button that keeps focus and calls nothing, the same
 * button and focus across an update, the compact pager's page label drawn only for the literal
 * `true`, and a mount with and without each. Asserted by hook and prop, never by English.
 * Limit: happy-dom lays out nothing, so the greyed face is the View Lab's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync } from 'svelte';

import { escapeKey, keyboardFocus, withTooltip } from '../helpers/keyboardTooltipProbe.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-notice-table-states-',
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
  delete globalThis.game.tooltip;
  assert.deepEqual(reports, [], 'the seam reported nothing');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

function mountEntry(name, props) {
  const target = fabricateTarget(targets);
  const handle = ui().mount(name, { target, props });
  handles.push(handle);
  flushSync();
  return { target, handle };
}

const KINDS = Object.freeze([
  ['action', '[data-notice-action]', 'onAction'],
  ['secondAction', '[data-notice-second-action]', 'onSecondAction'],
]);

it('describes each action of each notice by its own words', async () => {
  const words = [];
  const buttons = [];
  for (const notice of ['Wren', 'Bram']) {
    const member = (verb) => ({ label: verb, disabled: true, disabledReason: `${verb} ${notice}` });
    const { target } = mountEntry('Notice', {
      title: notice,
      action: member('Approve'),
      onAction() {},
      secondAction: member('Return'),
      onSecondAction() {},
    });
    for (const [, selector] of KINDS) buttons.push(target.querySelector(selector));
    words.push(`Approve ${notice}`, `Return ${notice}`);
  }
  await settle();
  const ids = buttons.map((button) => button.getAttribute('aria-describedby'));
  assert.equal(new Set(ids).size, 4);
  assert.deepEqual(
    ids.map((id) => document.querySelector(`[id="${id}"]`)?.textContent.trim()),
    words
  );
});

for (const [key, selector, callback] of KINDS) {
  describe(`the published Notice ${key} states`, () => {
    const mountNotice = (member, extra = {}) => {
      const calls = [];
      const props = {
        title: 'Wren asks to complete Charcoal.',
        [key]: { label: 'Approve', ...member },
        [callback]: (...args) => {
          calls.push(args.length);
        },
        ...extra,
      };
      return { ...mountEntry('Notice', props), props, calls };
    };
    const describedText = (target, button) =>
      (button.getAttribute('aria-describedby') ?? '')
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => target.ownerDocument.querySelector(`[id="${id}"]`)?.textContent.trim());

    it('names the button by ariaLabel and draws its label', async () => {
      const { target } = mountNotice({ ariaLabel: 'Approve Charcoal for Wren' });
      await settle();
      const button = target.querySelector(selector);
      assert.equal(button.getAttribute('aria-label'), 'Approve Charcoal for Wren');
      assert.equal(button.textContent.trim(), 'Approve');
    });

    it('draws an unavailable button that keeps focus, says why and calls nothing', async () => {
      const { target, calls } = mountNotice({ disabled: true, disabledReason: 'Offline.' });
      await settle();
      const button = target.querySelector(selector);
      assert.equal(button.getAttribute('aria-disabled'), 'true');
      assert.ok(!button.hasAttribute('disabled'));
      assert.ok(describedText(target, button).includes('Offline.'));
      assert.equal(button.getAttribute('data-tooltip-text'), 'Offline.');
      button.focus();
      assert.ok(document.activeElement === button);
      button.click();
      assert.deepEqual(calls, []);
    });

    for (const [how, close] of [
      ['blur', (button) => button.blur()],
      ['Escape', (button) => button.dispatchEvent(escapeKey(button))],
      ['a press', (button) => button.click()],
    ]) {
      it(`shows the reason on keyboard focus until ${how}, describing it throughout`, async () => {
        const tooltip = withTooltip();
        const { target } = mountNotice({ disabled: true, disabledReason: 'Offline.' });
        await settle();
        const button = target.querySelector(selector);
        keyboardFocus(button);
        await settle();
        assert.ok(tooltip.element === button, 'opened');
        assert.deepEqual(tooltip.calls.at(-1)?.[2], { text: 'Offline.' });
        assert.deepEqual(describedText(target, button), ['Offline.'], 'said once while open');
        close(button);
        await settle();
        assert.ok(!tooltip.element, 'closed');
        assert.deepEqual(describedText(target, button), ['Offline.'], 'and still said after');
      });
    }

    it('keeps its reason described once a hover tooltip Foundry opened has closed', async () => {
      const tooltip = withTooltip();
      const { target } = mountNotice({ disabled: true, disabledReason: 'Offline.' });
      await settle();
      const button = target.querySelector(selector);
      tooltip.activate(button, { text: 'Offline.' });
      await settle();
      tooltip.deactivate();
      await settle();
      assert.deepEqual(describedText(target, button), ['Offline.']);
    });

    it('opens no tooltip on focus while it is available, and closes one when it becomes so', async () => {
      const tooltip = withTooltip();
      const { target, handle, props } = mountNotice({ disabledReason: 'Offline.' });
      await settle();
      const button = target.querySelector(selector);
      keyboardFocus(button);
      await settle();
      assert.deepEqual(tooltip.calls, []);
      button.blur();
      const label = props[key].label;
      handle.update({ ...props, [key]: { label, disabled: true, disabledReason: 'Offline.' } });
      await settle();
      keyboardFocus(button);
      assert.ok(tooltip.element === button);
      handle.update({ ...props, [key]: { label } });
      await settle();
      assert.ok(!tooltip.element, 'an available button keeps no reason open');
    });

    it('keeps the same button and its focus when an update disables then enables it', async () => {
      const { target, handle, props, calls } = mountNotice({});
      await settle();
      const button = target.querySelector(selector);
      button.focus();
      handle.update({
        ...props,
        [key]: { label: 'Approve', disabled: true, disabledReason: 'No.' },
      });
      await settle();
      assert.ok(target.querySelector(selector) === button);
      assert.ok(document.activeElement === button);
      assert.equal(button.getAttribute('aria-disabled'), 'true');
      button.click();
      assert.deepEqual(calls, []);
      handle.update(props);
      await settle();
      assert.ok(target.querySelector(selector) === button);
      assert.ok(document.activeElement === button);
      assert.ok(button.getAttribute('aria-disabled') === null);
      button.click();
      assert.deepEqual(calls, [0], 'a press calls again, with no argument');
    });

    it('draws as before without the members, and ignores non-literal disabled', async () => {
      const { target } = mountNotice({});
      await settle();
      const button = target.querySelector(selector);
      assert.ok(button.getAttribute('aria-label') === null);
      assert.ok(button.getAttribute('aria-disabled') === null);
      for (const disabled of ['true', 1, {}]) {
        const other = mountNotice({ disabled, disabledReason: 'No.' });
        await settle();
        assert.ok(other.target.querySelector(selector).getAttribute('aria-disabled') === null);
      }
    });
  });
}

describe('the published DataTable pagerShowPage', () => {
  const base = (extra = {}) => ({
    columns: [{ key: 'name', label: 'Name', rowHeader: true }],
    rows: Array.from({ length: 5 }, (_, index) => ({ id: `r${index}`, name: `Row ${index}` })),
    rowKey: 'id',
    heading: 'Rows',
    perPage: 2,
    pagerDensity: 'compact',
    ...extra,
  });
  const hidden = (target) =>
    target
      .querySelector(':scope .fabricate-pagination [data-pagination-page]')
      .classList.contains('manager-pagination-hidden');

  it('draws the compact pager’s page label for the literal true and not without it', async () => {
    const on = mountEntry('DataTable', base({ pagerShowPage: true }));
    await settle();
    assert.ok(!hidden(on.target));
    const off = mountEntry('DataTable', base());
    await settle();
    assert.ok(hidden(off.target));
  });

  it('counts no other value, and follows an update', async () => {
    for (const pagerShowPage of ['true', 1, {}]) {
      const { target } = mountEntry('DataTable', base({ pagerShowPage }));
      await settle();
      assert.ok(hidden(target), String(pagerShowPage));
    }
    const { target, handle } = mountEntry('DataTable', base());
    await settle();
    handle.update(base({ pagerShowPage: true }));
    await settle();
    assert.ok(!hidden(target));
  });
});
