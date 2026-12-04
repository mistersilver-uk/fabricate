/**
 * Checks › Crafting for an iterative system (issue 3087), mounted over the real Checks route model
 * and iterative library section, and the routed, simple and progressive screens' regions, roles,
 * hooks and copy, which the iterative branch must leave untouched.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { writable } from 'svelte/store';

import {
  ITERATIVE_LIBRARY_VERSION,
  iterativeLibraryEntry,
} from '../../src/systems/normalize/iterativeLibrary.js';
import { createIterativeLibrarySection } from '../../src/ui/svelte/stores/adminIterativeLibrarySection.js';
import { installFixedFaceRoll } from '../helpers/fixedFaceRoll.js';
import { normalizedMarkup } from '../helpers/markupBaseline.js';
import {
  chooseSelectOption,
  selectOptionLabels,
  selectTriggerText,
  assertPreviewRecordCaptions,
} from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent, managerModule } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/checks/ChecksView.svelte';
const MODEL = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';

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
  panel: '[data-checks-panel]',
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
    sections: ['roll', 'outcomes', 'triggers', 'modifiers'],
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
  salvageOn: {
    props: {
      activity: 'salvage',
      salvageResolutionMode: 'simple',
      salvageCheckSimple: SIMPLE,
      activation: { salvage: { mode: 'simple', optional: true, enabled: true } },
    },
    sections: ['roll'],
  },
  gatheringOn: {
    props: {
      activity: 'gathering',
      gatheringResolutionMode: 'routed',
      gatheringCheckRouted: ROUTED,
      features: { gathering: true },
      activation: { gathering: { mode: 'routed', optional: false, enabled: true } },
    },
    sections: ['roll'],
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

/** The routed check an iterative Ironworks rolls: Solo is named by a recipe's Check tier alone. */
const IRONWORKS_ROUTED = Object.freeze({
  ...ROUTED,
  tiers: [...ROUTED.tiers, { id: 'solo', name: 'Solo', dc: 20 }],
});
const action = (id, label, extra = {}) => ({ id, label, check: 'none', ...extra });
const ACTIONS = Object.freeze([
  action('stoke', 'Stoke the forge', { check: 'roll', difficulty: { tierId: 'delicate' } }),
  action('strike', 'Strike', { check: 'roll' }),
  action('quench', 'Quench'),
]);
const overrides = (...pairs) =>
  pairs.map(([actionId, tierId]) => ({ actionId, difficulty: { tierId } }));
/** Blade overrides `strike`; Hinge's Check tier is Delicate; Rivet's is Solo. */
const RECIPES = Object.freeze([
  {
    id: 'blade',
    checkTierId: null,
    iterative: { actionDifficulty: overrides(['strike', 'rough']) },
  },
  {
    id: 'hinge',
    checkTierId: 'delicate',
    iterative: { actionDifficulty: overrides(['quench', 'rough']) },
  },
  { id: 'rivet', checkTierId: 'solo', iterative: {} },
]);

let createChecksRouteModel;

/** A live Ironworks behind the real library section and Checks route model, every write logged. */
function makeContext({ check, actions = ACTIONS, recipes = RECIPES, routedSave = null } = {}) {
  const calls = { updates: [], saves: [] };
  const live = new SvelteMap([
    [
      'system',
      {
        id: 'ironworks',
        resolutionMode: 'iterative',
        features: {},
        craftingCheck: { enabled: true, routed: structuredClone(IRONWORKS_ROUTED) },
        iterative: {
          version: ITERATIVE_LIBRARY_VERSION,
          counters: [],
          actions: structuredClone(actions),
          ...(check && { check }),
        },
      },
    ],
  ]);
  const services = {
    notify: { error: () => {} },
    getRecipeManager: () => ({ getRecipes: () => recipes }),
    getCraftingSystemManager: () => ({
      getSystem: () => live.get('system'),
      updateSystem: async (_id, patch) => {
        calls.updates.push(JSON.parse(JSON.stringify(patch.iterative)));
        live.set('system', { ...live.get('system'), ...iterativeLibraryEntry(patch.iterative) });
      },
    }),
  };
  const logged = (name) => (value) => {
    calls.saves.push([name, JSON.parse(JSON.stringify(value))]);
  };
  const store = {
    iterative: createIterativeLibrarySection({
      services,
      selectedSystemId: writable('ironworks'),
      refresh: async () => {},
      confirmDiscardDirty: async () => 'discard',
    }),
    saveCraftingCheckActive: logged('saveCraftingCheckActive'),
    saveCraftingCheckRouted: routedSave ?? logged('saveCraftingCheckRouted'),
  };
  const route = createChecksRouteModel({
    store: () => store,
    selectedSystem: () => live.get('system'),
    selectedSystemId: () => 'ironworks',
    salvageResolutionMode: () => 'simple',
    gatheringResolutionMode: () => 'd100',
    selectedSystemModifiers: () => [],
    currentView: () => 'checks-crafting',
  });
  return { calls, live, route };
}

/** Checks › Crafting over the context's route model, as the shell passes it. */
async function open(options = {}) {
  const ctx = makeContext(options);
  const { route } = ctx;
  await mountView({
    activity: 'crafting',
    resolutionMode: 'iterative',
    get craftingCheck() {
      return route.checkRoutedDraft;
    },
    get activation() {
      return route.checkActivation;
    },
    get dirty() {
      return route.checksDirty;
    },
    onUpdateCraftingCheck: route.onUpdateCraftingCheck,
    onToggleCheckActive: route.onToggleCheckActive,
  });
  return ctx;
}

async function press(selector) {
  const control = $(selector);
  assert.ok(Boolean(control), `${selector} is not on the page`);
  control.click();
  await settle();
}

/** The language's own "a, b and c", as `formatList` reads it with no world language. */
const andList = (items) =>
  new Intl.ListFormat(undefined, { style: 'long', type: 'conjunction' }).format(items);
const usageOf = (tierId) =>
  $(`[data-routed-tiers] [data-tier-row="${tierId}"] [data-tier-usage]`)?.textContent.trim();
const LANDING = '[data-iterative-check-landing] button[aria-haspopup="listbox"]';
const sectionIds = () =>
  [...target.querySelectorAll('[data-checks-section-button]')].map(
    (button) => button.dataset.checksSectionButton
  );

const ON_REGIONS = ['callout', 'sections', 'difficulty', 'panel', 'activation', 'help'];
const OFF_REGIONS = ['sections', 'panel', 'off', 'activation', 'help'];
const PLAIN_REGIONS = ['sections', 'panel', 'activation', 'help'];
/** The regions each screen draws; every other region is absent. */
const PRESENT = Object.freeze({
  'routed:roll': ['callout', 'sections', 'tiers', 'difficulty', 'panel', 'activation', 'help'],
  'routed:outcomes': ['sections', 'bands', 'panel', 'activation', 'help'],
  'routed:triggers': PLAIN_REGIONS,
  'routed:modifiers': PLAIN_REGIONS,
  'simple:roll': ON_REGIONS,
  'simple:on-failure': PLAIN_REGIONS,
  'progressive:roll': ['callout', 'sections', 'panel', 'help'],
  'progressive:outcomes': ['sections', 'panel', 'help'],
  'salvageOn:roll': ON_REGIONS,
  'gatheringOn:roll': ON_REGIONS,
  'simpleOff:roll': OFF_REGIONS,
  'ingredientsOff:roll': OFF_REGIONS,
  'alchemyOff:roll': ['sections', 'panel', 'off', 'help'],
  'salvageOff:roll': OFF_REGIONS,
  'gatheringOff:roll': OFF_REGIONS,
});

