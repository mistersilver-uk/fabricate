/**
 * The recipe editor Preview's view model (issue 3013, D-4): a literal table of each status, title,
 * step chip, goal fact, counter row, start note, card line, effect line, end and Produced row, read
 * from dry runs over the forge library with the real `lang/en.json`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { iterativeIssueTarget } from '../src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipeReadiness.js';
import {
  createDryRun,
  dryRunRefusal,
  dryRunTerms,
  nextDryRunStep,
  refuseDryRun,
  setDryRunCircumstance,
  startDryRunStep,
  takeDryRunAction,
  treatDryRunRequirement,
  withDryRunGate,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { iterativePreviewModel } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativePreviewModel.js';
import { previewCheckPlan } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';
import { createPreviewRollDie } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewDice.js';
import { TAB_KEYS } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewStartModel.js';

import { installFoundryUtilsEnv } from './helpers/foundryEnv.js';
import { atLeast } from './helpers/iterativeAttemptFixtures.js';
import {
  forgeLibrary,
  forgeRecipe,
  RELATIVE_ROUTED_CHECK,
  ROUTED_CHECK,
} from './helpers/iterativeCommandWorld.js';
import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { repoRoot } from './helpers/sourceScan.js';

installFoundryUtilsEnv();
const LANG = createLangBackedI18n(repoRoot);
const localize = (key, data) => (data ? LANG.format(key, data) : LANG.localize(key));

const FUEL_OUT = Object.freeze({ source: 'counter', counterId: 'fuel', op: '<=', value: 0 });
const HIT = Object.freeze({ success: true, outcomeId: 'hit', value: 10 });
const IDRIN = Object.freeze({ id: 'idrin', name: 'Idrin', getRollData: () => ({}) });

const effect = (id, counterId, amount, when = { combine: 'all' }, op = 'add') => ({
  id,
  when,
  target: { kind: 'counter', counterId },
  op,
  amount,
});

const action = (id, extra = {}) => ({
  id,
  label: id[0].toUpperCase() + id.slice(1),
  categories: [],
  usesSession: true,
  availability: { combine: 'all', rules: [] },
  costs: [],
  check: 'none',
  effects: [],
  ...extra,
});

/** Forge's library and an `edge` counter, with the actions each card line reads. */
function library() {
  const lib = forgeLibrary();
  lib.counters.push({ id: 'edge', label: 'Edge', limit: 'none' });
  lib.actions.push(
    action('grind', { effects: [effect('shape', 'heat', '1d4')] }),
    action('warp', { effects: [effect('bend', 'heat', '1 / 0')] }),
    action('temper', { availability: { combine: 'all', rules: [atLeast('heat', 2)] } }),
    action('quench', {
      effects: [
        effect('hiss', 'heat', '1', {
          combine: 'any',
          rules: [atLeast('heat', 0), atLeast('heat', 99)],
        }),
      ],
    }),
    action('chase', {
      check: 'roll',
      effects: [
        effect('ring', 'heat', '1', { combine: 'all', success: true }),
        effect('chip', 'fuel', '1', { combine: 'all', success: false }, 'subtract'),
      ],
    }),
    action('polish', { check: 'roll', effects: [effect('shine', 'heat', '2')] }),
    action('flare', {
      check: 'roll',
      effects: [
        effect('kindle', 'heat', '1d4', { combine: 'all', success: true }),
        effect('ember', 'heat', '1', { combine: 'all', success: false }),
      ],
    })
  );
  return lib;
}

const COMPONENTS = [
  { id: 'blade', name: 'Blade' },
  { id: 'slag', name: 'Slag' },
  { id: 'nail', name: 'Nail' },
  { id: 'axe', name: 'Axe' },
];

function system(lib = library(), routed = structuredClone(ROUTED_CHECK)) {
  return {
    id: 'forge',
    name: 'Forge',
    resolutionMode: 'iterative',
    components: COMPONENTS,
    craftingCheck: { routed, consumption: {} },
    iterative: lib,
  };
}

const twoSteps = (edit = () => {}) => {
  const json = forgeRecipe({ steps: 2 }).toJSON();
  edit(json);
  return json;
};
const oneStep = (edit = () => {}, options = {}) => {
  const json = forgeRecipe({ steps: 1, ...options }).toJSON();
  edit(json);
  return json;
};

/** A dry run of `draft` and the model of each state it is moved to. */
function preview(draft, { sys = system(), actor = IDRIN, prerequisites = [], unusable = [] } = {}) {
  const terms = dryRunTerms(draft, sys);
  const plan = previewCheckPlan({ terms, system: sys, actor });
  const planFor = (pressed) => {
    const own = previewCheckPlan({
      terms,
      system: sys,
      actor,
      action: terms.iterative.actions.find((entry) => entry.id === pressed?.id),
    });
    return unusable.includes(pressed?.id) ? { ...own, kind: null } : own;
  };
  const gate = { system: sys, recipe: draft, prerequisites };
  const model = (dryRun) =>
    iterativePreviewModel({
      dryRun: withDryRunGate(dryRun, gate),
      system: sys,
      plan,
      planFor,
      localize,
      currencyUnits: () => [{ id: 'gp', name: 'Gold' }],
      taughtName: (id) => (id === 'r-lore' ? 'Forge Lore' : null),
      actorName: actor?.name ?? '',
    });
  return { dryRun: createDryRun({ terms, actor, seed: 7, Twister: null }), model, gate };
}

const press = (dryRun, ...ids) =>
  ids.reduce((dry, id) => takeDryRunAction(dry, id, id === 'hammer' ? HIT : null), dryRun);
const pressUntil = (dryRun, id) => {
  let dry = dryRun;
  for (let n = 0; dry.phase === 'running' && n < 20; n += 1) dry = press(dry, id);
  return dry;
};
/** A draft edit adding an `edge` Counter Instance started by `startFormula`. */
const addEdge = (startFormula) => (json) => {
  json.iterative.counters.push({ counterId: 'edge', startFormula, visible: true });
};
const card = (model, id) => model.cards.find((entry) => entry.actionId === id);

describe('title, status and step chips', () => {
  it('reads each phase of a multi-step recipe', () => {
    const { dryRun, model } = preview(twoSteps());
    const ready = model(dryRun);
    assert.equal(ready.title, 'Step 1 of 2: Forge 1');
    assert.deepEqual(ready.status, { label: 'Not started', tone: 'accent' });
    assert.deepEqual(ready.steps, [
      { index: 0, label: '1. Forge 1', tone: 'neutral', current: true },
      { index: 1, label: '2. Forge 2', tone: 'neutral', current: false },
    ]);
    const running = startDryRunStep(dryRun);
    assert.deepEqual(model(running).status, { label: 'Session 1', tone: 'info' });
    assert.equal(model(running).steps[0].tone, 'info');
    assert.deepEqual(model(press(running, 'stoke')).status, { label: 'Session 2', tone: 'info' });
    const ended = pressUntil(running, 'stoke');
    assert.deepEqual(model(ended).status, { label: 'Succeeded', tone: 'positive' });
    assert.deepEqual(
      model(ended).steps.map(({ tone }) => tone),
      ['positive', 'neutral']
    );
    const second = model(nextDryRunStep(ended));
    assert.equal(second.title, 'Step 2 of 2: Forge 2');
    assert.deepEqual(
      second.steps.map(({ tone, current }) => [tone, current]),
      [
        ['positive', false],
        ['neutral', true],
      ]
    );
  });

  it('reads a failure, and a single step by the recipe name with no chips', () => {
    const { dryRun, model } = preview(
      oneStep((json) => (json.iterative.step.success = [atLeast('heat', 99)]))
    );
    const ready = model(dryRun);
    assert.equal(ready.title, 'Forged Blade');
    assert.deepEqual(ready.steps, []);
    const failed = model(pressUntil(startDryRunStep(dryRun), 'stoke'));
    assert.deepEqual(failed.status, { label: 'Failed', tone: 'danger' });
  });

  it('reads a multi-step recipe’s step description, and none on a single step', () => {
    const multi = preview(twoSteps((json) => (json.steps[0].description = 'Heat the bar.')));
    assert.equal(multi.model(multi.dryRun).description, 'Heat the bar.');
    const single = preview(oneStep());
    assert.equal(single.model(single.dryRun).description, '');
  });
});

