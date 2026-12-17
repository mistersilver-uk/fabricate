/**
 * The iterative run presentation pinned whole: `{ iterative, derivedStatus, stepLabel }`
 * for each lab state a Journal draws, held against a golden recorded once on the pre-split source
 * and re-recorded under the keyed `game.i18n`, so its copy reads as keys and slots, never wording;
 * plus coverage assertions that every presented field is non-trivial in at least one entry.
 * `WRITE_BASELINE=1` records the fixture and refuses to overwrite an existing one.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { iterativeRunFields } from '../../src/ui/presenters/iterative/iterativeRunPresentation.js';
import {
  WORKPIECE_GM,
  WORKPIECE_NOW,
  WORKPIECE_PLAYER,
  installWorkpieceEnv,
  workpieceActor,
  workpieceContent,
  workpieceKeyedLocalize as localize,
  workpieceModel,
  workpieceRuns,
} from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';
import { assertMatchesBaseline } from '../helpers/markupBaseline.js';
import { makeGetFlag, seedFabricateFlag } from '../view-lab/world/labFlags.js';
import { ITERATIVE_SCENARIOS } from '../view-lab/world/labIterativeRuns.js';
import { seedSupplyEntries } from '../view-lab/world/labIterativeSupply.js';

let restore;
before(() => {
  installWorkpieceEnv();
  restore = installKeyedI18n({ fillSlots: true });
});
after(() => restore());

const FIXTURE = fileURLToPath(
  new URL('../fixtures/iterativeRunPresentationGolden.json', import.meta.url)
);
const LATER = WORKPIECE_NOW + 86_400;
const HIDDEN = ['iw-r-veiled'];
const MISSING = ['iw-r-longsword'];

/** The builder lists nothing without an actor, so this reads the run's fields with none directly. */
function withoutActor(state, options) {
  const { content, system } = workpieceContent(options.iterative);
  const { active } = workpieceRuns(state, content.systems);
  const run = active[ITERATIVE_SCENARIOS[state].runId];
  const model = workpieceModel(state, { ...options, localize });
  const recipe = content.recipes.find((entry) => entry.id === run.recipeId) ?? null;
  return iterativeRunFields({
    run,
    model,
    actor: null,
    viewer: WORKPIECE_PLAYER,
    system,
    recipe,
    localize,
    checkLabel: null,
    worldTime: WORKPIECE_NOW,
  });
}

/** An actor holding the lab's supply entry and, as its flags, the active runs the anchor derives from. */
const supplyActor = (iterative, entry = null) => {
  const actor = workpieceActor();
  seedSupplyEntries([actor], iterative);
  if (entry) seedFabricateFlag(actor, ['fabricate', 'sessionSupply'], { 'lab-ironworks': entry });
  const { content } = workpieceContent(iterative);
  const { active } = workpieceRuns('iterative-cards', content.systems);
  seedFabricateFlag(actor, ['fabricate', 'craftingRuns'], { active });
  actor.getFlag = makeGetFlag(actor);
  return actor;
};
const withSupply = (iterative, { entry, ...options } = {}) => ({
  iterative,
  actor: supplyActor(iterative, entry),
  ...options,
});
const DRAINED = { available: 0, accruedThrough: WORKPIECE_NOW - 3600 };