const ROLL_ROLES = { tablist: 1, tab: 5, radiogroup: 4, group: 2, spinbutton: 1 };
const OFF_ROLES = { tablist: 1, tab: 1 };
const ROLES = Object.freeze({
  'routed:roll': { ...ROLL_ROLES, list: 1, img: 1 },
  'routed:outcomes': {
    tablist: 1,
    tab: 5,
    combobox: 1,
    group: 1,
    slider: 2,
    list: 1,
    listitem: 3,
    spinbutton: 3,
    radiogroup: 3,
    img: 1,
  },
  'routed:triggers': { tablist: 1, tab: 5, img: 1 },
  'routed:modifiers': { tablist: 1, tab: 5, note: 1, img: 1 },
  'simple:roll': ROLL_ROLES,
  'simple:on-failure': { tablist: 1, tab: 5 },
  'progressive:roll': { ...ROLL_ROLES, radiogroup: 3 },
  'progressive:outcomes': { tablist: 1, tab: 5 },
  'salvageOn:roll': ROLL_ROLES,
  'gatheringOn:roll': ROLL_ROLES,
  'simpleOff:roll': OFF_ROLES,
  'ingredientsOff:roll': OFF_ROLES,
  'alchemyOff:roll': OFF_ROLES,
  'salvageOff:roll': OFF_ROLES,
  'gatheringOff:roll': OFF_ROLES,
});

const EDITORS = Object.freeze([
  'data-crafting-check-editor',
  'data-simple-check-editor',
  'data-progressive-check-editor',
  'data-check-triggers',
  'data-crafting-modifier-catalogue',
  'data-failure-result-policy',
  'data-award-mode',
  'data-outcome-band-strip',
  'data-preview-against',
  'data-check-prompt-options',
]);
/** The panel editors each screen draws; every other editor is absent. */
const EDITORS_DRAWN = Object.freeze({
  'routed:roll': ['data-crafting-check-editor', 'data-check-prompt-options'],
  'routed:outcomes': [
    'data-crafting-check-editor',
    'data-outcome-band-strip',
    'data-preview-against',
  ],
  'routed:triggers': ['data-crafting-check-editor', 'data-check-triggers'],
  'routed:modifiers': ['data-crafting-check-editor', 'data-crafting-modifier-catalogue'],
  'simple:roll': ['data-simple-check-editor', 'data-check-prompt-options'],
  'simple:on-failure': ['data-simple-check-editor', 'data-failure-result-policy'],
  'progressive:roll': ['data-progressive-check-editor', 'data-check-prompt-options'],
  'progressive:outcomes': ['data-progressive-check-editor', 'data-award-mode'],
  'salvageOn:roll': ['data-simple-check-editor', 'data-check-prompt-options'],
  'gatheringOn:roll': ['data-crafting-check-editor', 'data-check-prompt-options'],
  'simpleOff:roll': [],
  'ingredientsOff:roll': [],
  'alchemyOff:roll': [],
  'salvageOff:roll': [],
  'gatheringOff:roll': [],
});

const ON_SCREENS = Object.keys(PRESENT).filter((key) => !PRESENT[key].includes('off'));
const OFF_SCREENS = Object.keys(PRESENT).filter((key) => PRESENT[key].includes('off'));
const activityOf = (key) => /^(salvage|gathering)/.exec(key)?.[1] ?? 'crafting';

/** Mounts each listed screen once and hands every listed `<screen>:<section>` to `check`. */
async function visit(keys, check) {
  for (const [name, { props, sections }] of Object.entries(NON_ITERATIVE)) {
    const wanted = sections.filter((section) => keys.includes(`${name}:${section}`));
    if (wanted.length === 0) continue;
    await mountView({ activity: 'crafting', ...props });
    for (const section of sections) {
      if (section !== 'roll') await openSection(section);
      if (wanted.includes(section)) await check(`${name}:${section}`, section);
    }
    unmountView();
  }
}

/** The region nodes no other region holds. */
function regionRoots() {
  const nodes = [...new Set(Object.values(REGIONS).map($).filter(Boolean))];
  return nodes.filter((node) => nodes.every((other) => other === node || !other.contains(node)));
}

function roleCounts(roots) {
  const counts = {};
  for (const root of roots) {
    for (const node of [root, ...root.querySelectorAll('[role]')]) {
      const role = node.getAttribute('role');
      if (role) counts[role] = (counts[role] ?? 0) + 1;
    }
  }
  return counts;
}

const ITERATIVE_COPY = /session|Landing Outcome|The crafting check is off/i;
function assertNoIterativeLeak(root, label) {
  for (const node of root.querySelectorAll('*')) {
    for (const { name } of node.attributes) {
      assert.ok(!name.startsWith('data-iterative-'), `${label} draws ${name}`);
    }
  }
  assert.ok(!root.querySelector('[data-tier-usage]'), `${label} draws a tier usage`);
  assert.doesNotMatch(root.textContent, ITERATIVE_COPY, `${label} draws iterative copy`);
}

const text = (node) => node?.textContent.trim();
const attr = (name) => (node) => node.getAttribute(name);
const attrs = (scope, selector, name) => [...scope.querySelectorAll(selector)].map(attr(name));
/** Every id in `node`'s `name` list, found inside `scope`. */
function referenced(node, name, scope = target) {
  const ids = node.getAttribute(name)?.split(/\s+/).filter(Boolean) ?? [];
  assert.ok(ids.length > 0, `${name} names an id`);
  return ids.map((id) => {
    const found = scope.querySelector(`[id="${id}"]`);
    assert.ok(Boolean(found), `${name} "${id}" resolves`);
    return found;
  });
}
const checkedRadios = (scope) =>
  [...scope.querySelectorAll('input[type="radio"]')]
    .filter((radio) => radio.checked)
    .map((radio) => [radio.name.replace(/^c\d+-/, ''), radio.value]);
const assertAriaHidden = (node, label) =>
  assert.ok(Boolean(node.closest('[aria-hidden="true"]')), `${label} is aria-hidden`);

const ROUTED_FACTS = [
  ['check', 'Required'],
  ['outcomes', '3 tiers'],
  ['results', 'Bound to tiers'],
];
const SIMPLE_FACTS = [
  ['check', 'Optional'],
  ['outcomes', 'Pass or fail'],
  ['results', 'One result set'],
];
const CALLOUTS = Object.freeze({
  'routed:roll': ['crafting:routedByCheck', 'Routed by check', ROUTED_FACTS],
  'simple:roll': ['crafting:simple', 'Simple', SIMPLE_FACTS],
  'progressive:roll': [
    'crafting:progressive',
    'Progressive',
    [
      ['check', 'Required'],
      ['outcomes', 'An ordered list'],
      ['results', 'Spent down the list'],
    ],
  ],
  'salvageOn:roll': ['salvage:simple', 'Simple', SIMPLE_FACTS],
  'gatheringOn:roll': ['gathering:routed', 'Routed by check', ROUTED_FACTS],
});

const SECTIONS = Object.freeze([
  ['roll', 'The roll'],
  ['outcomes', 'Outcomes'],
  ['triggers', 'Triggers'],
  ['modifiers', 'Modifiers'],
  ['on-failure', 'On failure'],
]);
const COUNTS_OUTCOMES = /^(routed|gatheringOn):/;

const option = (value, title, description) => ({ value, title, description });
const TARGET_FIELDSET = [
  'What the roll is measured against',
  [
    option(
      'fixed',
      'Fixed difficulty',
      'The same number for every character, set here and per recipe tier.'
    ),
    option(
      'attribute',
      'Character value',
      'Read from the crafting character. Difficulty adjusts it rather than replacing it.'
    ),
  ],
];
const dcModeFieldset = (subject) => [
  'How the number is set',
  [
    option(
      'static',
      'Static',
      `A fixed DC for every ${subject}, with optional named difficulty tiers.`
    ),
    option(
      'dynamic',
      'Dynamic',
      `A macro computes the DC from the ingredients, the ${subject} and the actor.`
    ),
  ],
];
const DIFFICULTY = Object.freeze({
  'routed:roll': [TARGET_FIELDSET, dcModeFieldset('recipe')],
  'simple:roll': [TARGET_FIELDSET, dcModeFieldset('recipe')],
  'salvageOn:roll': [TARGET_FIELDSET],
  'gatheringOn:roll': [TARGET_FIELDSET, dcModeFieldset('gathering task')],
});