describe('the goal', () => {
  it('states each rule with its value now, its join and whether it holds', () => {
    const draft = twoSteps((json) => {
      json.steps[0].iterative.success = [atLeast('heat', 4), atLeast('fuel', 1)];
      json.steps[0].iterative.failure = [FUEL_OUT, atLeast('heat', 50)];
    });
    const { dryRun, model } = preview(draft);
    assert.deepEqual(model(dryRun).goal, {
      ariaLabel: 'Goal',
      facts: [
        {
          kind: 'success',
          icon: 'fa-regular fa-circle',
          label: 'Succeeds when',
          value: 'Heat 0 · needs ≥ 4',
          holds: false,
        },
        {
          kind: 'success',
          icon: 'fas fa-circle-check',
          label: '',
          value: 'and Fuel 6 · needs ≥ 1 · holds now',
          holds: true,
        },
        {
          kind: 'failure',
          icon: 'fa-regular fa-circle',
          label: 'Fails when',
          value: 'Fuel 6 · ends at ≤ 0',
          holds: false,
        },
        {
          kind: 'failure',
          icon: 'fa-regular fa-circle',
          label: '',
          value: 'or Heat 0 · ends at ≥ 50',
          holds: false,
        },
      ],
    });
    const out = pressUntil(startDryRunStep(dryRun), 'heave');
    assert.deepEqual(model(press(startDryRunStep(dryRun), 'heave')).goal.facts[2], {
      kind: 'failure',
      icon: 'fa-regular fa-circle',
      label: 'Fails when',
      value: 'Fuel 1 · ends at ≤ 0',
      holds: false,
    });
    assert.equal(out.phase, 'running', 'heave cannot drain the last fuel');
  });

  it('marks a holding failure rule, and reads a non-counter rule in its own words', () => {
    const holding = preview(
      oneStep((json) => (json.iterative.step.failure = [atLeast('heat', 0)]))
    );
    assert.deepEqual(holding.model(holding.dryRun).goal.facts.at(-1), {
      kind: 'failure',
      icon: 'fas fa-circle-xmark',
      label: 'Fails when',
      value: 'Heat 0 · ends at ≥ 0 · holds now',
      holds: true,
    });
    const sessions = preview(
      oneStep(
        (json) => (json.iterative.step.failure = [{ source: 'sessionCount', op: '>=', value: 3 }])
      )
    );
    assert.equal(sessions.model(sessions.dryRun).goal.facts.at(-1).value, '3 or more sessions');
  });

  it('reads a missing kind, and an unresolved start as a dash that does not hold', () => {
    const draft = oneStep((json) => {
      json.iterative.counters.push({ counterId: 'edge', startFormula: '5 + 1d6', visible: true });
      json.iterative.step.success = [atLeast('edge', 0)];
      json.iterative.step.failure = [];
    });
    const { dryRun, model } = preview(draft);
    assert.deepEqual(
      model(dryRun).goal.facts.map(({ label, value, icon }) => [label, value, icon]),
      [
        ['Succeeds when', 'Edge — · needs ≥ 0', 'fa-regular fa-circle'],
        ['Fails when', 'No failure rule.', ''],
      ]
    );
    const tongs = preview(oneStep((json) => (json.iterative.step.success = [])));
    assert.equal(
      tongs.model(tongs.dryRun).goal.facts[0].value,
      'No success rule, so it can’t succeed.'
    );
  });
});

describe('the counters', () => {
  it('reads a plain start, its bounds, its target and who sees it', () => {
    const draft = oneStep((json) => {
      json.iterative.counters[0].target = 8;
      json.iterative.counters[1].visible = false;
    });
    const { dryRun, model } = preview(draft);
    assert.deepEqual(model(dryRun).counters, {
      rows: [
        {
          counterId: 'heat',
          label: 'Heat',
          value: '0',
          resolved: true,
          bounds: 'no min to no max',
          target: '8',
          players: 'Shown',
        },
        {
          counterId: 'fuel',
          label: 'Fuel',
          value: '6',
          resolved: true,
          bounds: '0 to 10',
          target: '—',
          players: 'Hidden',
        },
      ],
      empty: 'This recipe tracks no counters.',
    });
  });

  it('reads a formula start as unresolved, beside the plain starts it does not block', () => {
    const draft = twoSteps(addEdge('5 + 1d6'));
    const { dryRun, model } = preview(draft);
    const ready = model(dryRun);
    assert.deepEqual(
      ready.counters.rows.map(({ value }) => value),
      ['0', '6', 'Rolls when the step starts']
    );
    assert.equal(ready.counters.empty, 'This step tracks no counters.');
  });

  it('reads a carried start by the counters the previous step ended with', () => {
    const { dryRun, model } = preview(twoSteps());
    const ended = pressUntil(press(startDryRunStep(dryRun), 'blast'), 'stoke');
    const next = model(nextDryRunStep(ended));
    assert.deepEqual(
      next.counters.rows.map(({ value }) => value),
      ended.state.counters.map(({ value }) => String(value))
    );
  });

  it('reads every start of a refused dry start as unresolved', () => {
    const lib = library();
    lib.version = 99;
    const { dryRun, model } = preview(oneStep(), { sys: system(lib) });
    assert.deepEqual(
      model(dryRun).counters.rows.map(({ value, resolved }) => [value, resolved]),
      [
        ['Rolls when the step starts', false],
        ['Rolls when the step starts', false],
      ]
    );
  });
});

describe('Start', () => {
  it('reads the ready note, and the label by step', () => {
    const single = preview(oneStep());
    assert.deepEqual(single.model(single.dryRun).start, {
      label: 'Start crafting',
      disabled: false,
      noteState: 'ready',
      note: 'Ingredients, tools and materials count as available. Nothing is used up or kept.',
      refusal: null,
    });
    const multi = preview(twoSteps());
    assert.equal(multi.model(multi.dryRun).start.label, 'Start step 1');
  });

  it('is disabled by a blocker, naming the issue, its step and its tab', () => {
    const recipe = preview(oneStep((json) => (json.iterative.step.success = [])));
    assert.deepEqual(recipe.model(recipe.dryRun).start, {
      label: 'Start crafting',
      disabled: true,
      noteState: 'blocked',
      note: 'This recipe has a blocking issue: A step has no success rule yet, so it needs iterative setup. Fix it on the Overview tab first.',
      refusal: null,
    });
    const step = preview(twoSteps((json) => (json.steps[1].iterative.success = [])));
    assert.equal(
      step.model(step.dryRun).start.note,
      'Step 2 has a blocking issue: A step has no success rule yet, so it needs iterative setup. Fix it on the Overview tab first.'
    );
    assert.equal(step.model(step.dryRun).start.disabled, true);
  });

  it('sends a recipe-scoped unknown prerequisite to the Requirements tab', () => {
    const recipe = preview(oneStep((json) => (json.iterative.prerequisiteIds = ['ghost'])));
    const { disabled, note } = recipe.model(recipe.dryRun).start;
    assert.equal(disabled, true);
    assert.match(
      note,
      /^This recipe has a blocking issue: .* Fix it on the Requirements tab first\.$/
    );
  });

  it('keys every issue target to a tab the blocked note can name', () => {
    const targets = [
      iterativeIssueTarget({ code: 'iterativeNoSuccessRule', entityKind: 'recipe' }),
      iterativeIssueTarget({ code: 'iterativeSuccessLineOnFailureGroup', entityKind: 'recipe' }),
      iterativeIssueTarget({ code: 'iterativeUnknownPrerequisite', entityKind: 'recipe' }),
    ];
    assert.deepEqual(new Set(targets), new Set(Object.keys(TAB_KEYS)));
  });

  it('carries a refused start in the GM voice, naming the counter whose start fails', () => {
    const draft = oneStep(addEdge('@abilities.str.mod'));
    const { dryRun, model } = preview(draft, { actor: null });
    const refused = startDryRunStep(dryRun);
    assert.deepEqual(model(refused).start.refusal, {
      title: 'Couldn’t start crafting',
      text: 'Edge’s start value doesn’t work out with No actor. Choose a character, or fix it in the recipe or the system.',
    });
    assert.equal(model(dryRun).start.refusal, null);
    const valueless = { id: 'a-valueless', getRollData: () => ({}) };
    const character = preview(draft, { actor: valueless });
    assert.equal(
      character.model(startDryRunStep(character.dryRun)).start.refusal.text,
      'Edge’s start value doesn’t work out for this character. Choose another character, or fix it in the recipe or the system.'
    );
    const multi = preview(twoSteps(addEdge('@abilities.str.mod')), { actor: null });
    assert.equal(
      multi.model(startDryRunStep(multi.dryRun)).start.refusal.title,
      'Couldn’t start the step'
    );
  });

  it('reads any other refusal of a start by its code alone, in the GM voice', () => {
    const { dryRun, model } = preview(oneStep());
    const read = (refusal) => model(refuseDryRun(dryRun, refusal)).start.refusal;
    const code =
      'One of this action’s amounts doesn’t work out. Fix it in the recipe or the system.';
    assert.equal(
      read(dryRunRefusal('expression-invalid', { entryId: 'ghost' })).text,
      `${code} Nothing was spent and the session wasn’t counted.`,
      'a counter the library does not know is not named'
    );
    assert.equal(read(dryRunRefusal('expression-invalid')).text.startsWith(code), true);
    const notReady = read(dryRunRefusal('iterative-not-ready', { entryId: 'heat' })).text;
    const dice = read(dryRunRefusal('roll-unavailable', { entryId: 'heat' })).text;
    assert.deepEqual(
      [notReady, dice],
      [
        'This recipe isn’t ready to run. Fix the issues on its Validation tab first.',
        'A start value’s dice couldn’t be rolled. Restart the preview, or fix it in the recipe or the system.',
      ],
      'the Preview words its own start refusals, and only an unreadable amount names its counter'
    );
    for (const text of [notReady, dice]) {
      assert.doesNotMatch(text, /workpiece|Nothing was spent/);
    }
  });

  it('shows a refusal as the start notice only on the ready face', () => {
    const { dryRun, model } = preview(oneStep());
    const refusal = dryRunRefusal('expression-invalid', { entryId: 'heat' });
    assert.equal(typeof model(refuseDryRun(dryRun, refusal)).start.refusal.text, 'string');
    const running = refuseDryRun(startDryRunStep(dryRun), refusal);
    assert.equal(model(running).start.refusal, null, 'a running step has no Start notice');
  });
});