/** `[key, state, options]`: every entry built over a lab state, keyed distinctly. */
const ENTRIES = [
  ['iterative-list', 'iterative-list'],
  ['iterative-fresh', 'iterative-fresh'],
  ['iterative-cards', 'iterative-cards'],
  ['iterative-no-action', 'iterative-no-action'],
  ['iterative-starting', 'iterative-starting'],
  ['iterative-routes', 'iterative-routes'],
  ['iterative-failed', 'iterative-failed'],
  ['iterative-single', 'iterative-single'],
  ['iterative-waiting', 'iterative-waiting'],
  ['iterative-unsupported', 'iterative-unsupported'],
  ['iterative-redacted', 'iterative-redacted', { hidden: HIDDEN }],
  ['iterative-gm', 'iterative-gm', { viewer: WORKPIECE_GM }],
  ['iterative-resting', 'iterative-resting', { iterative: 'resting' }],
  ['iterative-rest-due', 'iterative-rest-due', { iterative: 'restDue' }],
  ['iterative-rest-ahead', 'iterative-rest-ahead', { iterative: 'restAhead' }],
  ['iterative-statuses', 'iterative-statuses', { iterative: 'statuses' }],
  ['iterative-circumstance-working', 'iterative-circumstance-working'],
  ['iterative-circumstance-follow', 'iterative-circumstance-follow'],
  ['iterative-circumstance-rolled', 'iterative-circumstance-rolled'],
  ['iterative-circumstance-ended', 'iterative-circumstance-ended'],
  ['iterative-circumstance-resting', 'iterative-circumstance-resting', { iterative: 'resting' }],
  ['iterative-step-started-rules', 'iterative-step-started-rules'],
  ['iterative-adjusted', 'iterative-adjusted'],
  [
    'iterative-cards-materials',
    'iterative-cards',
    { iterative: 'materials', actor: workpieceActor({ 'iw-coal': 2, 'iw-charcoal': 3 }) },
  ],
  [
    'iterative-cards-currency',
    'iterative-cards',
    {
      iterative: 'materialsCurrency',
      actor: workpieceActor({ 'iw-coal': 2, 'iw-charcoal': 3 }),
      units: [{ id: 'gp', name: 'Gold', symbol: 'gp', value: 1 }],
    },
  ],
  ['iterative-check-off-card', 'iterative-check-off'],
  ['iterative-step-done', 'iterative-step-done'],
  ['iterative-step-started', 'iterative-step-started'],
  ['iterative-past-step', 'iterative-past-step'],
  ['iterative-future-step', 'iterative-future-step'],
  ['iterative-supply-capped', 'iterative-cards', () => withSupply('supply')],
  ['iterative-supply-empty', 'iterative-cards', () => withSupply('supplyEmpty')],
  ['iterative-supply-unlimited', 'iterative-cards', () => withSupply('supplyUnlimited')],
  ['iterative-supply-unreadable', 'iterative-cards', () => withSupply('supplyInvalid')],
  ['iterative-supply-no-actor', 'iterative-cards', { fields: withoutActor }],
  ['iterative-supply-capped-later', 'iterative-cards', () => withSupply('supply', { now: LATER })],
  [
    'iterative-supply-drained',
    'iterative-cards',
    () => withSupply('supplyUncapped', { entry: DRAINED }),
  ],
  [
    'iterative-supply-drained-later',
    'iterative-cards',
    () => withSupply('supplyUncapped', { entry: DRAINED, now: LATER }),
  ],
  ['iterative-supply-gm', 'iterative-gm', () => withSupply('supply', { viewer: WORKPIECE_GM })],
  [
    'iterative-supply-redacted',
    'iterative-redacted',
    () => withSupply('supply', { hidden: HIDDEN }),
  ],
  ['iterative-rest-later', 'iterative-resting', { iterative: 'resting', now: LATER }],
  [
    'iterative-started-formulas',
    'iterative-list',
    {
      mutate: (run) => {
        const [first, second, third] = run.steps[0].iterative.startedWith;
        Object.assign(first, { formulaValue: 5 });
        Object.assign(second, { clamped: true });
        Object.assign(third, { formulaValue: 70, clamped: true });
      },
    },
  ],
  [
    'iterative-sessions-used',
    'iterative-sessions',
    {
      mutate: (run) => {
        const state = run.steps[0].iterative;
        state.log[0].used = [
          { materialId: 'fuel', match: { componentId: 'iw-coal' }, quantity: 1 },
        ];
        state.compacted.used = [{ materialId: 'fuel', quantity: 1 }];
      },
    },
  ],
  ['iterative-record', 'iterative-record'],
  ['iterative-history', 'iterative-history'],
  [
    'iterative-history-both-ended',
    'iterative-history',
    { mutate: (run) => (run.steps[1].iterative = structuredClone(run.steps[0].iterative)) },
  ],
  ['iterative-history-gm', 'iterative-history', { viewer: WORKPIECE_GM }],
  ['iterative-history-missing', 'iterative-history', { missing: MISSING }],
  ['iterative-history-missing-gm', 'iterative-history', { missing: MISSING, viewer: WORKPIECE_GM }],
];

