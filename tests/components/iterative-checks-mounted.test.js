/**
 * Checks › Crafting for an iterative system (issue 3087), mounted over the real Checks route model
 * and iterative library section, and the routed, simple and progressive screens held against the
 * markup recorded before the iterative branch joined them.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { assertMatchesBaseline, normalizedMarkup } from '../helpers/markupBaseline.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const VIEW = 'src/ui/svelte/apps/manager/checks/ChecksView.svelte';

let View;
let mounted = null;
let target = null;

const settle = async () => {
  for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

async function mountView(props) {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, { target, props });
  await settle();
  return target;
}

function unmountView() {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
  target = null;
}

const $ = (selector) => target.querySelector(selector);

async function openSection(section) {
  const button = $(`#checks-section-${section}`);
  assert.ok(Boolean(button), `the section strip offers ${section}`);
  button.click();
  await settle();
}

/** A relative routed check with two difficulty tiers, three outcome tiers and a trigger. */
const ROUTED = Object.freeze({
  rollFormula: '1d20',
  dc: 12,
  thresholdMode: 'meet',
  type: 'relative',
  tiers: [
    { id: 'delicate', name: 'Delicate', dc: 16 },
    { id: 'rough', name: 'Rough', dc: 8 },
  ],
  relativeOutcomes: [
    { id: 'failure', name: 'Failure', dc: -99, success: false, breakTools: false },
    { id: 'success', name: 'Success', dc: 0, success: true, breakTools: false },
    { id: 'great', name: 'Great Success', dc: 10, success: true, breakTools: false },
  ],
  fixedOutcomes: [],
  checkBreakage: { triggers: [] },
});
const SIMPLE = Object.freeze({ rollFormula: '1d20', dc: 15, thresholdMode: 'meet' });
const PROGRESSIVE = Object.freeze({ rollFormula: '1d20', awardMode: 'equal' });

const OFF = (activity, mode) => ({ [activity]: { mode, optional: true, enabled: false } });

/** The regions the iterative branch shares with every other crafting, salvage and gathering screen. */
const REGIONS = Object.freeze({
  callout: '[data-checks-mode-callout]',
  sections: '[data-checks-sections]',
  tiers: '[data-routed-tiers]',
  difficulty: '[data-check-difficulty-card]',
  bands: '[data-outcome-bands]',
  off: '[data-checks-off]',
  activation: '[data-checks-active]',
  help: '[data-checks-help]',
});

/** Every region present in the mounted screen, as its normalized markup. */
function regionMarkup() {
  return Object.fromEntries(
    Object.entries(REGIONS).flatMap(([name, selector]) => {
      const node = $(selector);
      return node ? [[name, normalizedMarkup({ innerHTML: node.outerHTML })]] : [];
    })
  );
}

const NON_ITERATIVE = Object.freeze({
  routed: {
    props: {
      resolutionMode: 'routedByCheck',
      craftingCheck: ROUTED,
      activation: { crafting: { mode: 'routedByCheck', optional: false, enabled: true } },
    },
    sections: ['roll', 'outcomes'],
  },
  simple: {
    props: {
      resolutionMode: 'simple',
      craftingCheckSimple: SIMPLE,
      activation: { crafting: { mode: 'simple', optional: true, enabled: true } },
    },
    sections: ['roll', 'on-failure'],
  },
  progressive: {
    props: { resolutionMode: 'progressive', craftingCheckProgressive: PROGRESSIVE },
    sections: ['roll', 'outcomes'],
  },
  simpleOff: {
    props: {
      resolutionMode: 'simple',
      craftingCheckSimple: SIMPLE,
      activation: OFF('crafting', 'simple'),
    },
    sections: ['roll'],
  },
  ingredientsOff: {
    props: {
      resolutionMode: 'routedByIngredients',
      craftingCheckSimple: SIMPLE,
      activation: OFF('crafting', 'routedByIngredients'),
    },
    sections: ['roll'],
  },
  alchemyOff: {
    props: { resolutionMode: 'alchemy', alchemyCheckMode: 'none' },
    sections: ['roll'],
  },
  salvageOff: {
    props: {
      activity: 'salvage',
      salvageResolutionMode: 'simple',
      salvageCheckSimple: SIMPLE,
      activation: OFF('salvage', 'simple'),
    },
    sections: ['roll'],
  },
  gatheringOff: {
    props: {
      activity: 'gathering',
      gatheringResolutionMode: 'routed',
      gatheringCheckRouted: ROUTED,
      features: { gathering: true },
      activation: { gathering: { mode: 'routed', optional: false, enabled: false } },
    },
    sections: ['roll'],
  },
});

describe('Checks › Crafting, iterative (issue 3087)', () => {
  before(async () => {
    View = await managerComponent(VIEW);
  });

  afterEach(async () => {
    unmountView();
    await new Promise((resolve) => setImmediate(resolve));
  });

  after(disposeManagerSuite);

  it('draws every routed, simple and progressive screen and off pane as recorded before it', async () => {
    const found = {};
    for (const [name, { props, sections }] of Object.entries(NON_ITERATIVE)) {
      await mountView({ activity: 'crafting', ...props });
      for (const section of sections) {
        if (section !== 'roll') await openSection(section);
        found[`${name}:${section}`] = regionMarkup();
      }
      unmountView();
    }
    assertMatchesBaseline(
      resolve(repoRoot, 'tests/fixtures/checksNonIterativeBaseline.json'),
      found
    );
  });
});
