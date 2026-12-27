/**
 * A run started before the `1.39.0` routed tier ids ends as it would have: its start snapshot
 * records no routing marker, so its Routed sets list the start check's tiers by name. A run
 * started after records the marker and routes by the ids its sets list, so renaming a tier or a
 * set changes no routing.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { routedGroupsFor } from '../src/systems/gatheringRoutedGroups.js';
import {
  resolveRunSnapshotContext,
  runStartTask,
  takeRunSnapshot,
} from '../src/systems/gatheringRunSnapshot.js';

const set = (id, name, extra = {}) => ({ id, name, results: [], ...extra });
const tier = (id, name, success = true) => ({ id, name, success });
const check = (relativeOutcomes) => ({ routed: { type: 'relative', relativeOutcomes } });
const system = (outcomes) => ({ id: 's', gatheringCraftingCheck: check(outcomes) });
const routedTask = (resultGroups) => ({ id: 't', resolutionMode: 'routed', resultGroups });
const ids = (task) => task.resultGroups.map((group) => group.checkOutcomeIds ?? []);

/** `snapshot` as a released build stored it: no routing marker. */
const released = ({ routing: _routing, ...snapshot }) => snapshot;

describe('a start snapshot', () => {
  it('records that its sets route by the tier ids they list', () => {
    const snapshot = takeRunSnapshot({ system: system([]), environment: {}, task: routedTask([]) });
    assert.equal(snapshot.routing, 'tierIds');
  });

  it('taken after the upgrade keeps its sets as they were listed', () => {
    const task = routedTask([set('a', 'Rich'), set('b', 'Poor', { checkOutcomeIds: ['rich'] })]);
    const stored = system([tier('rich', 'Rich')]);
    const snapshot = takeRunSnapshot({ system: stored, environment: {}, task });
    const start = runStartTask(snapshot, stored);
    assert.deepEqual(ids(start.task), [[], ['rich']], 'a set named for a tier but not listing it');
    assert.equal(start.system, stored);
  });

  it('taken before the upgrade lists each set by the start check names, whatever it held', () => {
    const task = routedTask([
      set('a', 'Rich', { checkOutcomeIds: ['poor'] }),
      set('b', 'poor'),
      set('f', 'Rich', { role: 'failure' }),
    ]);
    const stored = system([tier('rich', 'Rich'), tier('poor', 'Poor', false)]);
    const snapshot = released(takeRunSnapshot({ system: stored, environment: {}, task }));
    const start = runStartTask(snapshot, stored);
    assert.deepEqual(ids(start.task), [['rich'], ['poor'], []]);
    const route = routedGroupsFor({ groups: start.task.resultGroups, tier: tier('rich', 'Rich') });
    assert.deepEqual([route.status, route.groups.map((group) => group.id)], ['succeeded', ['a']]);
  });

  it('taken before the upgrade gives an id-less start tier the id the pass gives it, both sides', () => {
    const stored = system([{ name: 'Rich', success: true }]);
    const snapshot = released(
      takeRunSnapshot({ system: stored, environment: {}, task: routedTask([set('a', 'Rich')]) })
    );
    const start = runStartTask(snapshot, stored);
    const [given] = start.system.gatheringCraftingCheck.routed.relativeOutcomes;
    assert.equal(given.id, 'relative-tier-1');
    assert.deepEqual(ids(start.task), [[given.id]]);
    assert.equal(start.system.id, 's', 'the rest of the system stays');
  });

  it('of another mode, or of none, is read as stored', () => {
    const stored = system([tier('rich', 'Rich')]);
    const d100 = { id: 't', resolutionMode: 'd100', resultGroups: [set('a', 'Rich')] };
    const snapshot = released(takeRunSnapshot({ system: stored, environment: {}, task: d100 }));
    assert.deepEqual(runStartTask(snapshot, stored).task, snapshot.task);
    assert.deepEqual(runStartTask(null, stored), { system: stored, task: null });
  });

  it('taken before the upgrade is what a stored run resolves against', () => {
    const stored = system([tier('rich', 'Rich')]);
    const task = routedTask([set('a', 'Rich')]);
    const snapshot = released(takeRunSnapshot({ system: stored, environment: {}, task }));
    const run = { economyEvidence: { runtimeSnapshot: snapshot } };
    const context = resolveRunSnapshotContext({ run, system: stored, environment: {} });
    assert.deepEqual(ids(context.task), [['rich']]);
  });
});

describe('after the upgrade a set routes by the ids it lists', () => {
  const groups = [set('a', 'Rich', { checkOutcomeIds: ['rich'] }), set('b', 'Other')];
  const routeOf = (outcome, sets = groups) => {
    const route = routedGroupsFor({ groups: sets, tier: outcome });
    return [route.status, route.groups.map((group) => group.id)];
  };

  it('so renaming the tier changes nothing', () => {
    assert.deepEqual(routeOf(tier('rich', 'Abundant')), ['succeeded', ['a']]);
  });

  it('so renaming the set changes nothing', () => {
    const renamed = [{ ...groups[0], name: 'Bounty' }, groups[1]];
    assert.deepEqual(routeOf(tier('rich', 'Rich'), renamed), ['succeeded', ['a']]);
  });

  it('and a set named for a tier it does not list is no route', () => {
    assert.deepEqual(routeOf(tier('other', 'Other')), ['refused', []]);
  });
});