/** Each refusal's note and tone as the Preview read them before it stopped judging cards itself. */
const EXPECTED_REFUSAL_NOTES = {
  ghost: [
    'This action uses a counter that isn’t tracked here. Fix it in the recipe or the system.',
    'muted',
  ],
  bodge: ['The Fuel cost doesn’t work out. Fix it in the recipe or the system.', 'muted'],
  garble: ['This action’s setup can’t be read. Fix it in the recipe or the system.', 'muted'],
  gated: ['Its requirements aren’t met yet', 'muted'],
  temper: ['Needs Heat ≥ 2', 'muted'],
  heave: ['Needs 5 Fuel; the piece has 4', 'danger'],
};

describe('the cards', () => {
  const running = () => {
    const { dryRun, model } = preview(oneStep());
    return { dry: startDryRunStep(dryRun), model };
  };

  it('reads each sub-line', () => {
    const { dry, model } = running();
    const ready = model(dry);
    const notes = Object.fromEntries(
      ready.cards.map((entry) => [entry.actionId, [entry.note, entry.card.noteTone]])
    );
    assert.deepEqual(notes, {
      stoke: ['No check', 'muted'],
      hammer: ['Rolls the crafting check', 'muted'],
      idle: ['No check', 'muted'],
      blast: ['No check', 'muted'],
      heave: ['No check', 'muted'],
      grind: ['No check', 'muted'],
      warp: ['No check', 'muted'],
      temper: ['Needs Heat ≥ 2', 'muted'],
      quench: ['Heat 0 is at or above 0: also Heat +1', 'danger'],
      chase: ['Rolls the crafting check', 'muted'],
      polish: ['Rolls the crafting check', 'muted'],
      flare: ['Rolls the crafting check', 'muted'],
    });
    const short = model(press(dry, 'stoke', 'stoke'));
    assert.deepEqual(
      [card(short, 'heave').note, card(short, 'heave').card.noteTone],
      ['Needs 5 Fuel; the piece has 4', 'danger']
    );
    assert.equal(card(short, 'heave').card.enabled, false);
    assert.equal(
      card(ready, 'warp').card.enabled,
      true,
      'a refusal only the resolver sees is not disabled'
    );
  });

  it('reads each effect line from the dry resolutions', () => {
    const ready = running().model(running().dry);
    const effects = Object.fromEntries(ready.cards.map((entry) => [entry.actionId, entry.effect]));
    assert.deepEqual(effects.stoke, { line: 'Heat +1', detail: 'Heat +1' });
    assert.deepEqual(effects.idle, { line: 'No change', detail: 'No change' });
    assert.deepEqual(effects.hammer, {
      line: 'Heat 0 / +1',
      detail: 'Miss: No change\nHit: Heat +1',
    });
    assert.deepEqual(effects.polish, { line: 'Heat +2', detail: 'Miss: Heat +2\nHit: Heat +2' });
    assert.deepEqual(effects.chase, {
      line: 'Miss: Fuel −1 · Hit: Heat +1',
      detail: 'Miss: Fuel −1\nHit: Heat +1',
    });
    assert.deepEqual(effects.flare, {
      line: 'Miss: Heat +1 · Hit: Increment Heat by 1d4 · when 1 condition holds',
      detail: 'Miss: Heat +1\nHit: Increment Heat by 1d4 · when 1 condition holds',
    });
    assert.equal(effects.grind.line, 'Increment Heat by 1d4 · every session');
    assert.equal(effects.warp.line, 'Increment Heat by 1 / 0 · every session');
    assert.equal(
      ready.fxKey,
      'Amounts that depend on the roll read Miss / Hit. Hover an action for details.'
    );
    assert.deepEqual(card(ready, 'stoke').ariaLabel, {
      ready: 'Take Stoke',
      busy: 'Take Stoke, working…',
    });
  });

  it('names a status effect by its library label, and by its id once the status is deleted', () => {
    const lib = library();
    lib.statuses = [{ id: 'roaring', label: 'Roaring', maxStacks: 1 }];
    const applies = (id, statusId, amount) => ({
      id,
      when: { combine: 'all' },
      target: { kind: 'status', statusId },
      op: 'apply',
      amount,
    });
    lib.actions.push(
      action('light', { effects: [applies('kindle', 'roaring', '1 / 0')] }),
      action('lost', { effects: [applies('fade', 'ghost', '2')] })
    );
    const { dryRun, model } = preview(oneStep(), { sys: system(lib) });
    const ready = model(startDryRunStep(dryRun));
    assert.equal(
      card(ready, 'light').effect.line,
      'Apply Roaring for 1 / 0 sessions · every session'
    );
    assert.equal(card(ready, 'lost').effect.line, 'Apply ghost for 2 sessions · every session');
  });

  it('reads each rolling card at the one Landing Outcome while the terms check is off', () => {
    const sys = system({ ...library(), check: { enabled: false } });
    const { dryRun, model } = preview(oneStep(), { sys });
    const ready = model(startDryRunStep(dryRun));
    assert.equal(ready.fxKey, '', 'no per-tier key without tiers');
    assert.equal(ready.checks, null, 'Choose mode is not offered');
    assert.deepEqual(card(ready, 'hammer').effect, { line: 'Heat +1', detail: 'Hit: Heat +1' });
  });

  it('falls back to the landing outcome’s id when its name is blank, never an empty tier label', () => {
    const routed = structuredClone(ROUTED_CHECK);
    routed.fixedOutcomes[1].name = '';
    const sys = system({ ...library(), check: { enabled: false } }, routed);
    const { dryRun, model } = preview(oneStep(), { sys });
    const { detail } = card(model(startDryRunStep(dryRun)), 'hammer').effect;
    assert.equal(detail, 'hit: Heat +1');
  });

  it('lists a refused tier’s effects that hold against the counters now', () => {
    const lib = library();
    lib.actions.push(
      action('gated', {
        check: 'roll',
        effects: [
          effect('kindle', 'heat', '1d4', { combine: 'all', success: true }),
          effect('steady', 'heat', '2', {
            combine: 'all',
            success: true,
            rules: [atLeast('heat', 0)],
          }),
          effect('never', 'fuel', '5', {
            combine: 'all',
            success: true,
            rules: [atLeast('heat', 9)],
          }),
        ],
      })
    );
    const { dryRun, model } = preview(oneStep(), { sys: system(lib) });
    const gated = card(model(startDryRunStep(dryRun)), 'gated');
    const hit =
      'Hit: Increment Heat by 1d4 · when 1 condition holds, Increment Heat by 2 · when 2 conditions hold';
    assert.deepEqual(gated.effect, {
      line: `Miss: No change · ${hit}`,
      detail: `Miss: No change
${hit}`,
    });
  });

  it('reads a card at its own action’s difficulty, so a custom pick changes its value-gated reading', () => {
    const lib = library();
    const gated = (id, extra = {}) =>
      action(id, {
        check: 'roll',
        ...extra,
        effects: [effect('big', 'heat', '3', { combine: 'all', value: { op: '>=', value: 12 } })],
      });
    lib.actions.push(gated('plain'), gated('hard', { difficulty: { dc: 18 } }));
    const sys = system(lib, structuredClone(RELATIVE_ROUTED_CHECK));
    const { dryRun, model } = preview(oneStep(), { sys });
    const ready = model(startDryRunStep(dryRun));
    assert.equal(card(ready, 'plain').effect.line, 'Heat 0 / 0 / +3');
    assert.equal(card(ready, 'hard').effect.line, 'Heat +3');
  });

  it('reads a setup fault in the GM voice, with nothing said about what was spent', () => {
    const lib = library();
    lib.actions.push(
      action('bodge', {
        costs: [{ id: 'botch', counterId: 'fuel', amount: '1 / 0', needsEnough: true }],
      })
    );
    const { dryRun, model } = preview(oneStep(), { sys: system(lib) });
    const bodge = card(model(startDryRunStep(dryRun)), 'bodge');
    assert.equal(bodge.note, 'The Fuel cost doesn’t work out. Fix it in the recipe or the system.');
    assert.equal(bodge.card.noteTone, 'muted', 'a setup fault is a quiet note, not a hazard');
  });

  it('reads each preflight refusal the Preview can reach by the card’s own note', () => {
    const lib = library();
    const costed = (id, costs) => action(id, { costs });
    lib.actions.push(
      costed('ghost', [{ id: 'c1', counterId: 'nowhere', amount: '1', needsEnough: true }]),
      costed('bodge', [{ id: 'botch', counterId: 'fuel', amount: '1 / 0', needsEnough: true }]),
      action('gated', { prerequisiteIds: ['steady'] }),
      action('garble', { check: 'sometimes' })
    );
    const { dryRun, model } = preview(oneStep(), {
      sys: system(lib),
      prerequisites: [STEADY_HAND],
    });
    const read = (ready, id) => [card(ready, id).note, card(ready, id).card.noteTone];
    const start = model(startDryRunStep(dryRun));
    const short = model(press(startDryRunStep(dryRun), 'stoke', 'stoke'));
    assert.deepEqual(
      {
        ...Object.fromEntries(
          ['ghost', 'bodge', 'garble', 'gated', 'temper'].map((id) => [id, read(start, id)])
        ),
        heave: read(short, 'heave'),
      },
      EXPECTED_REFUSAL_NOTES
    );
  });

  it('carries a refusal’s detail only on a setup card, never a cost card’s', () => {
    const lib = library();
    lib.actions.push(
      action('ghost', {
        costs: [{ id: 'c1', counterId: 'nowhere', amount: '1', needsEnough: true }],
      })
    );
    const { dryRun, model } = preview(oneStep(), { sys: system(lib) });
    const short = model(press(startDryRunStep(dryRun), 'stoke', 'stoke'));
    const withDetail = short.cards.filter((entry) => 'setupDetail' in entry.card);
    assert.deepEqual(
      withDetail.map((entry) => entry.actionId),
      ['ghost']
    );
    assert.equal(card(short, 'heave').card.note, 'cost');
    assert.ok(!('setupDetail' in card(short, 'heave').card));
  });

  it('reads a short cost on a counter with no label as the hidden-cost note', () => {
    const lib = library();
    lib.counters.find((entry) => entry.id === 'fuel').label = '';
    const { dryRun, model } = preview(oneStep(), { sys: system(lib) });
    const short = model(press(startDryRunStep(dryRun), 'stoke', 'stoke'));
    assert.deepEqual(
      [card(short, 'heave').note, card(short, 'heave').card.noteTone],
      ['The workpiece can’t cover this yet', 'danger']
    );
  });

  it('draws no key with no usable check, and names a step that allows no actions', () => {
    const sys = system(library(), null);
    const { dryRun, model } = preview(oneStep(), { sys });
    const ready = model(startDryRunStep(dryRun));
    assert.equal(ready.fxKey, '');
    assert.equal(
      card(ready, 'hammer').effect.line,
      'Increment Heat by 1 · when 1 condition holds',
      'a refused tier reads its effects'
    );
    const empty = { sys: system({ ...library(), actions: [] }) };
    const none = preview(
      oneStep((json) => (json.iterative.step.actions = { mode: 'all', actionIds: [] })),
      empty
    );
    assert.equal(none.model(none.dryRun).start.disabled, false, 'nothing blocks the start');
    const blank = none.model(startDryRunStep(none.dryRun));
    assert.deepEqual(
      [blank.cards, blank.noActions],
      [[], 'This recipe allows no actions, so it can’t be worked.']
    );
    const multi = preview(
      twoSteps((json) => (json.steps[0].iterative.actions = { mode: 'all', actionIds: [] })),
      { sys: { ...empty.sys, features: { multiStepRecipes: true } } }
    );
    assert.equal(multi.model(multi.dryRun).start.disabled, false, 'nothing blocks step 1');
    assert.equal(
      multi.model(startDryRunStep(multi.dryRun)).noActions,
      'This step allows no actions, so it can’t be worked.'
    );
    assert.equal(model(dryRun).cards.length, 0, 'no card before the step starts');
  });
});

