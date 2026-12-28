/**
 * "Use GM's order" under a Progressive gathering task's award steps, in the player's task inspector:
 * unavailable in the GM's order and offered after a move; a press restores the GM's order, writes no
 * preference at once, is announced and keeps focus on the button; a GM's later re-order is followed;
 * an Attempt after it sends the GM's order; it is unavailable while an Attempt is starting, and
 * absent where the GM fixed the order or a blind place lists no steps. Its button sits below the
 * sentence in a narrow column and beside it in a wide one.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  KEY,
  TASK_STEPS_HARNESS,
  attempt,
  ids,
  moveDown,
  mountDetail as mountWith,
  progressive,
  servicesWith,
  settle,
  step,
  task,
} from '../helpers/gatheringTaskStepsMount.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...TASK_STEPS_HARNESS,
  tmpPrefix: 'fabricate-task-steps-reset-',
});
const mountDetail = (options = {}) => mountWith(harness, options);

const DETAIL = 'FABRICATE.App.Crafting.Detail.';
const reset = (root) =>
  root.querySelector(':scope [data-progressive-order-note] [data-progressive-order-reset]');
const region = (root) => root.querySelector(':scope [data-sortable-list-status]');
const description = (button) =>
  button.textContent.replace(localized(`${DETAIL}StageOrderUseGms`), '').trim();
const writes = (services) => services.log.filter(([kind]) => kind === 'write');

describe("GatheringTaskDetail award steps, Use GM's order", () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
    globalThis.game.user = { isGM: false };
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it("reads as unavailable in the GM's order, still focusable, and is offered after a move", async () => {
    const { root } = await mountDetail({});
    const button = reset(root);
    assert.ok(button, 'drawn under a list the player may re-order');
    assert.equal(button.textContent.includes(localized(`${DETAIL}StageOrderUseGms`)), true);
    assert.equal(button.getAttribute('aria-disabled'), 'true');
    assert.equal(button.disabled, false, 'unavailable, never disabled, so it keeps its tab stop');
    assert.equal(description(button), localized(`${DETAIL}StageOrderAlreadyGms`));
    moveDown(root, 'a');
    await settle();
    assert.equal(
      reset(root).getAttribute('aria-disabled'),
      null,
      'offered once the order is the player’s'
    );
  });

  it("restores the GM's order, writes no preference at once, announces it and keeps focus", async () => {
    const services = servicesWith();
    const { root } = await mountDetail({ services });
    moveDown(root, 'a');
    await settle();
    assert.deepEqual(writes(services), [], 'the move is still inside the debounce');
    const button = reset(root);
    button.focus();
    button.click();
    await settle();
    assert.deepEqual(ids(root), ['a', 'b', 'c'], "back to the GM's order");
    // The move's pending write is folded into the reset's, which lands before any debounce.
    assert.deepEqual(writes(services), [['write', KEY, []]], 'no preference, written at once');
    assert.equal(
      region(root).textContent.trim(),
      localized(`${DETAIL}StageOrderResetAnnouncement`)
    );
    assert.ok(globalThis.document.activeElement === reset(root), 'focus stays on the button');
    assert.equal(
      reset(root).getAttribute('aria-disabled'),
      'true',
      'and it now reads as unavailable'
    );
  });

  it("follows the GM's later re-order, since the reset stored no preference", async () => {
    const { root } = await mountDetail({});
    moveDown(root, 'a');
    await settle();
    reset(root).click();
    await settle();
    const steps = [step('c', 4, 4), step('a', 2, 6), step('b', 3, 9)];
    await harness.setProps({ task: task({ progressive: progressive({ steps }) }) });
    await settle();
    assert.deepEqual(
      ids(root),
      ['c', 'a', 'b'],
      "the GM's new order, not a pinned copy of the old"
    );
  });

  it("sends the GM's order from an Attempt pressed after the reset", async () => {
    const { root, attempts } = await mountDetail({});
    moveDown(root, 'a');
    await settle();
    reset(root).click();
    attempt(root);
    await settle();
    await settle();
    assert.deepEqual(
      attempts.map((sent) => sent.resultOrder),
      [['a', 'b', 'c']]
    );
  });

  it('reads as unavailable while an Attempt is starting, and a press writes nothing', async () => {
    const services = servicesWith();
    const { root } = await mountDetail({ services });
    moveDown(root, 'a');
    await settle();
    await harness.setProps({ busy: true });
    await settle();
    const button = reset(root);
    assert.equal(button.getAttribute('aria-disabled'), 'true');
    assert.equal(description(button), localized(`${DETAIL}StageOrderBusy`));
    button.click();
    await settle();
    assert.deepEqual(ids(root), ['b', 'a', 'c'], 'the order the start read stays');
    assert.deepEqual(writes(services), [], 'nothing written');
  });

  it('is absent where the GM fixed the order, and in a blind place that lists no steps', async () => {
    const fixed = task({ progressive: progressive({ allowReorder: false }) });
    const { root } = await mountDetail({ props: { task: fixed } });
    assert.ok(reset(root) === null, 'no button');
    assert.ok(root.querySelector(':scope [data-progressive-stage-fixed-note]'), 'the fixed note');
    harness.remount();
    const blind = task({ blind: true, check: { ladder: 'steps' }, progressive: null });
    const { root: hidden } = await mountDetail({ props: { task: blind } });
    assert.ok(
      hidden.querySelector(':scope [data-gathering-award-steps-hidden]'),
      'the hidden caption'
    );
    assert.ok(hidden.querySelector(':scope [data-progressive-order-note]') === null, 'and no note');
  });

  it('puts the button below the sentence in a narrow column and beside it in a wide one', async () => {
    const placement = (root) => {
      const note = root.querySelector(':scope [data-progressive-order-note]');
      return ['is-actions-below', 'is-actions-inline'].filter((name) =>
        note.classList.contains(name)
      );
    };
    const { root: narrow } = await mountDetail({});
    assert.deepEqual(placement(narrow), ['is-actions-below'], 'jsdom lays out no width: narrow');
    harness.remount();
    // The stacked layout's full-width column: the section reports a wide client width.
    const proto = globalThis.HTMLElement.prototype;
    const own = Object.getOwnPropertyDescriptor(proto, 'clientWidth');
    Object.defineProperty(proto, 'clientWidth', {
      configurable: true,
      get() {
        return this.hasAttribute('data-gathering-award-steps') ? 900 : 0;
      },
    });
    try {
      const { root: wide } = await mountDetail({});
      await settle();
      assert.deepEqual(placement(wide), ['is-actions-inline']);
    } finally {
      if (own) Object.defineProperty(proto, 'clientWidth', own);
      else delete proto.clientWidth;
    }
  });
});