const RECORD_KEYS = new Set(
  ENTRIES.map(([key]) => key).filter((key) => /-(record|history)/.test(key))
);

function build(entry) {
  const [, state, options = {}] = entry;
  const resolved = typeof options === 'function' ? options() : options;
  const { fields, ...rest } = resolved;
  const model = fields
    ? fields(state, { iterative: 'supply', ...rest })
    : workpieceModel(state, { ...resolved, localize });
  assert.ok(model, `entry ${entry[0]} builds no run model`);
  return model;
}

/** The model's reading, serialised by one JSON round trip with every function noted by its path. */
function serialise(model) {
  const census = {};
  const walk = (value, path) => {
    if (typeof value === 'function') {
      census[path] = probe(path, value, model);
      return '[function]';
    }
    if (value === Infinity || value === -Infinity) return `[${value}]`;
    if (value instanceof Map)
      return { '[map]': [...value].map(([k, v]) => [k, walk(v, `${path}.${k}`)]) };
    if (value instanceof Set) {
      const items = [...value].map((item, index) => walk(item, `${path}[${index}]`));
      return { '[set]': items.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) };
    }
    if (Array.isArray(value)) return value.map((item, index) => walk(item, `${path}[${index}]`));
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, walk(item, `${path}.${key}`)])
      );
    }
    return value;
  };
  const { iterative, derivedStatus, stepLabel } = model;
  const body = walk({ iterative, derivedStatus, stepLabel }, '$');
  return JSON.parse(
    JSON.stringify({ ...body, functions: census }, (_, v) =>
      typeof v === 'number' && Number.isNaN(v) ? '[NaN]' : v
    )
  );
}

/**
 * The material judge read the way the model calls it: for each card's material and option,
 * `available(option)`, `cover(material, option, [])` and `cover` beside each sibling option picked.
 * A throw or an unknown function is a census error, never a pinned value.
 */
function probe(path, fn, model) {
  const judge = model.iterative?.materialJudge;
  const verdicts = {};
  if (!judge || (fn !== judge.available && fn !== judge.cover)) {
    throw new Error(`census error: no probe for the function at ${path}`);
  }
  for (const card of model.iterative.cards ?? []) {
    for (const material of card.materials ?? []) {
      for (const option of material.options) {
        const key = `${card.actionId}/${material.id}/${option.id}`;
        if (fn === judge.available) verdicts[key] = fn(option);
        else {
          verdicts[key] = {
            alone: fn(material, option, []),
            beside: Object.fromEntries(
              material.options
                .filter((other) => other !== option)
                .map((other) => [other.id, fn(material, option, [{ option: other }])])
            ),
          };
        }
      }
    }
  }
  return verdicts;
}

const built = new Map();
const entryOf = (key) => {
  if (!built.has(key)) {
    const entry = ENTRIES.find(([name]) => name === key);
    assert.ok(entry, `no golden entry ${key}`);
    built.set(key, build(entry));
  }
  return built.get(key);
};
const itOf = (key) => entryOf(key).iterative;
const live = () => ENTRIES.map(([key]) => key).filter((key) => !RECORD_KEYS.has(key));
const all = (keys, pick) => keys.flatMap((key) => pick(itOf(key)) ?? []);
const gap = (what) => `fixture gap: no entry shows ${what}`;

describe('the iterative run presentation golden', () => {
  test('every entry matches the golden recorded before the split', () => {
    if (process.env.WRITE_BASELINE && existsSync(FIXTURE)) {
      throw new Error('the golden is recorded once; refusing to overwrite it');
    }
    const found = Object.fromEntries(ENTRIES.map(([key]) => [key, serialise(entryOf(key))]));
    assertMatchesBaseline(FIXTURE, found);
  });
});

