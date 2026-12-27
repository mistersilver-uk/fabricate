/**
 * What a transparent Routed or Progressive row sends a player before the attempt: a Routed task's
 * outcome tiers are the Journal's own, read through the one router on the shared case table, and
 * each check card states the target its tiers or steps are measured from.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveCheckFormulaDisplay } from '../src/systems/checkRoll.js';
import {
  progressiveTaskCheck,
  routedTaskCard,
} from '../src/ui/presenters/gatheringTaskCheckCard.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';
import { taskRowCheckValue } from '../src/ui/svelte/apps/gathering/gatheringTaskRowReading.js';

import { countEvaluation } from './helpers/countFixtures.js';
import { LADDER } from './helpers/gatheringCurrencyWorld.js';
import {
  ROUTED_ROUTE_CASES,
  routedCaseSystem,
  routedCaseTask,
} from './helpers/routedRouteFixtures.js';

const MOSS = { id: 'cmp-moss', name: 'Moss', img: 'moss.webp' };
const COMPONENTS = new Map([[MOSS.id, MOSS]]);
const localize = (key, data) => (data === undefined ? key : `${key}${JSON.stringify(data)}`);

function journalTiers(task, system) {
  const builder = new RunJournalBuilder({
    recipeManager: { _resolveNormalizedCurrencyUnits: () => LADDER },
    getComponent: (systemId, id) => COMPONENTS.get(id) ?? null,
    getResultItem: () => null,
    localize,
  });
  return builder._routedYieldTiers(task, system, system.id);
}

const card = (task, system, actor = null) =>
  routedTaskCard({
    task,
    system,
    actor,
    localize,
    resolve: resolveCheckFormulaDisplay,
    components: () => COMPONENTS,
    currencyUnits: () => LADDER,
  });

describe("a Routed row's outcomes are the Journal's, on every case of the router's table", () => {
  for (const entry of ROUTED_ROUTE_CASES) {
    it(entry.name, () => {
      const task = routedCaseTask(entry);
      const system = routedCaseSystem(entry);
      const tiers = card(task, system).outcomes.tiers;
      assert.deepEqual(tiers, journalTiers(task, system));
      const tier = tiers.find((candidate) => candidate.id === entry.tier.id);
      const refused = entry.route.status === 'refused';
      assert.equal(
        tier.refused,
        refused ? entry.route.code : undefined,
        'a refused route names its cause'
      );
      const fails = !entry.tier.success || entry.route.status === 'failed';
      assert.equal(tier.fail, fails, 'a tier fails where the router fails it');
      const awards = !refused && (entry.tier.success || entry.policy !== 'never');
      const expected = awards ? entry.route.matched.map((id) => `${id}-result`) : [];
      assert.deepEqual(
        tier.yields.map(({ id }) => id),
        expected
      );
      if (expected.length > 0) assert.equal(tier.yields[0].name, MOSS.name, 'named as the system');
    });
  }
});

/** A Routed system whose active list is `routed`, with every tier routed to its own set. */
function routedWorld(
  routed,
  results = (id) => [{ id: `${id}-r`, componentId: MOSS.id, quantity: 2 }]
) {
  const tiers = routed.type === 'fixed' ? routed.fixedOutcomes : routed.relativeOutcomes;
  const system = {
    id: 'sys',
    gatheringCraftingCheck: {
      failureResultPolicy: 'perRecord',
      routed: { rollFormula: '1d20', ...routed },
    },
  };
  const task = {
    id: 'task',
    resolutionMode: 'routed',
    resultGroups: tiers.map((tier) => ({
      id: `set-${tier.id}`,
      name: tier.name,
      checkOutcomeIds: [tier.id],
      results: results(tier.id),
    })),
  };
  return { system, task };
}

const RELATIVE = {
  type: 'relative',
  dc: 14,
  relativeOutcomes: [
    { id: 'meagre', name: 'Meagre', success: false, dc: -5 },
    { id: 'fair', name: 'Fair', success: true, dc: 0 },
    { id: 'rich', name: 'Rich', success: true, dc: 5 },
  ],
};
const FIXED = {
  type: 'fixed',
  fixedOutcomes: [
    { id: 'low', name: 'Low', success: false, start: 1, end: 7 },
    { id: 'high', name: 'High', success: true, start: 8, end: 20 },
  ],
};
const COUNTED = {
  ...RELATIVE,
  evaluation: countEvaluation({
    required: 2,
    cancel: { enabled: true, faces: { kind: 'worst', value: null } },
  }),
};