const ROLL_TOGGLES = [
  ['Offer a situational bonus', 'true'],
  ['Also offer disadvantage', 'true'],
];
const AXES = [
  ['check-evaluation-product', 'sum'],
  ['check-evaluation-direction', 'over'],
  ['advantage-mode', 'keep'],
];
const AXIS_GROUPS = ['What the roll produces', 'Which way is better', 'Advantage and disadvantage'];
const DIFFICULTY_CHECKED = [
  ['check-target-source', 'fixed'],
  ['check-dc-mode', 'static'],
  ['check-threshold-mode', 'meet'],
];
const ROLL_PANEL = {
  groups: [...AXIS_GROUPS, 'Comparison'],
  legends: [TARGET_FIELDSET[0], 'How the number is set'],
  toggles: ROLL_TOGGLES,
  checked: [...AXES, ...DIFFICULTY_CHECKED],
};
/** Each drawn panel's radiogroup names, fieldset legends, toggles and checked radios. */
const PANELS = Object.freeze({
  'routed:roll': ROLL_PANEL,
  'routed:outcomes': {
    groups: ['Success', 'Success', 'Success'],
    legends: ['Check type'],
    toggles: [],
    checked: [
      ['crafting-check-type', 'relative'],
      ['outcome-success-failure', 'failure'],
      ['outcome-success-success', 'success'],
      ['outcome-success-great', 'success'],
    ],
  },
  'routed:triggers': { groups: [], legends: [], toggles: [], checked: [] },
  'routed:modifiers': {
    groups: [],
    legends: ['How they combine'],
    toggles: [],
    checked: [['check-modifier-policy-crafting', 'addAll']],
  },
  'simple:roll': ROLL_PANEL,
  'simple:on-failure': {
    groups: [],
    legends: ['Produce a result on a failed check'],
    toggles: [
      ['Consume ingredients on a failed check', 'true'],
      ['Break tools on a failed check', 'false'],
    ],
    checked: [['checks-crafting-failure-result-policy', 'perRecord']],
  },
  'progressive:roll': { groups: AXIS_GROUPS, legends: [], toggles: ROLL_TOGGLES, checked: AXES },
  'progressive:outcomes': {
    groups: [],
    legends: ['Award mode'],
    toggles: [],
    checked: [['crafting-progressive-award-mode', 'equal']],
  },
  'salvageOn:roll': {
    ...ROLL_PANEL,
    legends: [TARGET_FIELDSET[0]],
    checked: [...AXES, ['check-target-source', 'fixed'], ['check-threshold-mode', 'meet']],
  },
  'gatheringOn:roll': ROLL_PANEL,
});

const ATTEMPT_FORMULA =
  'Rolled once per attempt. Modifiers from the Modifiers tab are applied by the check; they never appear in the formula.';
const FORMULA_DESCRIPTIONS = Object.freeze({
  'routed:roll': ATTEMPT_FORMULA,
  'simple:roll': ATTEMPT_FORMULA,
  'progressive:roll':
    'Resolves to a numeric value, not a pass or fail. Modifiers from the Modifiers tab are applied by the check; they never appear in the formula.',
  'salvageOn:roll': ATTEMPT_FORMULA,
  'gatheringOn:roll': ATTEMPT_FORMULA,
});

const ROLL_LEDE =
  'How this system turns an attempt into a result — the formula that is rolled and the difficulty it is measured against. Any modifier set on the Modifiers section is added to this roll automatically; it does not appear in the formula.';
const PANE_LEDES = Object.freeze({
  'routed:roll': ROLL_LEDE,
  'routed:outcomes':
    'What each result of the roll produces. A record binds its result sets to the tiers set here.',
  'routed:triggers':
    'Conditions that override what the roll would otherwise produce. Each one watches a die group, the roll total or the applied modifier.',
  'routed:modifiers':
    'Named character values that are added to the roll automatically, whenever the crafter has them. Nothing needs to be written into the formula.',
  'simple:roll': ROLL_LEDE,
  'simple:on-failure': 'What a failed check costs the character.',
  'progressive:roll': ROLL_LEDE,
  'progressive:outcomes': 'How the rolled value is spent down an ordered list of results.',
  'salvageOn:roll': ROLL_LEDE,
  'gatheringOn:roll': ROLL_LEDE,
});

const LOCKED = /^routed:/;
const TOGGLED_ON = ['simple:roll', 'simple:on-failure', 'salvageOn:roll', 'gatheringOn:roll'];
const TOGGLED_OFF = [
  'simpleOff:roll',
  'ingredientsOff:roll',
  'salvageOff:roll',
  'gatheringOff:roll',
];
const SIMPLE_OFF_HEADING = 'This activity needs no check';
const SIMPLE_OFF_BODY =
  'This system can roll a check here, but it is switched off. Every attempt that meets its requirements succeeds outright — no formula, no DC, no failure policy.';
const DOCS = 'https://mistersilver-uk.github.io/fabricate';
const STEPPER = ['FABRICATE.Common.Stepper.Decrease', 'FABRICATE.Common.Stepper.Increase'];
const stepperNames = (input) =>
  [
    input.parentElement.querySelector('[data-stepper-decrement]'),
    input.parentElement.querySelector('[data-stepper-increment]'),
  ].map(attr('aria-label'));
const toggles = (scope) =>
  [...scope.querySelectorAll('button[aria-pressed]')].map((toggle) => [
    toggle.getAttribute('aria-label'),
    toggle.getAttribute('aria-pressed'),
  ]);
/** Each radio card's value, and its title and description read through its own aria links. */
function radioCards(fieldset) {
  return [...fieldset.querySelectorAll('input[type="radio"]')].map((radio) => {
    const card = radio.closest('label');
    const [title] = referenced(radio, 'aria-labelledby', card);
    const [description] = referenced(radio, 'aria-describedby', card);
    return option(radio.value, text(title), text(description));
  });
}
const fieldsets = (scope) =>
  [...scope.querySelectorAll('fieldset')].map((fieldset) => [
    text(fieldset.querySelector('legend')),
    radioCards(fieldset),
  ]);
/** A deep copy of `node` with every text node emptied: its shape and attributes alone. */
function withoutText(node) {
  const copy = node.cloneNode(true);
  const empty = (parent) => {
    for (const child of parent.childNodes) {
      if (child.nodeType === 3) child.textContent = '';
      else empty(child);
    }
  };
  empty(copy);
  return copy;
}
const offCopy = (pane) => [
  text(pane.querySelector('h3')),
  text(pane.querySelector(':scope h3 + p')),
];

