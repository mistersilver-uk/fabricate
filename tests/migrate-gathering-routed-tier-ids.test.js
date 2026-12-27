/**
 * The `1.39.0` routed tier ids pass: every Routed set is given the ids of the tiers named after
 * it, in both tier lists, so every tier routes by id exactly as it routed by name; a stored tier
 * with no id is given a stable one; a second pass changes nothing; and the GM is told which sets
 * no tier names and which tiers name several sets.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  applyGatheringRoutedTierIds,
  migrateGatheringRoutedTierIds,
  predatesRoutedTierIds,
} from '../src/migration/migrateGatheringRoutedTierIds.js';
import { isFatalMigrationError } from '../src/migration/migrationErrors.js';
import { routedGroupsFor } from '../src/systems/gatheringRoutedGroups.js';
import { normalizeGatheringCraftingCheck } from '../src/systems/normalize/craftingCheck.js';

import {
  idsOf,
  ROUTED_ROUTE_CASES,
  routedCaseNamedTask,
  routedCaseTask,
} from './helpers/routedRouteFixtures.js';

const set = (id, name, extra = {}) => ({ id, name, results: [], ...extra });
const tier = (id, name, success = true) => ({ id, name, success });

/** A world of one system whose check holds `routed`, its slice the given tasks and mode. */
function world({ routed, tasks, mode = 'routed' }) {
  return {
    systems: [{ id: 'sys', name: 'Herbalism', gatheringCraftingCheck: { enabled: true, routed } }],
    gatheringConfig: { systems: { sys: { resolutionMode: mode, tasks } } },
  };
}

const groupsOf = (migrated, index = 0) =>
  migrated.gatheringConfig.systems.sys.tasks[index].resultGroups;

// Each case's route is the one its sets gave by name, before the upgrade.
describe('every tier routes by id as it routed by name', () => {
  for (const entry of ROUTED_ROUTE_CASES) {
    it(entry.name, () => {
      const after = routedGroupsFor({
        groups: routedCaseTask(entry).resultGroups,
        tier: entry.tier,
      });
      const { route } = entry;
      assert.deepEqual(
        [after.status, after.code, idsOf(after.groups), idsOf(after.matched)],
        [route.status, route.code, route.groups, route.matched]
      );
      const unlisted = routedCaseNamedTask(entry).resultGroups;
      const before = routedGroupsFor({ groups: unlisted, tier: entry.tier });
      assert.ok(entry.tier.success !== true || before.status !== 'succeeded', 'no ids, no award');
    });
  }
});

