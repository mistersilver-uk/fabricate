/**
 * Checks › Gathering's On failure tab, mounted in each gathering mode: its regions in order, Simple's
 * switch and Progressive's note, the stamina and node cards staged by mouse and keyboard, the strips
 * a limitation switched off draws in their place, and each staged value saved and read by the engine.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';
import { writable } from 'svelte/store';

import {
  failureDepletesNode,
  failureStaminaPolicy,
  failureStaminaRefund,
} from '../../src/systems/gatheringFailureSettlement.js';
import { normalizeGatheringCraftingCheck } from '../../src/systems/normalize/craftingCheck.js';
import { gatheringActivation } from '../../src/ui/svelte/apps/manager/checks/gatheringCheckActivation.js';
import { createGatheringCheckActions } from '../../src/ui/svelte/stores/adminGatheringCheckActions.js';
import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-checks-gathering-on-failure-',
  rawModules: [
    ...CHECK_EDITOR_RAW_MODULES,
    'src/ui/svelte/actions/dragDrop.js',
    'src/ui/svelte/util/dropUtils.js',
    'src/ui/model/macroReference.js',
  ],
  compiledModules: [
    ...CHECK_EDITOR_COMPILED_MODULES,
    'src/ui/svelte/apps/manager/checks/CheckModeCallout.svelte',
    'src/ui/svelte/apps/manager/checks/ChecksView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/ChecksView.svelte',
});

const KEY = 'FABRICATE.Admin.Manager.Checks.Gathering.OnFailure';
const check = {
  rollFormula: '1d20',
  dc: 15,
  thresholdMode: 'meet',
  checkBreakage: { triggers: [] },
};
const routed = { ...check, type: 'relative', relativeOutcomes: [] };
const RESULT = {
  routed: '[data-failure-result-policy="gathering"]',
  simple: '[data-gathering-failure-result="simple"]',
  progressive: '[data-gathering-failure-result="progressive"]',
  d100: '[data-gathering-percentile-callout="on-failure"]',
};
const STAMINA = '[data-gathering-failure-stamina]';
const NODE = '[data-gathering-failure-node]';
const COSTS = Object.freeze({ failureStamina: 'full', failureDepletesNode: true });

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  globalThis.game.actors = { contents: [], get: () => undefined };
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

async function settle() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    flushSync();
    await tick();
  }
}

/**
 * On failure in `mode`, its failure costs staged as the route model stages them: each emitted value
 * is recorded in `staged` and drawn back. `opened` records each settings tab asked for.
 */
async function mountOnFailure(mode, { costs = COSTS, limits, policy = 'perRecord' } = {}) {
  const staged = [];
  const opened = [];
  const props = {
    activity: 'gathering',
    features: { salvage: true, gathering: true },
    gatheringResolutionMode: mode,
    gatheringCheckRouted: routed,
    gatheringCheckProgressive: { ...check, awardMode: 'equal' },
    gatheringFailureResultPolicy: policy,
    gatheringCheck: {
      drafts: { simple: check, failureCosts: costs },
      update: { failureCosts: write },
      limits,
    },
    activation: { gathering: gatheringActivation({ mode, active: true, fromSystem: true }) },
    onOpenGatheringSettings: (tab) => {
      opened.push(tab);
    },
  };
  async function write(next) {
    staged.push(next);
    props.gatheringCheck = {
      ...props.gatheringCheck,
      drafts: { simple: check, failureCosts: next },
    };
    await harness.setProps({ gatheringCheck: props.gatheringCheck });
  }
  const root = await harness.mount(props);
  root.querySelector('[data-checks-section-button="on-failure"]').click();
  await settle();
  return { root, staged, opened };
}

const click = async (node) => {
  assert.ok(Boolean(node), 'the control is drawn');
  node.click();
  await settle();
};
const text = (root, selector) => root.querySelector(selector)?.textContent ?? '';
const precedes = (first, second) =>
  Boolean(first.compareDocumentPosition(second) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING);