describe('Used up, and what a card uses (issue 3070)', () => {
  const option = (id, componentId, quantity) => ({
    id,
    quantity,
    match: { type: 'component', componentId },
  });
  const COIN = { id: 'coin', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } };
  /** `stoke` uses Coal ×1 or Charcoal ×2, and Charcoal ×1; `idle` Charcoal ×1 and 5 gp; none held. */
  function materialSystem() {
    const lib = library();
    const byId = (id) => lib.actions.find((entry) => entry.id === id);
    byId('stoke').materials = [
      { id: 'fuel', options: [option('coal', 'coal', 1), option('charcoal', 'charcoal', 2)] },
      { id: 'ash', options: [option('cinder', 'charcoal', 1)] },
    ];
    byId('idle').materials = [
      { id: 'bed', options: [option('charcoal', 'charcoal', 1)] },
      { id: 'purse', options: [COIN] },
    ];
    const components = [
      ...COMPONENTS,
      { id: 'coal', name: 'Coal' },
      { id: 'charcoal', name: 'Charcoal' },
    ];
    return { ...system(lib), components };
  }
  const NONE =
    'Nothing yet. Materials an action uses are counted here; nothing leaves anyone’s inventory.';
  const strip = (value) => ({
    ariaLabel: 'Used up',
    none: value === NONE,
    facts: [{ icon: 'fas fa-cubes', label: 'Used up', value }],
  });
  const materialPreview = (draft = oneStep()) => preview(draft, { sys: materialSystem() });

  it('says nothing is used up on the ready face and before the first press', () => {
    const { dryRun, model } = materialPreview();
    assert.deepEqual(model(dryRun).used, strip(NONE));
    assert.deepEqual(model(startDryRunStep(dryRun)).used, strip(NONE));
  });

  it('totals each component and currency unit in first-touch order, across materials', () => {
    const { dryRun, model } = materialPreview();
    const dry = press(startDryRunStep(dryRun), 'stoke', 'idle', 'stoke', 'idle', 'hammer');
    assert.deepEqual(model(dry).used, strip('Coal ×2, Charcoal ×4, 10 gp'));
  });

  it('counts what the log has folded away before what it holds', () => {
    const { dryRun, model } = materialPreview();
    const running = press(startDryRunStep(dryRun), 'stoke');
    const charcoal = { type: 'component', componentId: 'charcoal' };
    const used = [{ materialId: 'bed', optionId: 'charcoal', match: charcoal, total: 4 }];
    const folded = { attempts: 4, sessions: 4, paid: [], changed: [], used };
    const dry = { ...running, state: { ...running.state, compacted: folded } };
    assert.deepEqual(model(dry).used, strip('Charcoal ×5, Coal ×1'));
    const long = press(startDryRunStep(dryRun), ...Array.from({ length: 27 }, () => 'idle'));
    assert.ok(long.state.compacted?.used.length > 0, 'the log folded its oldest attempts');
    assert.deepEqual(model(long).used, strip('Charcoal ×27, 135 gp'));
  });

  it('totals each currency unit apart, folded and logged together', () => {
    const { dryRun, model } = materialPreview();
    const running = press(startDryRunStep(dryRun), 'idle');
    const used = [
      { materialId: 'purse', optionId: 'coin', match: { type: 'currency', unit: 'gp' }, total: 20 },
      {
        materialId: 'purse',
        optionId: 'silver',
        match: { type: 'currency', unit: 'sp' },
        total: 3,
      },
    ];
    const folded = { attempts: 4, sessions: 4, paid: [], changed: [], used };
    const dry = { ...running, state: { ...running.state, compacted: folded } };
    assert.deepEqual(model(dry).used, strip('25 gp, 3 sp, Charcoal ×1'));
  });

  it('reads the dry run without changing it', () => {
    const { dryRun, model } = materialPreview();
    const dry = press(startDryRunStep(dryRun), 'stoke', 'idle');
    const before = JSON.stringify(dry);
    model(dry);
    model(dry);
    assert.equal(JSON.stringify(dry), before);
  });

  it('keeps the ended step’s totals, and the next step starts at nothing', () => {
    const { dryRun, model } = materialPreview(twoSteps());
    const ended = pressUntil(startDryRunStep(dryRun), 'stoke');
    assert.equal(ended.phase, 'ended');
    const count = ended.state.log.length;
    assert.deepEqual(model(ended).used, strip(`Coal ×${count}, Charcoal ×${count}`));
    const next = nextDryRunStep(ended);
    assert.deepEqual(model(next).used, strip(NONE));
    assert.deepEqual(model(press(startDryRunStep(next), 'hammer')).used, strip(NONE));
  });

  it('gives each card one Uses chip and no materials note, every material counted as held', () => {
    const { dryRun, model } = materialPreview();
    const running = model(startDryRunStep(dryRun));
    assert.deepEqual(card(running, 'stoke').materials, [
      { id: 'uses', label: 'Uses Coal ×1 or Charcoal ×2, Charcoal ×1', options: null },
    ]);
    assert.deepEqual(card(running, 'idle').materials, [
      { id: 'uses', label: 'Uses Charcoal ×1, 5 gp', options: null },
    ]);
    assert.deepEqual(card(running, 'hammer').materials, []);
    for (const id of ['stoke', 'idle']) {
      assert.equal(card(running, id).card.enabled, true, id);
      assert.notEqual(card(running, id).card.note, 'materials', id);
      assert.equal(card(running, id).card.noCost, false, `${id} is not free`);
    }
  });

  it('names what the latest press used up in its ledger, as the session rows do', () => {
    const { dryRun, model } = materialPreview();
    const read = model(press(startDryRunStep(dryRun), 'idle'));
    const chips = [
      { materialId: 'bed', label: 'Charcoal ×1' },
      { materialId: 'purse', label: '5 gp' },
    ];
    assert.deepEqual(read.last.ledger.used, chips);
    assert.deepEqual(read.sessions.rows[0].used, chips);
  });
});

