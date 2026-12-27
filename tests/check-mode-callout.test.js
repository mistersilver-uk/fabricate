/** The roll section's mode callout. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import {
  CHECK_MODE_KEYS,
  checkModeKey,
  describeCheckMode,
} from '../src/ui/svelte/apps/manager/checks/checkModeCallout.js';
import { gatheringModeOptions } from '../src/ui/svelte/apps/manager/gatheringModeOptions.js';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';

const ROUTE_MODEL = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';
const LANG = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));

const MODE = 'FABRICATE.Admin.Manager.Checks.Mode';
const factKey = (described, id) => described.facts.find((entry) => entry.id === id).value.key;

/** Every (activity, mode) pair the Checks Studio can render. */
const REACHABLE = [
  ['crafting', 'simple', ''],
  ['crafting', 'routedByIngredients', ''],
  ['crafting', 'routedByCheck', ''],
  ['crafting', 'progressive', ''],
  ['crafting', 'iterative', ''],
  // No `['crafting', 'alchemy', 'none']`.
  ['crafting', 'alchemy', 'simple'],
  ['crafting', 'alchemy', 'tiered'],
  ['salvage', 'simple', ''],
  ['salvage', 'progressive', ''],
  ['salvage', 'routed', ''],
  ['gathering', 'd100', ''],
  ['gathering', 'simple', ''],
  ['gathering', 'progressive', ''],
  ['gathering', 'routed', ''],
];

function lookup(key) {
  return key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), LANG);
}

test('every mode the studio can render is described', () => {
  for (const [activity, mode, alchemyCheckMode] of REACHABLE) {
    const described = describeCheckMode({ activity, mode, alchemyCheckMode, outcomeCount: 5 });
    assert.ok(
      described,
      `${activity}/${mode}${alchemyCheckMode ? `/${alchemyCheckMode}` : ''} has no callout, so ` +
        'the roll section would open with nothing saying what the mode does'
    );
    assert.ok(described.title.fallback.length > 0, `${described.key} has no title`);
    assert.ok(
      described.body.fallback.length > 40,
      `${described.key} has no explanation worth the name`
    );
    // An iterative check's results are each action's effects, so its third fact is the
    // difficulty each action picks.
    assert.deepEqual(
      described.facts.map((entry) => entry.id),
      ['check', 'outcomes', mode === 'iterative' ? 'difficulty' : 'results'],
      `${described.key} does not state the prototype's three facts`
    );
  }
});

test('no entry describes a mode nothing can select', () => {
  const reachable = new Set(
    REACHABLE.map(([activity, mode, alchemyCheckMode]) =>
      checkModeKey({ activity, mode, alchemyCheckMode })
    )
  );
  for (const key of CHECK_MODE_KEYS) {
    assert.ok(reachable.has(key), `"${key}" describes a mode this studio cannot render`);
  }
});

test('an unrenderable pair describes nothing rather than describing the wrong mode', () => {
  assert.equal(describeCheckMode({ activity: 'gathering', mode: 'routedByCheck' }), null);
  assert.equal(describeCheckMode({ activity: 'crafting', mode: 'd100' }), null);
  assert.equal(describeCheckMode({}), null);
});

test('the two alchemy check shapes state OPPOSITE check facts', () => {
  // Pinned because the `Check ·` fact is exactly what sent a GM looking for an off switch: alchemy
  // simple read `Required` while carrying a perfectly good off state.
  const simple = describeCheckMode({
    activity: 'crafting',
    mode: 'alchemy',
    alchemyCheckMode: 'simple',
  });
  const tiered = describeCheckMode({
    activity: 'crafting',
    mode: 'alchemy',
    alchemyCheckMode: 'tiered',
  });
  assert.equal(
    factKey(simple, 'check'),
    `${MODE}.StateOptional`,
    'alchemy simple can be switched off, so its callout must not claim the mode requires it'
  );
  assert.equal(
    factKey(tiered, 'check'),
    `${MODE}.StateRequired`,
    'alchemy tiered routes result groups by outcome tier and cannot resolve without a roll'
  );
  assert.equal(simple.body.key, `${MODE}.AlchemySimpleBody`, 'and so must its explanation');
});

test('the alchemy OFF state is not a callout at all', () => {
  assert.equal(
    describeCheckMode({ activity: 'crafting', mode: 'alchemy', alchemyCheckMode: 'none' }),
    null,
    'its route renders the shared switched-off panel, which has no roll section to open'
  );
});

test('the outcome-tier fact carries the authored count, not a literal placeholder', () => {
  const described = describeCheckMode({
    activity: 'crafting',
    mode: 'routedByCheck',
    outcomeCount: 5,
  });
  const outcomes = described.facts.find((entry) => entry.id === 'outcomes');
  assert.equal(outcomes.value.fallback, lookup(outcomes.value.key));
  assert.equal(outcomes.data.count, '5');
});

test("gathering's routed and progressive modes are live and state their own behaviour", () => {
  for (const mode of ['routed', 'progressive']) {
    const described = describeCheckMode({ activity: 'gathering', mode });
    assert.match(described.body.key, /\.Checks\.Mode\.Gathering(Routed|Progressive)Body$/);
    assert.notEqual(described.icon, 'fas fa-clock', `${described.key} is not presented as pending`);
    assert.equal(factKey(described, 'check'), `${MODE}.StateRequired`);
  }
  assert.equal(
    describeCheckMode({ activity: 'gathering', mode: 'progressive' }).body.key,
    `${MODE}.GatheringProgressiveBody`
  );
});

test('no mode reports a dormant state', () => {
  for (const [activity, mode, alchemyCheckMode] of REACHABLE) {
    const described = describeCheckMode({ activity, mode, alchemyCheckMode });
    assert.ok(!Object.hasOwn(described, 'dormant'), `${described.key} carries a dormant flag`);
  }
});