describe('Checks › Crafting, iterative (issue 3087)', () => {
  before(async () => {
    View = await managerComponent(VIEW);
    ({ createChecksRouteModel } = await managerModule(MODEL));
  });

  afterEach(async () => {
    unmountView();
    await new Promise((resolve) => setImmediate(resolve));
  });

  after(disposeManagerSuite);

  it('draws each routed, simple and progressive screen and off pane with its regions, roles and editors, and none of the iterative branch', async () => {
    const seen = [];
    await visit(Object.keys(PRESENT), (key) => {
      seen.push(key);
      const drawn = Object.keys(REGIONS).filter((name) => $(REGIONS[name]));
      assert.deepEqual(drawn, PRESENT[key], `${key} regions`);
      assertNoIterativeLeak(target, key);
      const roots = regionRoots();
      assert.deepEqual(roleCounts(roots), ROLES[key], `${key} roles`);
      const editors = EDITORS.filter((hook) =>
        roots.some((root) => root.matches(`[${hook}]`) || root.querySelector(`[${hook}]`))
      );
      assert.deepEqual(editors, EDITORS_DRAWN[key], `${key} editors`);
    });
    assert.deepEqual(seen, Object.keys(PRESENT), 'every screen is visited');
  });

  it('names each mode in its callout, with its facts and silent icons', async () => {
    await visit(Object.keys(CALLOUTS), (key) => {
      const [mode, title, facts] = CALLOUTS[key];
      const callout = $(REGIONS.callout);
      assert.equal(callout.dataset.checksModeCallout, mode);
      assert.equal(text(callout.querySelector('[data-checks-mode-callout-title]')), title, key);
      const drawnFacts = [...callout.querySelectorAll('[data-checks-mode-fact]')].map((fact) => [
        fact.dataset.checksModeFact,
        text(fact.querySelector('b')),
      ]);
      assert.deepEqual(drawnFacts, facts, key);
      for (const icon of callout.querySelectorAll('i')) assertAriaHidden(icon, `${key} icon`);
    });
  });

  it('strips the sections as tabs in each screen’s order, the open one selected and roving', async () => {
    await visit(Object.keys(PRESENT), (key, section) => {
      const strip = $(REGIONS.sections);
      assert.equal(strip.getAttribute('role'), 'tablist');
      assert.equal(strip.getAttribute('aria-label'), 'Checks sections');
      const order = OFF_SCREENS.includes(key) ? SECTIONS.slice(0, 1) : SECTIONS;
      const tabs = [...strip.querySelectorAll('[data-checks-section-button]')];
      assert.deepEqual(
        tabs.map((tab) => [tab.dataset.checksSectionButton, text(tab.querySelector('span'))]),
        order,
        key
      );
      for (const tab of tabs) {
        const id = tab.dataset.checksSectionButton;
        const open = id === section;
        assert.equal(tab.getAttribute('role'), 'tab');
        assert.equal(tab.id, `checks-section-${id}`);
        assert.equal(tab.getAttribute('aria-selected'), String(open), `${key} ${id}`);
        assert.equal(tab.getAttribute('aria-controls'), open ? `checks-panel-${id}` : null);
        assert.equal(tab.getAttribute('tabindex'), open ? '0' : '-1', `${key} ${id} roves`);
      }
      const panel = $(`[id="checks-panel-${section}"]`);
      assert.equal(panel?.getAttribute('role'), 'tabpanel', `${key} panel`);
      assert.equal(panel.getAttribute('aria-labelledby'), `checks-section-${section}`);
      const outcomes = strip.querySelector('[data-checks-section-button="outcomes"]');
      const counted = COUNTS_OUTCOMES.test(key);
      assert.equal(
        outcomes?.getAttribute('aria-label') ?? null,
        counted ? 'Outcomes, 3 outcomes' : null
      );
      assert.equal(
        text(strip.querySelector('[data-checks-section-count="outcomes"]')),
        counted ? '3' : undefined
      );
    });
  });

  it('lists the recipe difficulty tiers as named, stepped and reorderable rows', async () => {
    await visit(['routed:roll'], () => {
      const tiers = $(REGIONS.tiers);
      assert.equal(text(tiers.querySelector('h3')), 'Recipe difficulty tiers');
      assert.equal(
        text(tiers.querySelector(':scope h3 + p')),
        'A recipe picks one of these; its DC anchors the outcome bands on the Outcomes section.'
      );
      const list = tiers.querySelector('[role="list"]');
      assert.equal(list.getAttribute('aria-label'), 'Recipe difficulty tiers');
      const rows = [...list.querySelectorAll('[data-tier-row]')];
      assert.deepEqual(
        rows.map((row) => [
          row.dataset.tierRow,
          text(row.querySelector('[data-sortable-ordinal]')),
        ]),
        [
          ['delicate', '1'],
          ['rough', '2'],
        ]
      );
      for (const [index, row] of rows.entries()) {
        const tier = ['Delicate', 'Rough'][index];
        assert.equal(row.querySelector('[data-tier-name]').getAttribute('aria-label'), 'Name');
        const dc = row.querySelector('[data-tier-dc]');
        assert.equal(dc.getAttribute('aria-label'), 'DC');
        assert.equal(dc.type, 'number');
        assert.equal(dc.getAttribute('min'), '0', 'a tier DC never steps below zero');
        assert.deepEqual(stepperNames(dc), STEPPER);
        const unit = [...row.querySelectorAll('span')].find((span) => text(span) === 'DC');
        assert.equal(unit.getAttribute('aria-hidden'), 'true', 'the DC unit is silent');
        assert.equal(
          row.querySelector('[data-sortable-grip]').getAttribute('aria-label'),
          `Reorder ${tier} — use the up and down arrow keys`
        );
        const up = row.querySelector('[data-sortable-move="up"]');
        const down = row.querySelector('[data-sortable-move="down"]');
        assert.equal(up.getAttribute('aria-label'), `Move ${tier} up`);
        assert.equal(down.getAttribute('aria-label'), `Move ${tier} down`);
        assert.equal(
          row.querySelector('[data-remove-tier]').getAttribute('aria-label'),
          `Remove ${tier}`
        );
        assert.equal(up.disabled, index === 0, `${tier} up`);
        assert.equal(down.disabled, index === rows.length - 1, `${tier} down`);
      }
      assert.equal(text(tiers.querySelector('[data-add-tier]')), 'Add difficulty tier');
      assert.ok(Boolean(tiers.querySelector('[aria-live="polite"]')), 'a polite status');
    });
  });

  it('sets the difficulty in radio-card fieldsets, a Base DC stepper and a Comparison radiogroup', async () => {
    await visit(Object.keys(DIFFICULTY), (key) => {
      const card = $(REGIONS.difficulty);
      assert.equal(text(card.querySelector('h3')), 'Difficulty');
      assert.equal(
        text(card.querySelector(':scope h3 + p')),
        'The number the roll is measured against, and where that number comes from.'
      );
      assert.deepEqual(fieldsets(card), DIFFICULTY[key], key);
      const checked = checkedRadios(card).map(([, value]) => value);
      assert.deepEqual(checked, [...DIFFICULTY[key].map(([, [first]]) => first.value), 'meet']);
      const base = card.querySelector('[data-check-dc]');
      assert.equal(base.getAttribute('aria-label'), 'Base DC');
      assert.equal(base.type, 'number');
      assert.equal(base.getAttribute('min'), '0', 'the Base DC never steps below zero');
      assert.deepEqual(stepperNames(base), STEPPER);
      const comparison = card.querySelector('[role="radiogroup"][aria-label="Comparison"]');
      assert.deepEqual(
        [...comparison.querySelectorAll('label')].map((label) => [
          label.querySelector('input').value,
          text(label),
        ]),
        [
          ['meet', 'Meet or exceed'],
          ['exceed', 'Strictly exceed'],
        ]
      );
    });
  });

  it('draws the outcome bands as a previewed strip of two sliders over a list of tiers', async () => {
    await visit(['routed:outcomes'], () => {
      const bands = $(REGIONS.bands);
      assert.equal(text(bands.querySelector('h3')), 'Outcome bands');
      assert.equal(
        text(bands.querySelector(':scope h3 + p')),
        'Transition points between the tiers below. Anything under the first band or over the last clamps into the end band.'
      );
      const preview = bands.querySelector(':scope [data-preview-against] [role="combobox"]');
      assert.equal(preview.getAttribute('aria-haspopup'), 'listbox');
      assert.equal(preview.getAttribute('aria-expanded'), 'false');
      assert.deepEqual(referenced(preview, 'aria-labelledby').map(text), ['Preview against']);
      assert.equal(text(preview), 'Default · DC 12');
      const strip = bands.querySelector('[data-band-strip-track]');
      assert.equal(strip.getAttribute('role'), 'group');
      assert.equal(strip.getAttribute('aria-label'), 'Outcome bands — Default');
      assert.deepEqual(
        [...strip.querySelectorAll('[data-band-strip-band]')].map((band) => [
          band.dataset.bandStripBand,
          text(band),
        ]),
        [
          ['failure', 'Failure'],
          ['success', 'Success'],
          ['great', 'Great Success'],
        ]
      );
      const SLIDER = [
        'aria-label',
        'aria-valuenow',
        'aria-valuemin',
        'aria-valuemax',
        'aria-valuetext',
      ];
      const sliders = [...bands.querySelectorAll('[role="slider"]')];
      assert.deepEqual(
        sliders.map((slider) => SLIDER.map((name) => slider.getAttribute(name))),
        [
          [
            'Threshold between Failure and Success',
            '12',
            '-86',
            '21',
            '12 — DC +0 against Default',
          ],
          [
            'Threshold between Success and Great Success',
            '22',
            '13',
            '31',
            '22 — DC +10 against Default',
          ],
        ]
      );
      for (const slider of sliders) {
        assert.equal(slider.getAttribute('tabindex'), '0');
        assert.equal(slider.getAttribute('aria-orientation'), 'horizontal');
        assertAriaHidden(slider.querySelector('.fab-band-strip-grip'), 'the grip');
      }
      assertAriaHidden(bands.querySelector('.fab-band-strip-ticks'), 'the ticks');
      assert.equal(
        text(bands.querySelector('[data-outcome-band-strip-hint]')),
        'Drag or arrow-key a band edge to move its threshold, or type the numbers below. The numbers are the authority.'
      );
      const list = bands.querySelector('[role="list"]');
      assert.equal(list.getAttribute('aria-label'), 'Outcome tiers');
      const rows = [...list.querySelectorAll('[role="listitem"]')];
      const drawn = rows.map((row) => {
        const dc = row.querySelector('[role="spinbutton"]');
        const success = row.querySelector('[role="radiogroup"]');
        assert.equal(row.querySelector('[data-outcome-name]').getAttribute('aria-label'), 'Name');
        assert.deepEqual(stepperNames(dc), STEPPER);
        assert.equal(success.getAttribute('aria-label'), 'Success');
        assert.ok(Boolean(row.querySelector('[data-remove-outcome]')), 'a remove button');
        assertAriaHidden(row.querySelector('[data-outcome-swatch]'), 'the swatch');
        return [
          row.dataset.outcomeRow,
          dc.getAttribute('aria-label'),
          dc.getAttribute('aria-valuenow'),
          dc.getAttribute('aria-valuetext'),
          checkedRadios(success).map(([, value]) => value),
        ];
      });
      assert.deepEqual(drawn, [
        ['failure', 'DC ±', '-99', '−99', ['failure']],
        ['success', 'DC ±', '0', '0', ['success']],
        ['great', 'DC ±', '10', '+10', ['success']],
      ]);
    });
  });

  it('labels every panel control: legends, radio cards, radiogroups, toggles, steppers and icons', async () => {
    await visit(ON_SCREENS, (key, section) => {
      const panel = $(REGIONS.panel);
      const { checksPanel, checksEvaluationProduct, checksEvaluationDirection } = panel.dataset;
      const { checksTargetSource, checksAdjustmentKind } = panel.dataset;
      assert.deepEqual(
        [
          checksPanel,
          checksEvaluationProduct,
          checksEvaluationDirection,
          checksTargetSource,
          checksAdjustmentKind,
        ],
        [activityOf(key), 'sum', 'over', 'fixed', 'add']
      );
      const expected = PANELS[key];
      assert.deepEqual(
        fieldsets(panel).map(([legend]) => legend),
        expected.legends,
        key
      );
      assert.deepEqual(attrs(panel, '[role="radiogroup"]', 'aria-label'), expected.groups, key);
      assert.deepEqual(toggles(panel), expected.toggles, key);
      assert.deepEqual(checkedRadios(panel), expected.checked, key);
      for (const toggle of panel.querySelectorAll('[aria-pressed]')) {
        assert.equal(toggle.tagName, 'BUTTON');
        assert.ok(
          toggle.parentElement.textContent.includes(toggle.getAttribute('aria-label')),
          `${key}: the toggle is named for its setting`
        );
      }
      for (const input of panel.querySelectorAll('[data-stepper-input]')) {
        assert.ok(input.getAttribute('aria-label'), `${key}: a stepper is named`);
        if (input.getAttribute('role') !== 'spinbutton') {
          assert.equal(input.type, 'number', `${key}: ${input.getAttribute('aria-label')}`);
          continue;
        }
        assert.ok(
          input.hasAttribute('aria-valuenow'),
          `${key}: ${input.getAttribute('aria-label')}`
        );
        assert.ok(
          input.hasAttribute('aria-valuetext'),
          `${key}: ${input.getAttribute('aria-label')}`
        );
      }
      for (const icon of panel.querySelectorAll('i')) assertAriaHidden(icon, `${key} icon`);
      assert.equal(text($(`[data-checks-pane-head="${section}"] p`)), PANE_LEDES[key], key);
    });
  });

  it('draws the roll’s formula, its axes, its terms and the roll prompt’s options', async () => {
    await visit(Object.keys(FORMULA_DESCRIPTIONS), (key) => {
      const panel = $(REGIONS.panel);
      const card = panel.querySelector('[data-roll-formula-card]');
      assert.equal(text(card.querySelector('h3')), 'Formula');
      assert.equal(text(card.querySelector(':scope h3 + p')), FORMULA_DESCRIPTIONS[key], key);
      const formula = panel.querySelector('[data-check-roll-formula]');
      assert.equal(formula.getAttribute('aria-label'), 'Formula');
      const [average] = referenced(formula, 'aria-describedby');
      assert.ok(average.hasAttribute('data-check-formula-average'), 'it reads the average');
      assert.equal(
        panel.querySelector('[data-check-product]').getAttribute('aria-label'),
        'What the roll produces'
      );
      assert.equal(
        panel.querySelector('[data-check-direction]').getAttribute('aria-label'),
        'Which way is better'
      );
      assert.ok(
        Boolean(panel.querySelector('[role="group"][aria-label="Add a term to this formula"]'))
      );
      const prompt = panel.querySelector('[data-check-prompt-options]');
      assert.equal(prompt.getAttribute('role'), 'group');
      assert.deepEqual(referenced(prompt, 'aria-labelledby').map(text), ['In the roll prompt']);
      assert.equal(
        prompt.querySelector('[data-check-advantage-mode]').getAttribute('aria-label'),
        'Advantage and disadvantage'
      );
      const dice = prompt.querySelector('[role="spinbutton"]');
      assert.deepEqual(
        ['aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map(
          (name) => dice.getAttribute(name)
        ),
        ['Dice rolled for d20', '1', '4', '1', '2d20']
      );
      assert.deepEqual(stepperNames(dice), [
        'Decrease dice rolled with advantage',
        'Increase dice rolled with advantage',
      ]);
      assert.equal(dice.parentElement.querySelector('[data-stepper-decrement]').disabled, true);
      assert.equal(dice.parentElement.querySelector('[data-stepper-increment]').disabled, false);
      assert.deepEqual(toggles(prompt), ROLL_TOGGLES);
    });
  });

  it('offers the check types, the modifier policies, the failure policies and the trigger route', async () => {
    const cards = (scope) =>
      fieldsets(scope).flatMap(([, options]) => options.map(({ value }) => value));
    const SECTION_CHECKS = {
      'routed:outcomes': (panel) => {
        const types = cards(panel.querySelector('[data-check-type-card]'));
        assert.deepEqual(types, ['relative', 'fixed']);
      },
      'routed:modifiers': (panel) => {
        assert.deepEqual(cards(panel), ['addAll', 'highest', 'bySubject', 'playerPicks']);
        assert.equal(
          text(panel.querySelector('[role="note"]')),
          'These are defined once for the whole world, in system settings — this check only decides which of them apply and how.'
        );
      },
      'simple:on-failure': (panel) => {
        assert.deepEqual(cards(panel), ['never', 'perRecord', 'always']);
        const [, breakTools] = panel.querySelectorAll('button[aria-pressed]');
        assert.deepEqual(referenced(breakTools, 'aria-describedby').map(text), [
          'Required tools break when the crafting check fails. Off by default.',
        ]);
      },
      'routed:triggers': (panel) => {
        const route = panel.querySelector('[data-check-triggers]');
        assert.equal(route.getAttribute('tabindex'), '-1');
        assert.equal(route.dataset.validationTarget, 'checks-triggers');
      },
    };
    await visit(Object.keys(SECTION_CHECKS), (key) => SECTION_CHECKS[key]($(REGIONS.panel)));
  });

  it('collapses an off check to the shared off pane, with its copy and a turn-on button', async () => {
    await visit(OFF_SCREENS, (key) => {
      const off = $(REGIONS.off);
      assert.ok(!off.hasAttribute('data-iterative-check-off'), key);
      assert.equal(off.dataset.checksPanel, activityOf(key));
      assert.equal(text(off.querySelector('h3')), SIMPLE_OFF_HEADING);
      assert.equal(text(off.querySelector(':scope h3 + p')), SIMPLE_OFF_BODY);
      const turnOn = off.querySelector('[data-checks-turn-on]');
      assert.equal(turnOn.tagName, 'BUTTON', `${key} offers to turn the check on`);
      assert.equal(turnOn.getAttribute('type'), 'button');
      assert.equal(text(turnOn), 'Turn this check on');
      assertAriaHidden(turnOn.querySelector('i'), 'the power icon');
      assertAriaHidden(off.querySelector(':scope [data-checks-off-empty] i'), 'the dice icon');
    });
  });

  it('locks the check on where the mode requires it, and offers a pressed toggle elsewhere', async () => {
    await visit(
      Object.keys(PRESENT).filter((key) => PRESENT[key].includes('activation')),
      (key) => {
        const card = $(REGIONS.activation);
        assert.equal(card.dataset.checksActive, activityOf(key));
        if (LOCKED.test(key)) {
          const lock = card.querySelector('[data-checks-active-locked="on"]');
          assert.equal(lock.getAttribute('role'), 'img');
          assert.equal(
            lock.getAttribute('aria-label'),
            'Check is on — locked by the resolution mode'
          );
          assert.equal(
            text(card.querySelector('[data-checks-active-required]')),
            'The current resolution mode requires this check, so it cannot be turned off here.'
          );
          assertAriaHidden(lock.querySelector('i'), 'the lock');
          assertAriaHidden(lock.querySelector('.manager-status-toggle-track'), 'the track');
          assert.ok(!card.querySelector('[data-checks-active-toggle]'), key);
          return;
        }
        const on = TOGGLED_ON.includes(key);
        assert.ok(on || TOGGLED_OFF.includes(key), key);
        const toggle = card.querySelector('[data-checks-active-toggle]');
        assert.equal(toggle.tagName, 'BUTTON');
        assert.equal(toggle.getAttribute('aria-pressed'), String(on), key);
        assert.equal(text(toggle), on ? 'Check is on' : 'Check is off');
        assert.equal(
          text(card.querySelector('p')),
          'Turn this check on to require a roll for the activity, or off to resolve it without one.'
        );
      }
    );
  });

  it('links each activity’s checks documentation and the quickstart in a new tab', async () => {
    await visit(Object.keys(PRESENT), (key) => {
      const links = [...$(REGIONS.help).querySelectorAll('a')].map((link) => [
        link.getAttribute('href'),
        link.getAttribute('target'),
        link.getAttribute('rel'),
        text(link),
      ]);
      assert.deepEqual(links, [
        [`${DOCS}/checks/${activityOf(key)}`, '_blank', 'noreferrer', 'Documentation'],
        [`${DOCS}/help/quickstart`, '_blank', 'noreferrer', 'Quickstart'],
      ]);
    });
  });

  it('keeps a routed check’s attempt words and its result-set readout', async () => {
    installFixedFaceRoll(15);
    try {
      await mountView({ activity: 'crafting', ...NON_ITERATIVE.routed.props });
      assert.match(
        $('[data-checks-pane-head="roll"] .manager-checks-pane-lead').textContent,
        /^How this system turns an attempt into a result — /
      );
      assert.match(
        $('[data-roll-formula-card] .manager-checks-card-description').textContent,
        /^Rolled once per attempt./
      );
      assert.equal(
        $('[data-checks-simulator-state="pre-roll"]').textContent.trim(),
        'Roll a test check to see exactly which outcome a recipe lands on and what it costs the character.'
      );
      await press('[data-checks-simulator-roll]');
      assert.equal(
        $('[data-checks-simulator-band-detail]').textContent.trim(),
        'Counts as a success · result set bound to this tier'
      );
      assert.deepEqual(
        [...target.querySelectorAll('[data-checks-simulator-fact]')].map(
          (row) => row.dataset.checksSimulatorFact
        ),
        ['result-group', 'ingredients']
      );
    } finally {
      delete globalThis.Roll;
    }
  });

  it('opens on the iterative callout, the action tiers and their usage, with no On failure', async () => {
    await open();
    assert.deepEqual(sectionIds(), ['roll', 'outcomes', 'triggers', 'modifiers']);
    assert.ok(!$('[data-checks-section-button="on-failure"]'), 'On failure is inert, so not drawn');
    assert.ok(
      Boolean(
        $(
          '[data-checks-sections] > [data-checks-section-button="modifiers"]:nth-child(4):last-child'
        )
      ),
      'the sections frame’s hook holds only once On failure is gone'
    );
    assert.match(
      $('[data-checks-pane-head="roll"] .manager-checks-pane-lead').textContent,
      /^How this system turns a session into a result — /
    );
    assert.equal(
      $('[data-roll-formula-card] .manager-checks-card-description').textContent.trim(),
      'Rolled once per session by any action that rolls the check.'
    );
    const facts = [...target.querySelectorAll('[data-checks-mode-fact]')].map((fact) => [
      fact.dataset.checksModeFact,
      fact.querySelector('b').textContent.trim(),
    ]);
    assert.deepEqual(facts, [
      ['check', 'Optional'],
      ['outcomes', '3 tiers'],
      ['difficulty', 'Per action'],
    ]);
    assert.match(
      $('[data-checks-mode-callout="crafting:iterative"]').textContent,
      /Actions that roll the check roll it once per session\. The outcome decides/
    );
    const tiers = $('[data-routed-tiers]');
    assert.equal(tiers.querySelector('h3').textContent.trim(), 'Action difficulty tiers');
    assert.match(tiers.textContent, /its DC replaces the base above\. A recipe can override/);
    const difficulty = $('[data-check-difficulty-card]').textContent;
    assert.match(
      difficulty,
      /Each action is measured against the base, or against the difficulty tier it picks\./
    );
    assert.match(difficulty, /A fixed DC for every action, with optional named difficulty tiers\./);
    assert.match(difficulty, /set here and per action tier\./);
    assert.equal(
      usageOf('delicate'),
      `Used by ${andList(['Stoke the forge', '1 recipe Check tier'])}`
    );
    assert.equal(usageOf('rough'), 'Used by 2 recipe overrides');
    assert.equal(usageOf('solo'), 'Used by 1 recipe Check tier', 'a Check tier alone uses a tier');
    const usage = $('[data-tier-row="delicate"] [data-tier-usage]');
    assert.equal(usage.getAttribute('title'), usageOf('delicate'), 'the truncated text is titled');
  });

  it('words its Outcomes lede and Fixed type for an action, not a routed record (issue 3096)', async () => {
    await open();
    await openSection('outcomes');
    const lede = $('[data-checks-pane-head="outcomes"] .manager-checks-pane-lead').textContent;
    assert.equal(
      lede.trim(),
      'What each result of the roll means. The outcome decides which of an action’s effects apply.'
    );
    assert.doesNotMatch(lede, /record|result sets/);
    const fixed = target.textContent.match(/Bands are absolute roll values[^.]*\.[^.]*\./)?.[0];
    assert.equal(
      fixed,
      'Bands are absolute roll values and never move — 13 to 17 is always Good. Actions carry no DC at all; the outcome decides which of their effects apply.'
    );
    assert.doesNotMatch(target.textContent, /route their result sets/);
  });

  it('keeps the routed Outcomes lede and Fixed type on their result-set words (issue 3096)', async () => {
    await mountView({ activity: 'crafting', ...NON_ITERATIVE.routed.props });
    await openSection('outcomes');
    assert.equal(
      $('[data-checks-pane-head="outcomes"] .manager-checks-pane-lead').textContent.trim(),
      'What each result of the roll produces. A record binds its result sets to the tiers set here.'
    );
    assert.match(
      target.textContent,
      /Recipes carry no DC at all; they only route their result sets to these tiers\./
    );
  });

  it('names all three uses of a tier, and a tier nothing names', async () => {
    await open({
      actions: [
        ...ACTIONS,
        action('anneal', 'Anneal', { check: 'roll', difficulty: { tierId: 'rough' } }),
      ],
      recipes: [...RECIPES, { id: 'nail', checkTierId: 'rough', iterative: {} }],
    });
    assert.equal(
      usageOf('rough'),
      `Used by ${andList(['Anneal', '2 recipe overrides', '1 recipe Check tier'])}`
    );
    await press('[data-routed-tiers] [data-add-tier]');
    const added = [...target.querySelectorAll(':scope [data-routed-tiers] [data-tier-row]')].at(-1);
    assert.equal(added.querySelector('[data-tier-usage]').textContent.trim(), 'Not used yet');
  });

  it('adds, renames, reorders and removes a tier in the draft, and saves it with the check', async () => {
    const { route, calls } = await open();
    await press('[data-routed-tiers] [data-add-tier]');
    const rows = () => [...target.querySelectorAll(':scope [data-routed-tiers] [data-tier-row]')];
    const name = rows().at(-1).querySelector('[data-tier-name]');
    name.value = 'Brutal';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    assert.equal(route.checkRoutedDraft.tiers.at(-1).name, 'Brutal');
    const moveUp = rows().at(-1).querySelector('[data-sortable-move="up"]');
    assert.ok(Boolean(moveUp), 'the row offers the shared rocker');
    moveUp.click();
    await settle();
    assert.deepEqual(
      route.checkRoutedDraft.tiers.map((tier) => tier.name),
      ['Delicate', 'Rough', 'Brutal', 'Solo']
    );
    await press('[data-tier-row="rough"] [data-remove-tier]');
    assert.deepEqual(
      route.checkRoutedDraft.tiers.map((tier) => tier.name),
      ['Delicate', 'Brutal', 'Solo']
    );
    assert.equal(route.checksDirty, true);
    assert.equal(calls.saves.length, 0, 'nothing is written before Save checks');
    assert.equal(await route.saveChecks(), true);
    assert.deepEqual(
      calls.saves.map(([name]) => name),
      ['saveCraftingCheckRouted']
    );
    assert.equal(calls.updates.length, 0, 'the library is not written for a tier edit');
  });

  it('stages the switch in the library, never craftingCheck.enabled, and saves it once', async () => {
    const { route, calls, live } = await open();
    assert.ok(!$('[data-checks-off]'));
    assert.match($('[data-checks-active]').textContent, /against their own difficulty\./);
    await press('[data-checks-active-toggle]');
    const off = $('[data-checks-panel="crafting"][data-checks-off][data-iterative-check-off]');
    assert.ok(Boolean(off), 'an off check collapses to the shared off pane');
    assert.match(off.textContent, /The crafting check is off/);
    assert.match(off.textContent, /Difficulty tiers and outcome tiers are kept/);
    assert.deepEqual(sectionIds(), ['roll'], 'and to one section');
    assert.match($('[data-checks-active]').textContent, /succeeds at the outcome below, with no/);
    assert.equal(route.checksDirty, true);
    await press('[data-checks-turn-on]');
    assert.ok(!$('[data-checks-off]'), 'the off pane turns the check back on');
    assert.equal(route.checksDirty, false, 'and off then on is no change at all');
    await press('[data-checks-active-toggle]');
    assert.equal(calls.updates.length, 0, 'the switch is staged');
    assert.equal(await route.saveChecks(), true);
    assert.equal(calls.updates.length, 1, 'Save writes the library once');
    assert.deepEqual(calls.updates[0].check, { enabled: false, landingOutcomeId: null });
    assert.deepEqual(calls.saves, [], 'and never the routed slot or craftingCheck.enabled');
    assert.equal(live.get('system').craftingCheck.enabled, true);
    assert.equal(route.checksDirty, false);
  });

  it('stages the Landing Outcome, disabled while on, and Discard restores both', async () => {
    const { route, calls } = await open();
    const trigger = () => $(LANDING);
    assert.equal(trigger().disabled, true, 'the landing is disabled while the check is on');
    assert.equal(selectTriggerText(target, LANDING), 'Success', 'the least demanding success');
    await press('[data-checks-active-toggle]');
    assert.equal(trigger().disabled, false);
    assert.deepEqual(selectOptionLabels(target, LANDING), ['Success', 'Great Success']);
    chooseSelectOption(target, LANDING, 'great');
    await settle();
    assert.equal(selectTriggerText(target, LANDING), 'Great Success');
    assert.equal(route.checkActivation.crafting.landing.value, 'great');
    assert.equal(calls.updates.length, 0, 'the landing is staged, not saved');
    route.discardChecksDrafts();
    await settle();
    assert.ok(!$('[data-checks-off]'), 'Discard turns the check back on');
    assert.equal(trigger().disabled, true);
    assert.equal(selectTriggerText(target, LANDING), 'Success', 'and restores the landing');
    assert.equal(route.checksDirty, false);
  });

  it('names an off check whose landing cannot resolve above its off pane and on the field', async () => {
    const { route } = await open({ check: { enabled: false, landingOutcomeId: 'shattered' } });
    const blocker = $('[data-checks-off] .fab-notice[role="alert"]');
    assert.ok(Boolean(blocker), 'the blocker is a blocking Notice');
    assert.ok(blocker.hasAttribute('data-iterative-check-landing-unknown'));
    assert.match(blocker.textContent, /the outcome a rolling action lands on can.t be found/);
    assert.match(
      blocker.textContent,
      /Choose a success tier under “When off, every session lands on”./,
      'and says where to fix it'
    );
    assert.ok(!$('[data-checks-off-empty] .fab-notice'), 'drawn above the empty state');
    assert.equal($(LANDING).getAttribute('aria-invalid'), 'true', 'and the field is in error');
    chooseSelectOption(target, LANDING, 'success');
    await settle();
    assert.ok(!$('[data-iterative-check-landing-unknown]'));
    assert.equal(route.checkActivation.crafting.landing.error, '');
  });

  it('captions the rail record selector when tiered and not while the check is off (issue 3096)', async () => {
    await open();
    assertPreviewRecordCaptions(target, 1);
    assert.ok(!$('[data-checks-digest-row="off"]'), 'a tiered check carries no off row to wrap');
    unmountView();
    await open({ check: { enabled: false, landingOutcomeId: null } });
    assertPreviewRecordCaptions(target, 0);
    assert.ok(
      $('[data-checks-digest-row="off"]').classList.contains('is-wrapping'),
      'the iterative off row wraps'
    );
  });

  it('previews against a difficulty tier and rolls a test check against it', async () => {
    installFixedFaceRoll(15);
    try {
      await open();
      const RECORD = '[data-checks-preview-record]';
      assert.deepEqual(selectOptionLabels(target, RECORD), [
        'Default · DC 12',
        'Delicate · DC 16',
        'Rough · DC 8',
        'Solo · DC 20',
      ]);
      chooseSelectOption(target, RECORD, 'delicate');
      await settle();
      assert.equal(selectTriggerText(target, RECORD), 'Delicate · DC 16');
      await press('[data-checks-simulator-roll]');
      await settle();
      const band = $('[data-checks-simulator-readout] [data-checks-simulator-band]');
      assert.ok(Boolean(band), 'the readout names the band the roll landed in');
      assert.match(band.textContent, /Failure/, 'a 15 misses the Delicate DC of 16');
    } finally {
      delete globalThis.Roll;
    }
  });

  it('reads a test roll as counting as success or failure, with no result set or ingredients', async () => {
    installFixedFaceRoll(15);
    try {
      await open();
      const RECORD = '[data-checks-preview-record]';
      assert.equal(
        $('[data-checks-simulator-state="pre-roll"]').textContent.trim(),
        'Roll a test check to see which outcome an action lands on at this difficulty.'
      );
      const card = () =>
        $(
          '[data-checks-simulator-readout] [data-checks-simulator-band-detail]'
        )?.textContent.trim();
      chooseSelectOption(target, RECORD, 'delicate');
      await settle();
      await press('[data-checks-simulator-roll]');
      assert.equal(card(), 'Counts as failure', 'a 15 misses the Delicate DC of 16');
      assert.ok(
        !$('[data-checks-simulator-facts-heading]'),
        'so "What happens" has nothing to say'
      );
      assert.ok(!$('[data-checks-simulator-fact]'));
      chooseSelectOption(target, RECORD, 'rough');
      await settle();
      await press('[data-checks-simulator-roll]');
      assert.equal(card(), 'Counts as success', 'a 15 meets the Rough DC of 8');
      assert.ok(!$('[data-checks-simulator-facts-heading]'), 'and binds no result set');
    } finally {
      delete globalThis.Roll;
    }
  });

  it('draws its off state through the one shared off pane, differing only in copy and its hook', async () => {
    await open({ check: { enabled: false, landingOutcomeId: null } });
    const iterative = $(REGIONS.off);
    const iterativeShape = withoutText(iterative);
    iterativeShape.removeAttribute('data-iterative-check-off');
    const iterativeCopy = offCopy(iterative);
    unmountView();
    await mountView({ activity: 'crafting', ...NON_ITERATIVE.simpleOff.props });
    const simple = $(REGIONS.off);
    assert.equal(
      normalizedMarkup({ innerHTML: iterativeShape.outerHTML }),
      normalizedMarkup({ innerHTML: withoutText(simple).outerHTML })
    );
    assert.deepEqual(iterativeCopy, [
      'The crafting check is off',
      'The check is off, so every session succeeds. Difficulty tiers and outcome tiers are kept for when you turn it back on.',
    ]);
    assert.deepEqual(offCopy(simple), [SIMPLE_OFF_HEADING, SIMPLE_OFF_BODY]);
  });

  // The off pane's staged landing, the switch and one Save over the library and routed slots.

  it('keeps the check off while a Landing Outcome is picked, and keeps the landing across the switch', async () => {
    const { route, calls } = await open();
    await press('[data-checks-active-toggle]');
    assert.match($('[data-checks-active]').textContent, /When off, every session lands on/);
    chooseSelectOption(target, LANDING, 'great');
    await settle();
    assert.equal(route.checkActivation.crafting.enabled, false, 'picking a landing leaves it off');
    assert.ok(Boolean($('[data-checks-off]')), 'and the off pane stays');
    assert.equal(target.querySelectorAll('[data-checks-off-empty]').length, 1, 'as the only one');
    await press('[data-checks-turn-on]');
    assert.equal(route.checkActivation.crafting.landing.value, 'great', 'turning on keeps it');
    await press('[data-checks-active-toggle]');
    assert.equal(selectTriggerText(target, LANDING), 'Great Success', 'and turning off again');
    assert.equal(calls.updates.length, 0, 'none of it is written before Save');
  });

  it('reads the placeholder in the trigger while the landing names no success tier', async () => {
    await open({ check: { enabled: false, landingOutcomeId: 'shattered' } });
    assert.equal(selectTriggerText(target, LANDING), 'Choose a success tier…');
  });

  it('turning another activity on or off never writes the iterative switch', async () => {
    const { route } = await open();
    route.onToggleCheckActive('salvage', false);
    route.onToggleCheckActive('gathering', false);
    await settle();
    assert.equal(route.checkActivation.salvage.enabled, false);
    assert.equal(route.checkActivation.gathering.enabled, false);
    assert.equal(route.checkActivation.crafting.enabled, true, 'the iterative check stays on');
  });

  it('keeps the routed draft dirty and names the landing when only the library write lands', async () => {
    const failure = new Error('routed write rejected');
    const { route, calls } = await open({
      routedSave: async () => {
        throw failure;
      },
    });
    await press('[data-checks-active-toggle]');
    chooseSelectOption(target, LANDING, 'great');
    await settle();
    route.onUpdateCraftingCheck({
      ...route.checkRoutedDraft,
      relativeOutcomes: route.checkRoutedDraft.relativeOutcomes.filter(({ id }) => id !== 'great'),
    });
    await settle();
    assert.ok(Boolean($('[data-iterative-check-landing-unknown]')), 'staged, the landing is lost');
    const { error } = console;
    console.error = () => {};
    try {
      assert.equal(await route.saveChecks(), false, 'one slot failing fails the Save');
    } finally {
      console.error = error;
    }
    await settle();
    assert.equal(calls.updates.length, 1, 'the library write landed');
    assert.equal(calls.updates[0].check.landingOutcomeId, 'great');
    assert.equal(route.checksDirty, true, 'the routed draft is still unsaved');
    assert.ok(
      route.checkRoutedDraft.relativeOutcomes.every(({ id }) => id !== 'great'),
      'and keeps the deleted tier out'
    );
    assert.ok(Boolean($('[data-iterative-check-landing-unknown]')), 'the blocker still shows');
    assert.notEqual(route.checkActivation.crafting.landing.error, '');
  });

  it('Save checks writes the switch and a tier edit together, each once', async () => {
    const { route, calls } = await open();
    await press('[data-routed-tiers] [data-add-tier]');
    await press('[data-checks-active-toggle]');
    assert.equal(await route.saveChecks(), true);
    assert.equal(calls.updates.length, 1, 'the library is written once for the switch');
    assert.equal(calls.updates[0].check.enabled, false);
    assert.deepEqual(
      calls.saves.map(([name]) => name),
      ['saveCraftingCheckRouted'],
      'and the routed check once for the tier'
    );
    assert.equal(route.checksDirty, false);
  });

  it('an iterative crafting system draws its salvage and gathering screens as their own modes do', async () => {
    for (const name of ['salvageOn', 'gatheringOn', 'salvageOff', 'gatheringOff']) {
      const { props } = NON_ITERATIVE[name];
      await mountView({ ...props, resolutionMode: 'iterative' });
      assertNoIterativeLeak(target, `${name} under an iterative system`);
      const underIterative = regionMarkup();
      unmountView();
      await mountView(props);
      assertNoIterativeLeak(target, name);
      assert.deepEqual(underIterative, regionMarkup(), `${name} drew iterative copy`);
      unmountView();
    }
  });
});
