/**
 * Every reader of a Routed gathering tier's sets routes through the one router, so on every case
 * of the shared table the router, Save, the task inspector, the Journal's tier ladder and the
 * engine agree. The Results tab's tier list is checked against the same table, mounted.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { SvelteMap } from 'svelte/reactivity';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import {
  gatheringRoutedTiers,
  routedGroupsFor,
  routedRefusalDiagnostic,
} from '../src/systems/gatheringRoutedGroups.js';
import { routedTierGroupErrors } from '../src/systems/gatheringRoutedTierErrors.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';
import { taskInspectorList } from '../src/ui/svelte/apps/manager/environment/gatheringTaskInspectorModel.js';
import { routedOverviewRows } from '../src/ui/svelte/apps/manager/gathering-task/gatheringRoutedResultsModel.js';
import { gatheringTaskReadiness } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';
import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import {
  idsOf,
  offeredFor,
  ROUTED_ROUTE_CASES,
  routedCaseSystem,
  routedCaseTask,
} from './helpers/routedRouteFixtures.js';

for (const entry of ROUTED_ROUTE_CASES) {
  describe(entry.name, () => {
    const { route } = entry;

    it('the router', () => {
      const answer = routedGroupsFor({
        groups: routedCaseTask(entry).resultGroups,
        tier: entry.tier,
      });
      assert.equal(answer.status, route.status);
      assert.equal(answer.code, route.code);
      assert.deepEqual(idsOf(answer.groups), route.groups);
      assert.deepEqual(idsOf(answer.matched), route.matched);
    });

    it('Save blocks exactly a tier the router refuses', () => {
      const system = routedCaseSystem(entry);
      const errors = routedTierGroupErrors(routedCaseTask(entry).resultGroups, system, 'Task');
      const named = errors.filter((error) =>
        error.includes(`"${entry.tier.name.trim() || entry.tier.id}"`)
      );
      assert.equal(named.length > 0, route.status === 'refused', JSON.stringify(errors));
    });

    it('Validation names a refused tier in its own blocking row, and no other', () => {
      const system = routedCaseSystem(entry);
      const task = routedCaseTask(entry);
      const errors = routedTierGroupErrors(task.resultGroups, system, 'Task');
      const { rows, counts } = gatheringTaskReadiness({
        task: { ...task, name: 'Forage' },
        mode: 'routed',
        validation: { valid: errors.length === 0, errors },
        gatheringCheck: system.gatheringCraftingCheck,
      });
      const label = gatheringRoutedTiers(system.gatheringCraftingCheck).find(
        (tier) => tier.id === entry.tier.id
      ).label;
      const naming = rows.filter(
        (row) =>
          row.status === 'block' &&
          String(row.names ?? '')
            .split(', ')
            .includes(label)
      );
      assert.equal(naming.length, route.status === 'refused' ? 1 : 0, JSON.stringify(rows));
      assert.ok(
        rows.every((row) => !row.id.startsWith('result-')),
        'no raw Save message'
      );
      assert.equal(counts.blocking, naming.length, 'it blocks as Save does');
    });

    it('the inspector marks a set no offered tier names', () => {
      const task = routedCaseTask(entry);
      const routedTiers = gatheringRoutedTiers(routedCaseSystem(entry).gatheringCraftingCheck, {
        offered: true,
      }).filter((tier) => tier.id === entry.tier.id);
      const { rows } = taskInspectorList(task, { mode: 'routed', routedTiers, components: [] });
      const named = offeredFor(entry) ? route.matched : [];
      for (const row of rows) {
        assert.equal(row.unmatched, !named.includes(row.id), row.id);
      }
    });

    it("the Journal's ladder yields the sets the tier names, while it may award them", () => {
      const builder = new RunJournalBuilder({ localize: (key) => key });
      const system = routedCaseSystem(entry);
      const ladder = builder._routedYieldTiers(routedCaseTask(entry), system, system.id);
      const tier = ladder.find((candidate) => candidate.id === entry.tier.id);
      const refused = route.status === 'refused';
      assert.equal(
        tier.refused,
        refused ? route.code : undefined,
        'a refused route names its cause'
      );
      const awards = !refused && (entry.tier.success || entry.policy !== 'never');
      const sets = awards ? route.matched : [];
      // Each fixture set holds one result, named for it.
      assert.deepEqual(
        tier.yields.map(({ id }) => id),
        sets.map((id) => `${id}-result`)
      );
    });

    it('the engine resolves the rolled tier as the router routes it', async () => {
      const engine = new GatheringEngine({});
      const system = routedCaseSystem(entry);
      const outcome = await engine._resolveRoutedFormulaOutcome({
        routed: system.gatheringCraftingCheck.routed,
        rollFormula: '1d20',
        actor: { id: 'actor-1', uuid: 'Actor.actor-1' },
        system,
        task: routedCaseTask(entry),
        resolvedCheckResult: {
          outcome: entry.tier.name || null,
          success: entry.tier.success,
          value: 12,
          data: { outcomeId: entry.tier.id },
        },
      });
      if (route.status === 'refused') {
        assert.equal(outcome.status, 'misconfigured');
        assert.equal(outcome.diagnostics[0].code, route.code);
        return;
      }
      assert.equal(outcome.status, route.status);
      assert.deepEqual(idsOf(outcome.resultGroups), route.groups);
    });
  });
}

describe("the editor's tiers, which the inspector and the Results tab route", () => {
  let compiler;
  let createGatheringRouteModel;
  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-gathering-routed-tiers-');
    ({ createGatheringRouteModel } = await compiler.loadWithClosure(
      'src/ui/svelte/apps/manager/gatheringRouteModel.svelte.js'
    ));
  });
  after(() => compiler.cleanup());

  for (const entry of ROUTED_ROUTE_CASES) {
    it(entry.name, () => {
      const system = { ...routedCaseSystem(entry), features: { gathering: true } };
      const live = new SvelteMap([['system', system]]);
      const model = createGatheringRouteModel({
        store: () => ({}),
        viewState: () => ({ environments: [], gatheringConfig: { systems: {} } }),
        view: () => 'gathering',
        selectedSystem: () => live.get('system'),
        selectedSystemId: () => system.id,
        canShowEnvironments: () => true,
        isGatheringRoute: () => true,
        navRail: () => ({ setGroupExpanded: () => {} }),
        text: (key) => key,
      });
      const tier = model.gatheringTaskRoutedOutcomeTiers.find(({ id }) => id === entry.tier.id);
      assert.ok(tier !== undefined, 'every outcome of the active list is listed');
      assert.equal(tier.name, entry.tier.name.trim(), 'its name as stored');
    });
  }
});

describe("the Results tab's outcome list states the set each outcome awards", () => {
  const text = (key, fallback) => fallback;
  for (const entry of ROUTED_ROUTE_CASES) {
    it(entry.name, () => {
      const { route } = entry;
      const system = routedCaseSystem(entry);
      const sets = routedCaseTask(entry).resultGroups.filter((group) => group.role !== 'failure');
      const tiers = gatheringRoutedTiers(system.gatheringCraftingCheck);
      const row = routedOverviewRows({
        tiers,
        groups: sets,
        routed: system.gatheringCraftingCheck.routed,
        failureResults: offeredFor(entry),
        text,
      }).find(({ key }) => key === entry.tier.id);
      const nameOf = (id) => sets.find((group) => group.id === id).name.trim();
      if (route.status === 'refused' || !entry.tier.name.trim()) {
        assert.equal(row.kind, 'blocked', JSON.stringify(row));
        for (const id of route.matched) assert.ok(row.blocked.includes(nameOf(id)), row.blocked);
        return;
      }
      const awards = route.matched.length === 1 && offeredFor(entry);
      assert.equal(row.kind, 'stated');
      assert.equal(row.target, awards ? nameOf(route.matched[0]) : 'nothing');
      assert.equal(row.muted, !awards);
    });
  }
});

describe('a refused route tells the GM in their language', () => {
  const { lookup } = createLangBackedI18n(process.cwd());
  const tier = { id: 'rich', name: 'Rich', success: true };
  const listing = (id) => ({ id, name: id, checkOutcomeIds: ['rich'], results: [] });
  for (const [label, groups, code] of [
    ['an outcome assigned to no set', [], 'ROUTED_TIER_UNROUTED'],
    ['an outcome assigned to two sets', [listing('a'), listing('b')], 'ROUTED_TIER_AMBIGUOUS'],
  ]) {
    it(label, () => {
      const route = routedGroupsFor({ groups, tier });
      const diagnostic = routedRefusalDiagnostic(route, tier, { name: 'Dig' });
      assert.equal(diagnostic.code, code);
      assert.equal(typeof lookup(diagnostic.messageKey), 'string', diagnostic.messageKey);
    });
  }
});