describe('the golden covers each presented field', () => {
  const liveKeys = live();
  const stages = () => all(liveKeys, (it) => it.progress.stages);
  const rows = () => all(liveKeys, (it) => it.startedWith);

  test('the live fields are non-empty somewhere', () => {
    const present = (field) =>
      liveKeys.some((key) => {
        const value = itOf(key)[field];
        if (Array.isArray(value)) return value.length > 0;
        if (value && typeof value === 'object') return Object.keys(value).length > 0;
        return value != null && value !== '';
      });
    for (const field of [
      'boundary',
      'rest',
      'restHint',
      'supply',
      'statuses',
      'circumstance',
      'materialJudge',
      'routes',
      'goal',
      'startedLine',
      'nextSession',
      'counterLabels',
      'attempts',
      'cards',
    ])
      assert.ok(present(field), gap(field));
    assert.ok(
      liveKeys.some((key) => itOf(key).usedMaterials === true),
      gap('usedMaterials')
    );
    assert.ok(
      liveKeys.some((key) => itOf(key).compactedCount > 0),
      gap('compactedCount')
    );
    assert.ok(
      liveKeys.some((key) => itOf(key).meta.step),
      gap('meta.step')
    );
  });

  test('hiding and redaction', () => {
    assert.ok(
      liveKeys.some(
        (key) => itOf(key).viewer === 'player' && itOf(key).hiddenCount > 0 && itOf(key).meta.hidden
      ),
      gap('a player hiddenCount with meta.hidden')
    );
    assert.ok(
      itOf('iterative-gm').counters.some((counter) => counter.hidden === true),
      gap('a GM counter marked hidden')
    );
    const missing = itOf('iterative-history-missing');
    assert.equal(missing.hiddenCount, 0);
    assert.deepEqual(
      missing.counters,
      [],
      'a record whose recipe no longer resolves hides every counter'
    );
    assert.ok(
      itOf('iterative-history-missing-gm').counters.length > 0,
      gap('a GM record with every counter')
    );
    assert.ok(itOf('iterative-history').hiddenCount > 0, gap('a player record hiddenCount'));
  });

  test('stages and progress', () => {
    const some = (field, test2) =>
      assert.ok(
        stages().some((stage) => test2(stage[field])),
        gap(`stage.${field}`)
      );
    some('carriedWith', Boolean);
    some('carriedIds', (v) => v.length > 0);
    some('set', Boolean);
    some('produces', (v) => v.items.length > 0);
    some('startsWith', Boolean);
    some('endedWith', Boolean);
    some('rest', Boolean);
    const statuses = new Set(stages().map((stage) => stage.status));
    for (const status of ['succeeded', 'inProgress', 'pending']) {
      assert.ok(statuses.has(status), gap(`stage status ${status}; saw ${[...statuses]}`));
    }
    assert.ok(
      liveKeys.some((key) => itOf(key).progress.percent > 0 && itOf(key).progress.percent < 100),
      gap('0 < percent < 100')
    );
    const note = (multi) =>
      liveKeys.some(
        (key) => itOf(key).progress.stages.length > 1 === multi && itOf(key).progress.note
      );
    assert.ok(note(true), gap('a multi-step progress note'));
    assert.ok(note(false), gap('a single-step progress note'));
  });

  test('start-with rows', () => {
    // The row carries its reading, not formulaValue/clamped, so each is told by its text.
    const META = 'FABRICATE.App.Journal.Iterative.Meta';
    const kindOf = ({ text }) => {
      if (mentions(text, `${META}.StartFormulaHeld`)) return 'both';
      if (mentions(text, `${META}.StartFormula`)) return 'formula';
      return mentions(text, `${META}.StartHeld`) ? 'held' : 'neither';
    };
    const kinds = new Set(
      [...rows(), ...all([...RECORD_KEYS], (it) => it.startedWith)].map(kindOf)
    );
    for (const kind of ['formula', 'held', 'both', 'neither']) {
      assert.ok(kinds.has(kind), gap(`a startedWith row read as ${kind}`));
    }
  });

  test('supply', () => {
    const supplies = liveKeys.map((key) => itOf(key).supply).filter(Boolean);
    assert.ok(
      supplies.some((supply) => supply.derived !== null && supply.policy.unit),
      gap('supply.derived with a policy unit')
    );
    assert.ok(
      supplies.some((supply) => supply.policy.period > 0),
      gap('supply.policy.period')
    );
    const twin = (a, b) =>
      JSON.stringify([itOf(a).supply, entryOf(a).derivedStatus]) !==
      JSON.stringify([itOf(b).supply, entryOf(b).derivedStatus]);
    assert.ok(
      twin('iterative-supply-drained', 'iterative-supply-drained-later'),
      gap('a second-now supply twin')
    );
    assert.ok(itOf('iterative-supply-gm').supply, 'the GM reads the supply');
    assert.ok(itOf('iterative-supply-redacted').supply, 'a redacted player reads the supply');
  });

  test('circumstance', () => {
    const kinds = new Set(
      liveKeys.map((key) => itOf(key).circumstance?.follow?.kind).filter(Boolean)
    );
    assert.deepEqual(
      [...kinds].sort((a, b) => a.localeCompare(b)),
      ['always', 'roll', 'rolled']
    );
    assert.equal(itOf('iterative-circumstance-ended').circumstance.follow, null);
    assert.equal(itOf('iterative-cards').circumstance, null, 'the circumstances-off run');
  });

  test('check off, boundary and materials', () => {
    const noCheck = localized('FABRICATE.App.Journal.Iterative.Card.NoCheck');
    assert.ok(
      itOf('iterative-check-off-card').progress.stages.some((stage) => stage.check === noCheck)
    );
    assert.ok(itOf('iterative-starting').boundary, gap('-starting boundary'));
    assert.ok(itOf('iterative-circumstance-ended').boundary, gap('-circumstance-ended boundary'));
    assert.ok(itOf('iterative-cards-materials').materialJudge, gap('a material judge'));
    const options = liveKeys.flatMap((key) =>
      (itOf(key).cards ?? []).flatMap((card) => card.materials.flatMap((m) => m.options))
    );
    assert.ok(
      options.some((option) => option.match.type === 'currency'),
      gap('a currency-priced material option')
    );
    assert.ok(
      liveKeys.some((key) =>
        (itOf(key).cards ?? []).some((card) => card.materials.some((m) => m.options.length > 1))
      ),
      gap('a multi-option material')
    );
  });

  test('every record closes the twelve closed values', () => {
    for (const key of RECORD_KEYS) {
      const it = itOf(key);
      assert.deepEqual(
        [
          it.boundary,
          it.rest,
          it.restHint,
          it.supply,
          it.statuses,
          it.circumstance,
          it.materialJudge,
          it.nextSession,
          it.routes,
          it.goal,
          it.cards,
          it.counterLabels,
        ],
        [null, null, '', null, null, null, null, null, null, null, [], {}],
        key
      );
    }
    const ended = itOf('iterative-history-both-ended').progress.stages;
    assert.ok(ended.length === 2 && ended.every((stage) => stage.endedWith), 'both stages end');
  });
});

describe('the closed record values are not shared between results', () => {
  test('mutating a result leaves a later one closed', () => {
    const first = build(ENTRIES.find(([key]) => key === 'iterative-record')).iterative;
    first.cards.push({ actionId: 'x' });
    first.counterLabels.shape = 'Shape';
    first.routes = {};
    const second = build(ENTRIES.find(([key]) => key === 'iterative-record')).iterative;
    assert.deepEqual(second.cards, []);
    assert.deepEqual(second.counterLabels, {});
    assert.equal(second.routes, null);
    assert.notEqual(second.cards, first.cards);
  });
});