describe('the routed tier ids pass', () => {
  it('writes a tier on every set named after it, so a shared tier stays refused', () => {
    const migrated = migrateGatheringRoutedTierIds(
      world({
        routed: { type: 'relative', relativeOutcomes: [tier('t-rich', 'Rich')] },
        tasks: [{ id: 'task', resultGroups: [set('a', 'Rich'), set('b', ' rich ')] }],
      })
    );
    assert.deepEqual(
      groupsOf(migrated).map((group) => group.checkOutcomeIds),
      [['t-rich'], ['t-rich']]
    );
  });

  it('maps both tier lists, whichever is active', () => {
    const migrated = migrateGatheringRoutedTierIds(
      world({
        routed: {
          type: 'fixed',
          fixedOutcomes: [tier('f-rich', 'Rich')],
          relativeOutcomes: [tier('r-rich', 'Rich')],
        },
        tasks: [{ id: 'task', resultGroups: [set('a', 'Rich')] }],
      })
    );
    assert.deepEqual(groupsOf(migrated)[0].checkOutcomeIds, ['f-rich', 'r-rich']);
  });

  it('never lists a tier on the Failure set', () => {
    const migrated = migrateGatheringRoutedTierIds(
      world({
        routed: { type: 'relative', relativeOutcomes: [tier('t-rich', 'Rich')] },
        tasks: [{ id: 'task', resultGroups: [set('a', 'Rich', { role: 'failure' })] }],
      })
    );
    assert.equal(migrated.gatheringConfig, undefined, 'nothing to write');
  });

  it('gives a stored tier with no id a stable one, and lists that id', () => {
    const data = world({
      routed: {
        type: 'relative',
        relativeOutcomes: [{ name: 'Rich', success: true }, tier('relative-tier-1', 'Poor')],
      },
      tasks: [{ id: 'task', resultGroups: [set('a', 'Rich')] }],
    });
    const migrated = migrateGatheringRoutedTierIds(data);
    const [given] = migrated.systems[0].gatheringCraftingCheck.routed.relativeOutcomes;
    assert.equal(given.id, 'relative-tier-1-2', 'clear of an id already stored');
    assert.deepEqual(groupsOf(migrated)[0].checkOutcomeIds, [given.id]);
    assert.equal(data.systems[0].gatheringCraftingCheck.routed.relativeOutcomes[0].id, undefined);
  });

  it('changes nothing when run again', () => {
    const data = world({
      routed: { type: 'relative', relativeOutcomes: [{ name: 'Rich', success: true }] },
      tasks: [{ id: 'task', resultGroups: [set('a', 'Rich'), set('b', 'Rich')] }],
    });
    const once = { ...data, ...migrateGatheringRoutedTierIds(data) };
    delete once._gatheringRoutedTierReport;
    const twice = migrateGatheringRoutedTierIds(once);
    assert.equal(twice.systems, undefined, 'no system written');
    assert.equal(twice.gatheringConfig, undefined, 'no task written');
  });

  it('replaces ids a set held before the upgrade, which routed by name alone, by its name', () => {
    const migrated = migrateGatheringRoutedTierIds(
      world({
        routed: { type: 'relative', relativeOutcomes: [tier('t-rich', 'Rich')] },
        tasks: [
          {
            id: 'task',
            resultGroups: [set('a', 'Poor', { checkOutcomeIds: ['t-rich'] }), set('b', 'Rich')],
          },
        ],
      })
    );
    assert.deepEqual(
      groupsOf(migrated).map((group) => group.checkOutcomeIds),
      [[], ['t-rich']]
    );
  });

  it('reports the Routed sets no tier names and the tiers naming several sets', () => {
    const { _gatheringRoutedTierReport: report } = migrateGatheringRoutedTierIds(
      world({
        routed: { type: 'relative', relativeOutcomes: [tier('t-rich', 'Rich')] },
        tasks: [
          {
            id: 'task',
            name: 'Forage',
            resultGroups: [set('a', 'Rich'), set('b', 'RICH'), set('c', 'Bountiful')],
          },
        ],
      })
    );
    const owner = { systemId: 'sys', systemName: 'Herbalism', taskId: 'task', taskName: 'Forage' };
    assert.deepEqual(report.unmatchedSets, [{ ...owner, setId: 'c', setName: 'Bountiful' }]);
    assert.deepEqual(report.sharedTiers, [
      { ...owner, tierId: 't-rich', tierName: 'Rich', setNames: ['Rich', 'RICH'] },
    ]);
  });

  it('maps an id two lists share through the active tier alone', () => {
    const migrated = migrateGatheringRoutedTierIds(
      world({
        routed: {
          type: 'relative',
          relativeOutcomes: [tier('shared', 'Rich')],
          fixedOutcomes: [tier('shared', 'Poor')],
        },
        tasks: [{ id: 'task', resultGroups: [set('a', 'Rich'), set('b', 'Poor')] }],
      })
    );
    assert.deepEqual(
      groupsOf(migrated).map((group) => group.checkOutcomeIds ?? []),
      [['shared'], []]
    );
  });

  it('reports by the active tier list alone', () => {
    const { _gatheringRoutedTierReport: report } = migrateGatheringRoutedTierIds(
      world({
        routed: {
          type: 'relative',
          relativeOutcomes: [tier('r-rich', 'Rich')],
          fixedOutcomes: [tier('f-poor', 'Poor')],
        },
        tasks: [
          { id: 'task', resultGroups: [set('a', 'Rich'), set('b', 'Poor'), set('c', 'poor')] },
        ],
      })
    );
    assert.deepEqual(
      report.unmatchedSets.map((entry) => entry.setId),
      ['b', 'c']
    );
    assert.deepEqual(report.sharedTiers, []);
  });

  it('maps a task of another mode without reporting it', () => {
    const migrated = migrateGatheringRoutedTierIds(
      world({
        mode: 'd100',
        routed: { type: 'relative', relativeOutcomes: [tier('t-rich', 'Rich')] },
        tasks: [{ id: 'task', resultGroups: [set('a', 'Rich'), set('c', 'Other')] }],
      })
    );
    assert.deepEqual(groupsOf(migrated)[0].checkOutcomeIds, ['t-rich']);
    assert.deepEqual(migrated._gatheringRoutedTierReport.unmatchedSets, []);
  });

  it('reports a Routed task a switched-off marker keeps in a system of another mode', () => {
    const { _gatheringRoutedTierReport: report } = migrateGatheringRoutedTierIds(
      world({
        mode: 'd100',
        routed: { type: 'relative', relativeOutcomes: [tier('t-rich', 'Rich')] },
        tasks: [
          {
            id: 'task',
            modeSwitchOff: { mode: 'routed', reason: 'otherMode' },
            resultGroups: [set('c', 'Other')],
          },
        ],
      })
    );
    assert.deepEqual(idsOf(report.unmatchedSets.map(({ setId }) => ({ id: setId }))), ['c']);
  });

  it('answers null for a system with no Routed check', () => {
    assert.equal(applyGatheringRoutedTierIds({ system: { id: 'sys' }, slice: {} }), null);
  });
});

describe('a bundle the import maps', () => {
  it('is one made before 1.39.0, or recording no release', () => {
    for (const [version, maps] of [
      ['1.38.4', true],
      ['0.9.0', true],
      [undefined, true],
      ['not a version', true],
      ['1.39.0', false],
      ['1.40.1', false],
      ['2.0.0', false],
    ]) {
      assert.equal(predatesRoutedTierIds(version), maps, String(version));
    }
  });
});

describe('a gathering tier stored without an id', () => {
  it('reads with the id the pass stores, the same on every read', () => {
    const stored = {
      routed: { type: 'relative', relativeOutcomes: [{ name: 'Rich', success: true }] },
    };
    const read = () => normalizeGatheringCraftingCheck(structuredClone(stored)).routed;
    const [first] = read().relativeOutcomes;
    assert.equal(first.id, 'relative-tier-1');
    assert.equal(read().relativeOutcomes[0].id, first.id);
    const migrated = migrateGatheringRoutedTierIds({
      systems: [{ id: 'sys', gatheringCraftingCheck: structuredClone(stored) }],
    });
    assert.equal(
      migrated.systems[0].gatheringCraftingCheck.routed.relativeOutcomes[0].id,
      first.id
    );
  });
});

describe('a pass that cannot finish', () => {
  it('fails fatally, so the runner rolls back and keeps the version', () => {
    const unreadable = {
      id: 'sys',
      get gatheringCraftingCheck() {
        throw new Error('probe: unreadable check');
      },
    };
    assert.throws(
      () => migrateGatheringRoutedTierIds({ systems: [unreadable] }),
      (error) => isFatalMigrationError(error)
    );
  });
});