describe('Checks › Gathering On failure', () => {
  for (const mode of ['routed', 'simple', 'd100', 'progressive']) {
    it(`stacks ${mode}'s result, stamina, node, tool note and task feedback, with no chip`, async () => {
      const { root } = await mountOnFailure(mode);
      const panel = root.querySelector('[role="tabpanel"]');
      const order = [
        RESULT[mode],
        STAMINA,
        NODE,
        '[data-gathering-failure-tool-note]',
        '[data-gathering-failure-outcome]',
      ].map((selector) => panel.querySelector(selector));
      for (const [index, node] of order.entries()) assert.ok(Boolean(node), `${mode}: ${index}`);
      for (let index = 1; index < order.length; index += 1) {
        assert.ok(precedes(order[index - 1], order[index]), `${mode}: region ${index} in order`);
      }
      const others = Object.entries(RESULT).filter(([other]) => other !== mode);
      for (const [other, selector] of others) {
        assert.ok(!panel.querySelector(selector), `${mode}: not ${other}'s result`);
      }
      assert.ok(!panel.querySelector('.manager-chip'), `${mode}: no chip`);
    });
  }

  it("states Simple's switch as it is stored and opens it on Rules", async () => {
    for (const [policy, state] of [
      ['never', 'SimpleOff'],
      ['perRecord', 'SimpleOn'],
    ]) {
      const { root, opened } = await mountOnFailure('simple', { policy });
      const strip = text(root, RESULT.simple);
      assert.ok(strip.includes(localized(`${KEY}.SimpleTitle`)), `${policy}: titled`);
      assert.ok(strip.includes(localized(`${KEY}.${state}`)), `${policy}: ${state}`);
      assert.ok(strip.includes(localized(`${KEY}.SimpleShared`)), `${policy}: where it is set`);
      await click(root.querySelector(`${RESULT.simple} [data-gathering-failure-open-rules]`));
      assert.deepEqual(opened, ['rules'], policy);
      harness.remount();
    }
  });

  it('draws Progressive a note and no failure result to choose', async () => {
    const { root } = await mountOnFailure('progressive');
    assert.ok(text(root, RESULT.progressive).includes(localized(`${KEY}.Progressive`)));
    assert.ok(!root.querySelector('[data-failure-result-policy]'), 'no policy card');
  });

  it('stages each stamina choice, naming the group by its title and describing it below', async () => {
    const { root, staged } = await mountOnFailure('routed');
    const group = root.querySelector(`${STAMINA} [role="radiogroup"]`);
    const title = root.querySelector(`#${group.getAttribute('aria-labelledby')}`);
    assert.ok(title?.textContent.includes(localized(`${KEY}.StaminaTitle`)), 'named by its title');
    const caption = () => root.querySelector(`#${group.getAttribute('aria-describedby')}`);
    assert.ok(caption()?.textContent.includes(localized(`${KEY}.StaminaFullDesc`)));
    // A keyboard choice of a radio fires `change` on it, as an arrow key or Space does.
    for (const [choice, desc] of [
      ['half', 'StaminaHalfDesc'],
      ['none', 'StaminaNoneDesc'],
      ['full', 'StaminaFullDesc'],
    ]) {
      const radio = group.querySelector(
        `[data-gathering-failure-stamina-option="${choice}"] input`
      );
      radio.checked = true;
      radio.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
      await settle();
      assert.deepEqual(staged.at(-1), { ...COSTS, failureStamina: choice }, choice);
      assert.equal(root.querySelector(STAMINA).dataset.gatheringFailureStamina, choice);
      assert.ok(caption().textContent.includes(localized(`${KEY}.${desc}`)), `${choice} described`);
    }
  });

  it('stages the node switch, a pressed button named by its title and described by its state', async () => {
    const { root, staged } = await mountOnFailure('d100');
    const toggle = () => root.querySelector(`${NODE} [data-gathering-failure-node-toggle]`);
    const linked = (attr) =>
      root.querySelector(`#${toggle().getAttribute(attr)}`)?.textContent ?? '';
    const sub = () => linked('aria-describedby');
    assert.equal(toggle().tagName, 'BUTTON');
    assert.equal(toggle().getAttribute('aria-pressed'), 'true');
    assert.ok(
      linked('aria-labelledby').includes(localized(`${KEY}.NodeTitle`)),
      'named by its title'
    );
    assert.ok(sub().includes(localized(`${KEY}.NodeOn`)));
    await click(toggle());
    assert.deepEqual(staged, [{ ...COSTS, failureDepletesNode: false }]);
    assert.equal(toggle().getAttribute('aria-pressed'), 'false');
    assert.ok(sub().includes(localized(`${KEY}.NodeOff`)));
  });

  it('draws a strip for each limitation switched off, which opens Economy and keeps the value', async () => {
    const costs = { failureStamina: 'none', failureDepletesNode: false };
    const limits = { stamina: false, nodes: false };
    const { root, staged, opened } = await mountOnFailure('simple', { costs, limits });
    assert.ok(!root.querySelector(STAMINA) && !root.querySelector(NODE), 'no cards');
    for (const [hook, key] of [
      ['stamina', 'StaminaLimitOff'],
      ['node', 'NodeLimitOff'],
    ]) {
      const strip = `[data-gathering-failure-${hook}-off]`;
      assert.ok(text(root, strip).includes(localized(`${KEY}.${key}`)), hook);
      await click(root.querySelector(`${strip} [data-gathering-failure-open-economy]`));
    }
    assert.deepEqual(opened, ['economy', 'economy']);
    assert.deepEqual(staged, [], 'nothing staged');
    const kept = text(root, '[data-gathering-failure-stamina-off]');
    assert.ok(
      kept.includes(rendered(`${KEY}.StaminaKept`, { setting: localized(`${KEY}.StaminaNone`) }))
    );
    assert.ok(!mentions(text(root, '[data-gathering-failure-node-off]'), `${KEY}.NodeKept`));
  });

  it("names no kept value in a strip that holds a new system's", async () => {
    const costs = { failureStamina: 'full', failureDepletesNode: true };
    const limits = { stamina: false, nodes: false };
    const { root } = await mountOnFailure('routed', { costs, limits });
    assert.ok(!mentions(text(root, '[data-gathering-failure-stamina-off]'), `${KEY}.StaminaKept`));
    assert.ok(mentions(text(root, '[data-gathering-failure-node-off]'), `${KEY}.NodeKept`));
  });

  for (const [off, strip, card] of [
    ['stamina', '[data-gathering-failure-stamina-off]', NODE],
    ['nodes', '[data-gathering-failure-node-off]', STAMINA],
  ]) {
    it(`draws only ${off}'s strip while ${off} alone is off, and keeps the other card`, async () => {
      const limits = { stamina: off !== 'stamina', nodes: off !== 'nodes' };
      const { root, opened } = await mountOnFailure('routed', { limits });
      const strips = root.querySelectorAll(
        ':scope [data-gathering-failure-stamina-off], :scope [data-gathering-failure-node-off]'
      );
      assert.equal(strips.length, 1, 'one strip');
      assert.ok(root.querySelector(strip), 'its own strip');
      assert.ok(root.querySelector(card), 'the other card');
      await click(root.querySelector(`${strip} [data-gathering-failure-open-economy]`));
      assert.deepEqual(opened, ['economy']);
    });
  }

  it("states Routed's per-task choice in gathering's own words", async () => {
    const { root } = await mountOnFailure('routed');
    const policy = text(root, RESULT.routed);
    assert.ok(
      mentions(policy, 'FABRICATE.Admin.Manager.Checks.FailureResults.PerRecordDescGathering')
    );
    assert.ok(!mentions(policy, 'FABRICATE.Admin.Manager.Checks.FailureResults.PerRecordDesc'));
  });

  it('saves each staged value as the engine reads it on a failed attempt', async () => {
    const { root, staged } = await mountOnFailure('progressive');
    const radio = root.querySelector(':scope [data-gathering-failure-stamina-option="half"] input');
    radio.checked = true;
    radio.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    await settle();
    await click(root.querySelector(`${NODE} [data-gathering-failure-node-toggle]`));
    const saved = [];
    const system = { id: 'sys', gatheringCraftingCheck: { enabled: true } };
    const actions = createGatheringCheckActions({
      services: {
        getCraftingSystemManager: () => ({
          getSystem: () => system,
          updateSystem: async (_id, patch) => {
            system.gatheringCraftingCheck = normalizeGatheringCraftingCheck(
              patch.gatheringCraftingCheck
            );
            saved.push(system.gatheringCraftingCheck);
          },
        }),
      },
      selectedSystemId: writable('sys'),
      refresh: async () => {},
    });
    await actions.saveGatheringCheckFailureCosts(staged.at(-1));
    const stored = saved.at(-1);
    const charged = 5;
    assert.equal(charged - failureStaminaRefund(charged, failureStaminaPolicy(stored)), 3);
    assert.equal(failureDepletesNode(stored), false);
  });
});