test('gathering d100 is live, and says the roll is not authored here', () => {
  const described = describeCheckMode({ activity: 'gathering', mode: 'd100' });
  assert.equal(factKey(described, 'check'), `${MODE}.StateFixedD100`);
});

test("gathering Simple's facts follow its optional check, and no other mode's do", () => {
  const simple = (checkOn) => describeCheckMode({ activity: 'gathering', mode: 'simple', checkOn });
  const facts = (described) => described.facts.map((entry) => entry.value.key);
  assert.deepEqual(facts(simple(true)), [
    `${MODE}.StateOptional`,
    `${MODE}.OutcomesPassFail`,
    `${MODE}.ResultsSuccessFailure`,
  ]);
  assert.deepEqual(facts(simple(false)), [
    `${MODE}.StateOff`,
    `${MODE}.OutcomesNoRoll`,
    `${MODE}.ResultsSuccessSet`,
  ]);
  assert.deepEqual(facts(simple(undefined)), facts(simple(true)), 'on unless said off');
  for (const lines of [simple(false).facts.flatMap((entry) => [entry.label, entry.value])]) {
    for (const { key, fallback } of lines) assert.equal(fallback, lookup(key), key);
  }
  for (const [activity, mode, alchemyCheckMode] of REACHABLE) {
    if (activity === 'gathering' && mode === 'simple') continue;
    const read = (checkOn) => describeCheckMode({ activity, mode, alchemyCheckMode, checkOn });
    assert.deepEqual(facts(read(false)), facts(read(true)), `${activity}:${mode}`);
  }
});

for (const outcomeCount of [0, 1, 2]) {
  test(`every localization key the callout can ask for exists in lang/en.json at ${outcomeCount} tiers`, () => {
    for (const [activity, mode, alchemyCheckMode] of REACHABLE) {
      const described = describeCheckMode({ activity, mode, alchemyCheckMode, outcomeCount });
      const keys = [
        described.title.key,
        described.body.key,
        ...described.facts.flatMap((entry) => [entry.label.key, entry.value.key]),
      ];
      for (const key of keys) {
        assert.equal(typeof lookup(key), 'string', `${key} is missing from lang/en.json`);
      }
    }
  });
}

test('every fallback the callout carries is the wording lang/en.json holds under its key', () => {
  for (const outcomeCount of [0, 1, 2]) {
    for (const [activity, mode, alchemyCheckMode] of REACHABLE) {
      const described = describeCheckMode({ activity, mode, alchemyCheckMode, outcomeCount });
      const lines = [
        described.title,
        described.body,
        ...described.facts.flatMap((entry) => [entry.label, entry.value]),
      ];
      for (const { key, fallback } of lines) {
        assert.equal(fallback, lookup(key), `${key} has drifted from lang/en.json`);
      }
    }
  }
});

test('the outcome-tier fact reads singular at exactly one tier and plural at 0 and 2', () => {
  const expected = [
    [0, 'OutcomesTiers', '0'],
    [1, 'OutcomesTier', '1'],
    [2, 'OutcomesTiers', '2'],
  ];
  for (const [outcomeCount, keyName, count] of expected) {
    const described = describeCheckMode({
      activity: 'crafting',
      mode: 'routedByCheck',
      outcomeCount,
    });
    const outcomes = described.facts.filter((entry) => entry.id === 'outcomes');
    assert.equal(outcomes.length, 1, 'the fact id stays outcomes');
    assert.ok(outcomes[0].value.key.endsWith(`.Checks.Mode.${keyName}`), outcomes[0].value.key);
    assert.equal(outcomes[0].data.count, count);
  }
});

// The `Check ·` fact reads Optional exactly where the rail draws a live switch: an
// iterative check has one, in its library, and states its difficulty per action instead.
test('every crafting and salvage callout reads Optional exactly where its activation is optional', async () => {
  const compiler = createSvelteModuleCompiler('fabricate-check-mode-activation-');
  try {
    const { createChecksRouteModel } = await compiler.loadWithClosure(ROUTE_MODEL);
    const rows = REACHABLE.filter(([activity]) => activity !== 'gathering');
    for (const [activity, mode, alchemyCheckMode] of rows) {
      const system = {
        id: 'sys',
        resolutionMode: activity === 'crafting' ? mode : 'simple',
        salvageResolutionMode: activity === 'salvage' ? mode : 'simple',
        alchemy: { checkMode: alchemyCheckMode || 'none' },
        iterative: { actions: [] },
      };
      const { checkActivation } = createChecksRouteModel({
        selectedSystem: () => system,
        gatheringResolutionMode: () => 'd100',
      });
      const described = describeCheckMode({ activity, mode, alchemyCheckMode });
      const check = described.facts.find((entry) => entry.id === 'check').value;
      assert.equal(
        check.key === `${MODE}.StateOptional`,
        checkActivation[activity].optional,
        `${described.key} reads ${check.key} beside an activation that is ` +
          `${checkActivation[activity].optional ? '' : 'not '}optional`
      );
    }
    const iterative = describeCheckMode({ activity: 'crafting', mode: 'iterative' });
    const difficulty = iterative.facts.find((entry) => entry.id === 'difficulty');
    assert.equal(difficulty.value.key, `${MODE}.StatePerAction`);
    assert.equal(difficulty.label.key, `${MODE}.FactDifficulty`);
  } finally {
    compiler.cleanup();
  }
});

test('each gathering mode shows the icon its mode card shows', () => {
  assert.equal(gatheringModeOptions.length, 4);
  for (const { value, icon } of gatheringModeOptions) {
    assert.equal(describeCheckMode({ activity: 'gathering', mode: value }).icon, icon, value);
  }
});