describe("a Routed row's outcomes beyond the router's table", () => {
  for (const [label, routed, results] of [
    ['relative bands', RELATIVE],
    ['fixed bands', FIXED],
    ['a count check that can botch', COUNTED],
    [
      'a credit',
      RELATIVE,
      (id) => [{ id: `${id}-gp`, kind: 'currency', unit: 'gp', quantity: 25 }],
    ],
  ]) {
    it(`match the Journal's for ${label}`, () => {
      const { system, task } = routedWorld(routed, results);
      const tiers = card(task, system).outcomes.tiers;
      assert.deepEqual(tiers, journalTiers(task, system));
      assert.ok(
        tiers.every((tier) => tier.band !== ''),
        'each tier states its band'
      );
    });
  }

  it("keep a count check's botch row before the least demanding tier, authored worst first", () => {
    const { system, task } = routedWorld(COUNTED);
    const ids = card(task, system).outcomes.tiers.map(({ id }) => id);
    assert.deepEqual(ids, ['count-botch', 'meagre', 'fair', 'rich']);
  });

  it("draw no band for a ladder's only tier, which covers every roll", () => {
    const only = { ...RELATIVE, relativeOutcomes: [RELATIVE.relativeOutcomes[1]] };
    const { system, task } = routedWorld(only);
    const tiers = card(task, system).outcomes.tiers;
    assert.deepEqual(
      tiers.map(({ id, band }) => [id, band]),
      [['fair', '']]
    );
  });

  it('route by id, never by the tier name', () => {
    const { system, task } = routedWorld(RELATIVE);
    task.resultGroups[1].name = 'Rich';
    task.resultGroups[2].name = 'Fair';
    const byTier = Object.fromEntries(
      card(task, system).outcomes.tiers.map((tier) => [tier.id, tier.yields.map(({ id }) => id)])
    );
    assert.deepEqual(byTier, { meagre: ['meagre-r'], fair: ['fair-r'], rich: ['rich-r'] });
  });

  it('list a failing outcome with nothing while results on failure are off', () => {
    const { system, task } = routedWorld(RELATIVE);
    system.gatheringCraftingCheck.failureResultPolicy = 'never';
    const tiers = card(task, system).outcomes.tiers;
    assert.deepEqual(
      tiers.map((tier) => [tier.id, tier.fail, tier.yields.length]),
      [
        ['meagre', true, 0],
        ['fair', false, 1],
        ['rich', false, 1],
      ]
    );
  });
});

const ATTRIBUTE = {
  ...RELATIVE,
  evaluation: { product: 'sum', target: { source: 'attribute', expression: '@skills.rank' } },
};
const ranked = { getRollData: () => ({ skills: { rank: 12 } }) };

describe("a Routed or Progressive row's check card", () => {
  it('states a relative DC with no comparison, the bands being measured from it', () => {
    const { system, task } = routedWorld(RELATIVE);
    const { check } = card(task, system);
    assert.equal(check.rolls, true);
    assert.equal(check.dc, RELATIVE.dc);
    assert.equal('comparison' in check, false);
    assert.equal(check.ladder, 'outcomes');
  });

  it('states no DC for fixed bands, the bands standing alone', () => {
    const { system, task } = routedWorld(FIXED);
    const { check } = card(task, system);
    assert.equal(check.dc, null);
    assert.equal('target' in check || 'successesNeeded' in check, false);
  });

  it("states a count's successes needed", () => {
    const { system, task } = routedWorld(COUNTED);
    const { check } = card(task, system);
    assert.equal(check.successesNeeded, 2);
    assert.equal(check.dc, null);
  });

  it("names a character value's target for the acting character", () => {
    const { system, task } = routedWorld(ATTRIBUTE);
    const { check } = card(task, system, ranked);
    assert.equal(typeof check.target?.text, 'string', 'the target the roll prompt names');
    assert.equal(check.dc, null);
    assert.equal(card(task, system).check.dc, null, 'no number with no acting character');
  });

  it("names on the row what the card's check is graded against, in a word or two", () => {
    const ROW = 'FABRICATE.App.Gathering.RowCheck';
    const value = (config, actor = null) => {
      const { system, task } = routedWorld(config);
      return taskRowCheckValue({ check: card(task, system, actor).check }, localize);
    };
    assert.equal(value(RELATIVE), `${ROW}.Dc${JSON.stringify({ dc: RELATIVE.dc })}`);
    assert.equal(value(FIXED), `${ROW}.RollBands`);
    assert.equal(value(COUNTED), `${ROW}.Successes${JSON.stringify({ count: 2 })}`);
    assert.equal(value(ATTRIBUTE, ranked), `${ROW}.RollBands`);
    const unread = { getRollData: () => ({}) };
    assert.equal(value(ATTRIBUTE, unread), `${ROW}.RollBands`, 'an unread character value');
    const unreadable = { ...RELATIVE, rollFormula: '1d20 + @skills.missing.level' };
    assert.equal(
      value(unreadable, unread),
      `${ROW}.Dc${JSON.stringify({ dc: RELATIVE.dc })}`,
      'a fixed DC is stated whatever the formula reads'
    );
  });

  it('names no target for a Progressive check, its thresholds being the award steps', () => {
    const system = {
      id: 'sys',
      gatheringCraftingCheck: { progressive: { rollFormula: '1d20', dc: 15, skill: 'sur' } },
    };
    const task = { id: 'task', resolutionMode: 'progressive', resultGroups: [] };
    const read = { task, system, actor: ranked, localize, resolve: resolveCheckFormulaDisplay };
    const { check } = progressiveTaskCheck(read);
    assert.equal(check.rolls, true);
    assert.equal(check.ladder, 'steps');
    assert.equal(check.dc, null);
    assert.equal(check.skill, 'sur');
    assert.equal('target' in check || 'successesNeeded' in check, false);
  });
});