describe('the end', () => {
  it('reads a session success on a non-final step, and Next', () => {
    const { dryRun, model } = preview(twoSteps());
    const end = model(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    assert.deepEqual(end, {
      kind: 'success',
      title: 'Step 1 succeeded',
      detail: 'Success rule met: Heat ≥ 4. The session that ended it: No check.',
      produce: 'Produces Plain:',
      items: [
        {
          id: 's0-plain-0',
          kind: 'component',
          name: 'Blade',
          img: null,
          glyph: '',
          text: '1× Blade',
          amount: '1',
          quantity: null,
        },
      ],
      next: { label: 'Start step 2' },
      finish: '',
      macros: [],
    });
  });

  it('carries the ended group’s result-macro lines when Property macros is on, and none when off', () => {
    const link = (json) => {
      json.steps[0].resultGroups[1].results[0].propertyMacroUuid = 'Macro.quality';
    };
    const ended = (features) => {
      const sys = { ...system(), features };
      const { dryRun, model } = preview(twoSteps(link), { sys });
      return model(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    };
    const [line, ...rest] = ended({ propertyMacros: true }).macros;
    assert.equal(rest.length, 0);
    assert.deepEqual([line.uuid, line.items], ['Macro.quality', ['Blade']]);
    assert.match(line.counters, /^Heat \d+, Fuel \d+/);
    assert.deepEqual(ended({ propertyMacros: false }).macros, []);
  });

  it('reads an action that ended it with its check, and a final success', () => {
    const { dryRun, model } = preview(oneStep());
    const end = model(press(startDryRunStep(dryRun), 'stoke', 'stoke', 'stoke', 'hammer')).end;
    assert.equal(end.title, 'Crafting succeeded');
    assert.equal(end.detail, 'Success rule met: Heat ≥ 4. The session that ended it: Hit.');
    assert.deepEqual([end.next, end.finish], [null, 'The recipe is complete.']);
    const free = model(press(startDryRunStep(dryRun), 'blast', 'blast')).end;
    assert.equal(free.detail, 'Success rule met: Heat ≥ 4. The action that ended it: No check.');
  });

  it('reads every failure finish line', () => {
    const single = preview(
      oneStep((json) => (json.iterative.step.success = [atLeast('heat', 99)]))
    );
    const one = single.model(pressUntil(startDryRunStep(single.dryRun), 'stoke')).end;
    assert.deepEqual(
      [one.title, one.detail, one.produce, one.finish],
      [
        'Crafting failed',
        'Failure rule met: Fuel ≤ 0. The session that ended it: No check.',
        'Produces Slag:',
        'Crafting failed. Restart to try again.',
      ]
    );
    const first = preview(
      twoSteps((json) => (json.steps[0].iterative.success = [atLeast('heat', 99)]))
    );
    const earlyModel = first.model(pressUntil(startDryRunStep(first.dryRun), 'stoke'));
    assert.equal(earlyModel.steps[0].tone, 'danger');
    const early = earlyModel.end;
    assert.deepEqual(
      [early.title, early.produce, early.finish, early.next],
      [
        'Step 1 failed',
        'Produces nothing.',
        'Step 1 failed, so step 2 doesn’t start. Restart to try again.',
        null,
      ]
    );
    const last = preview(
      twoSteps((json) => (json.steps[1].iterative.success = [atLeast('heat', 99)]))
    );
    const second = nextDryRunStep(
      pressUntil(press(startDryRunStep(last.dryRun), 'blast'), 'stoke')
    );
    const late = last.model(pressUntil(startDryRunStep(second), 'stoke')).end;
    assert.equal(late.finish, 'Step 2 failed. Restart to try again.');
  });

  it('reads a non-final success with no group as the next step', () => {
    const { dryRun, model } = preview(twoSteps((json) => (json.steps[0].resultGroups = [])));
    const end = model(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    assert.deepEqual([end.produce, end.items], ['Nothing is produced. Step 2 is next.', []]);
  });
});

describe('the end of a step that rests (issue 3081)', () => {
  const resting = (rest) => (json) => (json.steps[0].iterative.rest = rest);
  const endOf = (draft) => {
    const { dryRun, model } = preview(draft);
    return model(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
  };

  it('states the rest after the success, its name as authored, and the dry run never waits', () => {
    const end = endOf(twoSteps(resting({ time: { days: 1, hours: 18 }, label: 'Tempering' })));
    const sentence = 'Then it rests 1 day 18 hours (Tempering) before the result is ready.';
    assert.equal(end.rest, sentence);
    assert.equal(
      end.detail,
      `Success rule met: Heat ≥ 4. The session that ended it: No check. ${sentence}`
    );
    assert.deepEqual([end.kind, end.next], ['success', { label: 'Start step 2' }]);
  });

  it('reads every unit, singular at one, and an unnamed rest as Resting', () => {
    const time = { years: 2, months: 1, days: 3, hours: 1, minutes: 30 };
    assert.equal(
      endOf(twoSteps(resting({ time, label: '' }))).rest,
      'Then it rests 2 years 1 month 3 days 1 hour 30 minutes (Resting) before the result is ready.'
    );
    assert.equal(
      endOf(twoSteps(resting({ time: { minutes: 1, years: 1 }, label: 'Cold Soak' }))).rest,
      'Then it rests 1 year 1 minute (Cold Soak) before the result is ready.'
    );
  });

  it('states no rest after a failure, a zero rest or none, leaving the end as it was', () => {
    const failing = twoSteps((json) => {
      json.steps[0].iterative.success = [atLeast('heat', 99)];
      json.steps[0].iterative.rest = { time: { days: 1 }, label: 'Tempering' };
    });
    const failed = endOf(failing);
    assert.equal(failed.kind, 'failure');
    assert.equal(Object.hasOwn(failed, 'rest'), false);
    const zero = endOf(twoSteps(resting({ time: { days: 0 }, label: 'Tempering' })));
    assert.deepEqual(zero, endOf(twoSteps()));
    assert.equal(Object.hasOwn(zero, 'rest'), false);
  });
});

describe('the rest on a later step, and the words of each unit (QE gap, issue 3081)', () => {
  /** The end of the step at `index`, walking step 1 to a success first; step 2 needs one stoke. */
  const endAt = (draft, index) => {
    const { dryRun, model } = preview(draft);
    let dry = pressUntil(startDryRunStep(dryRun), 'stoke');
    if (index === 1) dry = pressUntil(startDryRunStep(nextDryRunStep(dry)), 'stoke');
    return model(dry).end;
  };
  const stepTwoEasy = (json) => (json.steps[1].iterative.success = [atLeast('heat', 1)]);

  it('reads the rest of the step that ended, not step 1’s', () => {
    const second = twoSteps((json) => {
      stepTwoEasy(json);
      json.steps[1].iterative.rest = { time: { hours: 2 }, label: 'Cooling' };
    });
    assert.equal(Object.hasOwn(endAt(second, 0), 'rest'), false, 'step 1 has no rest');
    const end = endAt(second, 1);
    assert.equal(end.kind, 'success');
    assert.equal(end.rest, 'Then it rests 2 hours (Cooling) before the result is ready.');
    assert.equal(end.finish, 'The recipe is complete.');

    const first = twoSteps((json) => {
      stepTwoEasy(json);
      json.steps[0].iterative.rest = { time: { days: 1 }, label: 'Tempering' };
    });
    assert.equal(endAt(first, 0).rest.includes('Tempering'), true);
    const late = endAt(first, 1);
    assert.equal(late.kind, 'success');
    assert.equal(Object.hasOwn(late, 'rest'), false, 'step 2 does not inherit step 1’s rest');
    assert.equal(late.detail.includes('rests'), false);
  });

  it('reads a blank or whitespace-only name as Resting, and trims a padded one', () => {
    const rests = (label) =>
      endAt(
        twoSteps((json) => (json.steps[0].iterative.rest = { time: { hours: 1 }, label })),
        0
      ).rest;
    assert.equal(
      rests(' '.repeat(3)),
      'Then it rests 1 hour (Resting) before the result is ready.'
    );
    assert.equal(
      rests('  Tempering '),
      'Then it rests 1 hour (Tempering) before the result is ready.'
    );
    assert.equal(
      endAt(
        twoSteps((json) => (json.steps[0].iterative.rest = { time: { hours: 1 } })),
        0
      ).rest,
      'Then it rests 1 hour (Resting) before the result is ready.',
      'a rest with no label key at all'
    );
  });

  it('keeps the case the GM typed in the sentence and the detail', () => {
    const end = endAt(
      twoSteps(
        (json) => (json.steps[0].iterative.rest = { time: { minutes: 5 }, label: 'COLD soak' })
      ),
      0
    );
    assert.match(end.rest, /\(COLD soak\)/);
    assert.ok(end.detail.endsWith(end.rest));
  });

  it('words each unit singular at one and plural from two, with no zero unit', () => {
    const cases = [
      [{ years: 1 }, '1 year'],
      [{ years: 2 }, '2 years'],
      [{ months: 1 }, '1 month'],
      [{ months: 2 }, '2 months'],
      [{ days: 1 }, '1 day'],
      [{ days: 2 }, '2 days'],
      [{ hours: 1 }, '1 hour'],
      [{ hours: 2 }, '2 hours'],
      [{ minutes: 1 }, '1 minute'],
      [{ minutes: 2 }, '2 minutes'],
      [
        { minutes: 5, hours: 5, days: 5, months: 5, years: 5 },
        '5 years 5 months 5 days 5 hours 5 minutes',
      ],
      [{ minutes: 1, days: 0, hours: 1 }, '1 hour 1 minute'],
    ];
    for (const [time, words] of cases) {
      const end = endAt(
        twoSteps((json) => (json.steps[0].iterative.rest = { time, label: 'X' })),
        0
      );
      assert.equal(end.rest, `Then it rests ${words} (X) before the result is ready.`);
    }
  });

  it('draws the rest of a final success beside the finish line', () => {
    const { dryRun, model } = preview(
      oneStep((json) => (json.iterative.step.rest = { time: { days: 3 }, label: 'Curing' }))
    );
    const end = model(pressUntil(startDryRunStep(dryRun), 'stoke')).end;
    assert.equal(end.rest, 'Then it rests 3 days (Curing) before the result is ready.');
    assert.equal(end.finish, 'The recipe is complete.');
    assert.equal(end.next, null);
  });
});

const REWARDS = [
  { kind: 'currency', unit: 'gp', quantity: 10 },
  { kind: 'knowledge', recipeId: 'r-lore' },
  { componentId: 'nail', quantity: 1, quantityFormula: '1d4' },
  {
    chooser: 'playerChooses',
    awardStrategy: 'anyOne',
    alternatives: [
      { componentId: 'blade', quantity: 1 },
      { componentId: 'axe', quantity: 1 },
    ],
  },
  {
    chooser: 'rolled',
    awardStrategy: 'upTo',
    awardCount: 2,
    alternatives: [{ componentId: 'nail', quantity: 3 }],
  },
];

describe('Produced', () => {
  it('lists each selected group as authored, once, by step', () => {
    const { dryRun, model } = preview(oneStep(() => {}, { rewards: REWARDS }));
    assert.deepEqual(model(dryRun).produced, {
      title: 'Produced',
      items: [],
      empty: 'Nothing yet.',
    });
    const produced = model(pressUntil(startDryRunStep(dryRun), 'stoke')).produced;
    assert.deepEqual(
      produced.items.map(({ kind, text, amount, members }) => [
        kind,
        text,
        amount,
        members?.map((member) => member.text),
      ]),
      [
        ['component', '1× Blade', '1', undefined],
        ['currency', 'Gold', '10 Gold', undefined],
        ['knowledge', 'Forge Lore', 'Recipe knowledge', undefined],
        ['component', '1d4× Nail', '1d4', undefined],
        ['group', 'The crafter chooses one of…', 'Blade · Axe', ['1× Blade', '1× Axe']],
        ['group', 'Up to 2 of these, by roll', 'Nail', ['3× Nail']],
      ]
    );
    assert.equal(produced.items[0].sub, '');
  });

  it('lists a failure group, and names each step on a multi-step recipe', () => {
    const { dryRun, model } = preview(
      twoSteps((json) => (json.steps[1].iterative.success = [atLeast('heat', 99)]))
    );
    const second = nextDryRunStep(pressUntil(press(startDryRunStep(dryRun), 'blast'), 'stoke'));
    const failed = model(pressUntil(startDryRunStep(second), 'stoke')).produced;
    assert.equal(failed.title, 'Produced so far');
    assert.deepEqual(
      failed.items.map(({ text, sub }) => [text, sub]),
      [
        ['1× Blade', 'Step 1'],
        ['1× Slag', 'Step 2'],
      ]
    );
  });
});

describe('the route strip', () => {
  it('reads C7 tiers labelled Produces, with Now on the tier the state selects', () => {
    const { dryRun, model } = preview(twoSteps());
    const produces = model(dryRun).produces;
    assert.equal(produces.label, 'Produces');
    assert.deepEqual(
      produces.tiers.map(({ id, name, yields }) => [
        id,
        name,
        yields.map((item) => [item.name, item.quantity]),
      ]),
      [
        ['s0-fine', 'Fine', [['Blade', '×2']]],
        ['s0-plain', 'Plain', [['Blade', '×1']]],
        ['iterative-next-step', 'Step 2 starts', []],
      ],
      'a set that produces nothing is no tier'
    );
    assert.equal(produces.reachedId, 's0-plain');
    const ended = model(pressUntil(startDryRunStep(dryRun), 'stoke')).produces;
    assert.equal(ended.reachedId, null);
  });

  it('never marks the next step’s start as Now', () => {
    const { dryRun, model } = preview(twoSteps((json) => (json.steps[0].resultGroups = [])));
    const produces = model(dryRun).produces;
    assert.deepEqual(
      produces.tiers.map(({ id }) => id),
      ['iterative-next-step']
    );
    assert.equal(produces.reachedId, null);
    assert.doesNotMatch(produces.tiers[0].props.title, /now/i, 'nor its title');
  });

  it('reads a reward by its amount and a choice group by its members', () => {
    const { dryRun, model } = preview(oneStep(() => {}, { rewards: REWARDS }));
    const ys = model(dryRun).produces.tiers.flatMap((tier) => tier.yields);
    assert.equal(ys.find((item) => item.name === 'Gold').quantity, '10 Gold');
    const group = ys.find((item) => item.name === 'The crafter chooses one of…');
    assert.deepEqual([group.detail, group.quantity], ['1× Blade · 1× Axe', null], 'members once');
  });

  it('draws no tier when nothing is set to be produced', () => {
    const { dryRun, model } = preview(oneStep((json) => (json.resultGroups = [])));
    const produces = model(dryRun).produces;
    assert.deepEqual([produces.tiers, produces.empty], [[], 'Nothing is set to be produced.']);
  });
});

describe('the dry run’s dice', () => {
  it('building the model draws nothing from the dry run’s twister', () => {
    let draws = 0;
    class Twister {
      random() {
        draws += 1;
        return 0.5;
      }
    }
    const draft = oneStep(addEdge('5 + 1d6'));
    const sys = system();
    const terms = dryRunTerms(draft, sys);
    const plan = previewCheckPlan({ terms, system: sys, actor: IDRIN });
    const build = (dryRun) => iterativePreviewModel({ dryRun, draft, system: sys, plan, localize });
    const previous = globalThis.CONFIG;
    let uniform = 0;
    Object.assign(globalThis, { CONFIG: { Dice: { randomUniform: () => (uniform += 1) && 0.5 } } });
    try {
      const ready = createDryRun({ terms, actor: IDRIN, seed: 7, Twister });
      build(ready);
      assert.equal(draws, 0, 'the ready face draws no start die');
      const running = startDryRunStep(ready);
      const started = draws;
      build(running);
      assert.equal(draws, started, 'the cards draw no effect die');
    } finally {
      Object.assign(globalThis, { CONFIG: previous });
    }
    assert.equal(uniform, 0, 'nor any die from Foundry’s own generator');
  });
});

describe('the active statuses and a step’s pre-start rules (issue 3089)', () => {
  /** The library with `glowing`, which `glow` applies until it is removed. */
  function glowLibrary() {
    const lib = library();
    lib.statuses = [{ id: 'glowing', label: 'Glowing', description: 'It glows.', maxStacks: 1 }];
    const glow = { id: 'glow', when: { combine: 'all' }, op: 'apply', amount: '' };
    lib.actions.push(
      action('glow', { effects: [{ ...glow, target: { kind: 'status', statusId: 'glowing' } }] })
    );
    return lib;
  }
  const isGlowing = Object.freeze({ source: 'status', op: 'in', statusIds: ['glowing'] });
  const listRuleFact = (model) =>
    model.goal.facts.find((fact) => fact.kind === 'success' && !/Heat/.test(fact.value));

  it('draws no statuses row when the library has no status', () => {
    const { dryRun, model } = preview(oneStep());
    assert.equal(model(dryRun).statuses, null);
    assert.equal(model(startDryRunStep(dryRun)).statuses, null);
  });

  it('reads the statuses row on every face, none active before a status is applied', () => {
    const { dryRun, model } = preview(oneStep(), { sys: system(glowLibrary()) });
    assert.deepEqual(model(dryRun).statuses, []);
    const glowing = model(press(startDryRunStep(dryRun), 'glow')).statuses;
    assert.deepEqual(
      glowing.map(({ statusId, text, title }) => [statusId, text, title]),
      [['glowing', 'Glowing', 'It glows.']]
    );
  });

  it('judges a later step’s pre-start rules against the statuses it carries', () => {
    const draft = twoSteps((json) => {
      json.steps[1].iterative.success = [...json.steps[1].iterative.success, isGlowing];
    });
    const { dryRun, model } = preview(draft, { sys: system(glowLibrary()) });
    const ended = pressUntil(press(startDryRunStep(dryRun), 'glow', 'blast'), 'stoke');
    assert.deepEqual([ended.phase, ended.ended.kind], ['ended', 'success']);
    const ready = model(nextDryRunStep(ended));
    assert.equal(ready.phase, 'ready');
    assert.equal(listRuleFact(ready).holds, true, 'the carried status holds before the start');
    assert.deepEqual(
      ready.statuses.map((chip) => chip.statusId),
      ['glowing']
    );
  });

  it('reads a status rule that holds while none of its statuses is active', () => {
    const lib = glowLibrary();
    lib.statuses.push({ id: 'chilled', label: 'Chilled', maxStacks: 1 });
    const neither = { source: 'status', op: 'notIn', statusIds: ['glowing', 'chilled'] };
    const draft = oneStep((json) => {
      json.iterative.step.success = [...json.iterative.step.success, neither];
    });
    const { dryRun, model } = preview(draft, { sys: system(lib) });
    const fact = listRuleFact(model(startDryRunStep(dryRun)));
    assert.equal(fact.holds, true);
    assert.match(fact.value, /Neither Glowing nor Chilled is active/);
  });

  it('judges a first step’s pre-start circumstance rule against the circumstance it starts in', () => {
    const lib = library();
    lib.circumstances = {
      enabled: true,
      startId: 'normal',
      roll: '1d100',
      list: [
        {
          id: 'normal',
          label: 'Normal',
          tint: null,
          range: { min: 1, max: 60 },
          next: null,
          checkBonus: 0,
        },
        {
          id: 'poor',
          label: 'Poor',
          tint: null,
          range: { min: 61, max: null },
          next: null,
          checkBonus: 0,
        },
      ],
    };
    const inNormal = { source: 'circumstance', op: 'in', circumstanceIds: ['normal'] };
    const draft = oneStep((json) => {
      json.iterative.step.success = [...json.iterative.step.success, inNormal];
    });
    const { dryRun, model } = preview(draft, { sys: system(lib) });
    assert.equal(listRuleFact(model(dryRun)).holds, true, 'the start circumstance holds');
  });
});

describe('the circumstance picker, the ledger’s bonus and the log (issue 3090)', () => {
  const entry = (id, label, range, extra = {}) => ({
    id,
    label,
    tint: null,
    range,
    next: null,
    checkBonus: 0,
    ...extra,
  });
  /** Normal 1–60 and Good 61–100 at +2, starting Normal; Poor at −2 only ever picked. */
  function circumstanceLibrary(enabled = true) {
    const lib = library();
    lib.circumstances = {
      enabled,
      startId: 'normal',
      roll: '1d100',
      list: [
        entry('normal', 'Normal', { min: 1, max: 60 }, { description: 'The forge burns steady.' }),
        entry('good', 'Good', { min: 61, max: 100 }, { checkBonus: 2 }),
        entry('poor', 'Poor', null, { checkBonus: -2, description: 'The coal is wet.' }),
      ],
    };
    return lib;
  }
  /** A twister answering 0.5, so the d100 reads 50 and every advance picks Normal. */
  class Half {
    random() {
      return 0.5;
    }
  }
  const running = (sys) => {
    const { dryRun, model } = preview(oneStep(), { sys });
    return {
      dryRun: startDryRunStep({ ...dryRun, rollDie: createPreviewRollDie(7, Half) }),
      model,
    };
  };

  it('offers the step’s circumstances while running, each described, the one in force picked', () => {
    const { dryRun, model } = running(system(circumstanceLibrary()));
    assert.deepEqual(model(dryRun).circumstance, {
      label: 'Circumstance',
      value: 'normal',
      options: [
        { value: 'normal', label: 'Normal', hint: 'The forge burns steady.' },
        { value: 'good', label: 'Good', hint: '' },
        { value: 'poor', label: 'Poor', hint: 'The coal is wet.' },
      ],
    });
    assert.equal(model(setDryRunCircumstance(dryRun, 'poor')).circumstance.value, 'poor');
  });

  it('offers no picker before the start or while circumstances are off', () => {
    const { dryRun, model } = preview(oneStep(), { sys: system(circumstanceLibrary()) });
    assert.equal(model(dryRun).circumstance, null);
    const off = running(system(circumstanceLibrary(false)));
    assert.equal(off.model(off.dryRun).circumstance, null);
  });

  it('states a rolled check’s bonus in the ledger, summed under sum/over', () => {
    const { dryRun, model } = running(system(circumstanceLibrary()));
    const good = setDryRunCircumstance(dryRun, 'good');
    const rolled = { ...HIT, value: 14, circumstanceBonus: 2 };
    const read = model(
      takeDryRunAction(good, 'hammer', rolled, { checkResult: { mode: 'chosen' } })
    );
    const { check, circumstance } = read.last.ledger;
    assert.equal(check.ledgerBonus, 2);
    assert.equal(check.ledgerText, 'Hit · 12 + 2 Good = 14');
    assert.equal(check.text, 'Hit · 14', 'the sessions table keeps the plain reading');
    assert.deepEqual(circumstance, { id: 'good', label: 'Good' });
  });

  it('names each session’s circumstance in the log, and its next one', () => {
    const { dryRun, model } = running(system(circumstanceLibrary()));
    const read = model(press(setDryRunCircumstance(dryRun, 'poor'), 'stoke', 'stoke'));
    assert.deepEqual(
      read.sessions.rows.map((row) => [row.circumstance.label, row.nextCircumstance.label]),
      [
        ['Normal', 'Normal'],
        ['Poor', 'Normal'],
      ]
    );
  });
});

const STEADY_HAND = Object.freeze({
  id: 'steady',
  name: 'Steady hand',
  path: 'abilities.str.mod',
  op: 'gte',
  value: 4,
});
const TREAT_HINT = 'Turn on Treat as met in Setup to simulate it anyway.';
const requiring = (json) => {
  json.iterative.prerequisiteIds = ['steady'];
  for (const step of json.steps ?? []) step.iterative.success = [atLeast('heat', 2)];
};

describe('the requirements and Start (issue 3088, D-9)', () => {
  const prerequisites = [STEADY_HAND];
  const multi = { ...system(), features: { multiStepRecipes: true } };

  it('blocks step 1’s Start while a requirement is unmet, naming the character', () => {
    const {
      dryRun: bare,
      model,
      gate,
    } = preview(twoSteps(requiring), {
      prerequisites,
      sys: multi,
    });
    const dryRun = withDryRunGate(bare, gate);
    const ready = model(dryRun);
    assert.deepEqual(
      ready.requirements.rows.map(({ id, met }) => [id, met]),
      [['steady', false]]
    );
    assert.deepEqual(
      [ready.start.disabled, ready.start.noteState, ready.start.note],
      [true, 'blocked', `Idrin doesn’t meet this recipe’s requirements. ${TREAT_HINT}`]
    );
    const treated = model(treatDryRunRequirement(dryRun, 'steady', true));
    assert.deepEqual([treated.start.disabled, treated.start.noteState], [false, 'ready']);
  });

  it('states No actor’s unmet requirements without a name', () => {
    const { dryRun, model } = preview(twoSteps(requiring), {
      prerequisites,
      actor: null,
      sys: multi,
    });
    assert.equal(
      model(dryRun).start.note,
      `With no actor, this recipe’s requirements aren’t met. ${TREAT_HINT}`
    );
  });

  it('keeps the rows on step 2, where they block nothing', () => {
    const { dryRun, model, gate } = preview(twoSteps(requiring), { prerequisites, sys: multi });
    const treated = treatDryRunRequirement(withDryRunGate(dryRun, gate), 'steady', true);
    const ended = pressUntil(startDryRunStep(treated), 'stoke');
    assert.equal(ended.ended?.kind, 'success', 'the premise: step 1 succeeded');
    const second = model({ ...nextDryRunStep(ended), treatedAsMet: [] });
    assert.equal(second.stepIndex, 1);
    assert.deepEqual(
      second.requirements.rows.map(({ id, met, treated: on }) => [id, met, on]),
      [['steady', false, false]]
    );
    assert.deepEqual([second.start.disabled, second.start.noteState], [false, 'ready']);
  });

  it('lets a legacy-only requirement the character meets start, judged on the live union', () => {
    const strong = {
      id: 'strong',
      name: 'Strong',
      getRollData: () => ({ abilities: { str: { mod: 5 } } }),
    };
    // The projection carries no legacy `characterPrerequisites`, and the world library is empty;
    // the live union holds the legacy entry.
    const { dryRun, model } = preview(twoSteps(requiring), {
      prerequisites,
      sys: multi,
      actor: strong,
    });
    const previous = globalThis.game;
    const store = {
      isSeeded: () => true,
      listCharacterPrerequisites: () => [],
      listModifiers: () => [],
    };
    Object.assign(globalThis, {
      game: { ...previous, fabricate: { getCharacterLibrariesStore: () => store } },
    });
    let ready;
    try {
      ready = model(dryRun);
    } finally {
      Object.assign(globalThis, { game: previous });
    }
    assert.deepEqual(
      ready.requirements.rows.map(({ id, met }) => [id, met]),
      [['steady', true]]
    );
    assert.deepEqual([ready.start.disabled, ready.start.noteState], [false, 'ready']);
  });

  it('reads a refused start by the character, as the blocked note does', () => {
    const { dryRun, model, gate } = preview(twoSteps(requiring), { prerequisites, sys: multi });
    const refused = model(startDryRunStep(withDryRunGate(dryRun, gate)));
    assert.equal(refused.start.refusal.text, 'Idrin doesn’t meet this recipe’s requirements.');
  });
});

describe('contributions and Modifiers in the Preview (issue 3088, D-9)', () => {
  const ORE = [{ id: 'ore', name: 'Iron ore' }];
  const withOre = (lib = library()) => {
    lib.componentRules = [
      {
        componentId: 'ore',
        rules: [{ id: 'oreEdge', counterId: 'edge', op: 'add', amount: '2', per: 'unit' }],
      },
    ];
    return { ...system(lib), components: [...COMPONENTS, ...ORE] };
  };

  it('names each counter a step start’s consumption moved, before the first press', () => {
    const draft = oneStep((json) => {
      addEdge('5')(json);
      json.ingredientSets[0].ingredientGroups[0].options[0].quantity = 3;
    });
    const { dryRun, model } = preview(draft, { sys: withOre() });
    const running = startDryRunStep(dryRun);
    assert.deepEqual(model(running).last.started, {
      before: 'Started with ',
      after: '.',
      rows: [{ counterId: 'edge', text: 'Edge 11 (Iron ore +6)', parts: true, lead: '' }],
    });
    assert.equal(model(press(running, 'stoke')).last.started, undefined, 'gone after a press');
    const plain = preview(oneStep(addEdge('5')));
    assert.equal(plain.model(startDryRunStep(plain.dryRun)).last.started, undefined);
  });

  it('applies a Modifier at attempt time, recording it on the entry', () => {
    const lib = library();
    lib.actionAdjustments = [
      {
        id: 'thrift',
        name: 'Thrift',
        op: 'subtract',
        target: 'cost',
        counterId: 'fuel',
        from: { kind: 'action', actionId: 'heave' },
        amount: '2',
        when: { combine: 'all', rules: [] },
      },
    ];
    const { dryRun, model } = preview(oneStep(), { sys: system(lib) });
    const heaved = press(startDryRunStep(dryRun), 'heave');
    assert.deepEqual(
      heaved.last.entry.paid.map(({ counterId, delta }) => [counterId, delta]),
      [['fuel', -3]]
    );
    assert.deepEqual(heaved.last.entry.adjustments, [
      { kind: 'cost', entryId: 'lift', adjustmentIds: ['thrift'] },
    ]);
    assert.equal(model(heaved).last.ledger.paid[0].label, 'Fuel −3');
  });
});

describe('a category Modifier in the Preview', () => {
  it('halves a cost for an action filed under the category in another case', () => {
    const lib = library();
    lib.actions.find((entry) => entry.id === 'heave').categories = ['smithing'];
    lib.actionAdjustments = [
      {
        id: 'half',
        name: 'Half',
        op: 'multiply',
        target: 'cost',
        counterId: 'fuel',
        from: { kind: 'category', category: 'Smithing' },
        amount: '0.5',
        when: { combine: 'all', rules: [] },
      },
    ];
    const { dryRun } = preview(oneStep(), { sys: system(lib) });
    const heaved = press(startDryRunStep(dryRun), 'heave');
    assert.deepEqual(
      heaved.last.entry.paid.map(({ counterId, delta }) => [counterId, delta]),
      [['fuel', -2.5]]
    );
    assert.deepEqual(heaved.last.entry.adjustments, [
      { kind: 'cost', entryId: 'lift', adjustmentIds: ['half'] },
    ]);
  });
});

describe('the cards’ own choices (Choose on each click)', () => {
  const COUNTED = () => ({
    ...structuredClone(ROUTED_CHECK),
    type: 'relative',
    dc: 10,
    thresholdMode: 'meet',
    evaluation: { product: 'count', pool: { die: 10, base: '6', threshold: '8', required: 2 } },
    relativeOutcomes: [
      { id: 'great', name: 'Great', success: true, dc: 2 },
      { id: 'pass', name: 'Pass', success: true, dc: 0 },
      { id: 'short', name: 'Short', success: false, dc: -2 },
    ],
    tiers: [{ id: 'zero', name: 'Zero', dc: null, adjustment: null, successes: 0 }],
  });
  const rolling = (id, extra = {}) =>
    action(id, {
      check: 'roll',
      effects: [effect(`${id}fx`, 'heat', '1', { combine: 'all', success: true })],
      ...extra,
    });
  /** The counted check, the forge actions that do not roll and the rolling `actions`. */
  const counted = (actions, edit = () => {}, unusable = []) => {
    const lib = forgeLibrary();
    lib.actions = [...lib.actions.filter((entry) => entry.check !== 'roll'), ...actions];
    const json = oneStep(edit);
    return preview(json, { sys: system(lib, COUNTED()), unusable });
  };
  const choicesOf = (ready, id) => card(ready, id).choices.map((choice) => choice.id);
  const ready = ({ dryRun, model }) => model(startDryRunStep(dryRun));

  it('gives each rolling card the tiers its own plan can take', () => {
    const read = ready(
      counted([rolling('plain'), rolling('own', { difficulty: { successes: 0 } })])
    );
    assert.deepEqual(choicesOf(read, 'plain'), ['great', 'pass', 'short']);
    assert.deepEqual(choicesOf(read, 'own'), ['great', 'pass']);
    assert.deepEqual(card(read, 'own').choices[1], {
      id: 'pass',
      name: 'Pass',
      text: 'Heat +1',
    });
    assert.deepEqual(card(read, 'stoke').choices, [], 'a card that does not roll has none');
  });

  it('follows a difficulty-tier pick and a recipe override for that action', () => {
    const read = ready(
      counted(
        [rolling('picked', { difficulty: { tierId: 'zero' } }), rolling('set'), rolling('plain')],
        (json) => {
          json.iterative.actionDifficulty = [{ actionId: 'set', difficulty: { tierId: 'zero' } }];
        }
      )
    );
    assert.deepEqual(choicesOf(read, 'picked'), ['great', 'pass']);
    assert.deepEqual(choicesOf(read, 'set'), ['great', 'pass']);
    assert.deepEqual(choicesOf(read, 'plain'), ['great', 'pass', 'short']);
  });

  it('reads a card’s tiers with no choices while the terms check is off', () => {
    const lib = { ...library(), check: { enabled: false } };
    const { dryRun, model } = preview(oneStep(), { sys: system(lib) });
    assert.deepEqual(card(ready({ dryRun, model }), 'hammer').choices, []);
  });

  describe('the key line', () => {
    const KEY =
      'Amounts that depend on the roll read Great / Pass / Short. Hover an action for details.';

    it('shows only when every rolling action has the same non-empty tiers', () => {
      const same = ready(counted([rolling('one'), rolling('two')]));
      assert.equal(same.fxKey, KEY);
      assert.equal(card(same, 'one').effect.line, 'Heat +1 / +1 / 0');
    });

    it('is empty with the check off, with no rolling action and with differing lists', () => {
      const none = ready(counted([]));
      assert.equal(none.fxKey, '');
      const off = ready(
        preview(oneStep(), { sys: system({ ...library(), check: { enabled: false } }) })
      );
      assert.equal(off.fxKey, '');
      const differ = ready(
        counted([rolling('plain'), rolling('own', { difficulty: { successes: 0 } })])
      );
      assert.equal(differ.fxKey, '');
    });

    it('is empty for two custom picks whose tiers differ, and for an action with no tier', () => {
      const lib = forgeLibrary();
      const hammer = (id, successes) => rolling(id, { difficulty: { successes } });
      lib.actions = lib.actions.filter((entry) => entry.check !== 'roll');
      lib.actions.push(hammer('a', 0), hammer('b', 1));
      const sys = system(lib, COUNTED());
      const { dryRun, model } = preview(oneStep(), { sys });
      assert.equal(ready({ dryRun, model }).fxKey, '', 'a shared tier no longer makes a key');
      const blank = counted([rolling('plain'), rolling('void')], undefined, ['void']);
      const read = ready(blank);
      assert.deepEqual(card(read, 'void').choices, []);
      assert.equal(read.fxKey, '', 'an action with no tier counts as differing');
    });

    it('collapses a card to its amounts only while the key shows, else names its tiers', () => {
      const keyed = ready(counted([rolling('plain')]));
      assert.equal(card(keyed, 'plain').effect.line, 'Heat +1 / +1 / 0');
      const split = ready(
        counted([rolling('plain'), rolling('own', { difficulty: { successes: 0 } })])
      );
      assert.equal(
        card(split, 'plain').effect.line,
        'Great: Heat +1 · Pass: Heat +1 · Short: No change'
      );
      assert.equal(card(split, 'own').effect.line, 'Heat +1');
    });
  });
});
