/**
 * The `1.41.0` gathering rules upgrade: a system that stored no rules takes the values most of its
 * places and d100 tasks resolved under, a tie taking the default; one that stored rules keeps them;
 * every place and task loses its own; the GM is told which now follow different rules; the pass
 * runs once and survives a failed environments write; and a run in progress keeps its own rules.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import {
  GATHERING_SYSTEM_RULES_REPORT_KEY,
  GATHERING_SYSTEM_RULES_VERSION,
  migrateGatheringSystemRules,
} from '../src/migration/migrateGatheringSystemRules.js';
import { isFatalMigrationError } from '../src/migration/migrationErrors.js';
import { MIGRATION_CAVEAT_CODES, MIGRATIONS } from '../src/migration/migrationRegistry.js';
import { MigrationRunner } from '../src/migration/MigrationRunner.js';
import { resolveRulesForAttempt } from '../src/systems/gatheringDropChance.js';
import { normalizeGatheringRules } from '../src/systems/gatheringRules.js';
import { resolveRunSnapshotContext } from '../src/systems/gatheringRunSnapshot.js';
import {
  buildGatheringSystemRulesNotice,
  gatheringRuleName,
  gatheringRuleValueName,
  gatheringSystemRulesNoticeCopy,
} from '../src/systems/gatheringSystemRulesNotice.js';

import { makeRichState } from './helpers/gathering.js';
import { dispatchMigrationSummary } from './helpers/migrationPassDriver.js';

const DEFAULTS = normalizeGatheringRules({});
const place = (id, systemId, own = {}) => ({
  id,
  name: `Place ${id}`,
  craftingSystemId: systemId,
  ...own,
});
const task = (id, own = {}) => ({ id, name: `Task ${id}`, ...own });
const settle = (data) => migrateGatheringSystemRules(structuredClone(data));
const reportOf = (result) => result[GATHERING_SYSTEM_RULES_REPORT_KEY];
const rulesOf = (result, id) => result.gatheringConfig?.systems?.[id]?.rules;
const OWN_KEYS = [
  'eventSelectionMode',
  'eventLimit',
  'eventPolicy',
  'hazardPolicy',
  'hazardSelectionMode',
  'hazardLimit',
];
const holdsOwn = (record) => OWN_KEYS.some((key) => Object.hasOwn(record, key));
const NOTHING = { systems: [], places: [], tasks: [], ignoredPlaces: [], ignoredTasks: [] };

test('a system that stores rules keeps them exactly, and its places and tasks lose their own', () => {
  const rules = {
    rewardSelectionMode: 'rarestDrop',
    eventPolicy: 'failureWithEvent',
    eventLimit: 3,
  };
  const data = {
    systems: [{ id: 'kept', name: 'Kept' }],
    gatheringConfig: {
      systems: {
        kept: {
          resolutionMode: 'd100',
          rules,
          tasks: [task('t', { itemSelectionMode: 'allDrops' })],
        },
      },
    },
    environments: [place('a', 'kept', { eventSelectionMode: 'highestRankedDrop' })],
  };
  const result = settle(data);
  assert.equal(JSON.stringify(rulesOf(result, 'kept')), JSON.stringify(rules));
  assert.equal(holdsOwn(result.environments[0]), false);
  assert.equal(
    Object.hasOwn(result.gatheringConfig.systems.kept.tasks[0], 'itemSelectionMode'),
    false
  );
  // Nothing changes: its rules already overrode them. A value that was not the default is named
  // for the console alone.
  const { systems, places, tasks, ignoredPlaces, ignoredTasks } = reportOf(result);
  assert.deepEqual([systems, places, tasks], [[], [], []]);
  assert.deepEqual(
    ignoredPlaces.map((entry) => [entry.environmentId, entry.values]),
    [['a', [{ rule: 'eventSelectionMode', value: 'highestRankedDrop' }]]]
  );
  assert.deepEqual(
    ignoredTasks.map((entry) => [entry.taskId, entry.value]),
    [['t', 'allDrops']]
  );
});

test('a system holding only the Progressive events switch is settled, the switch kept as stored', () => {
  for (const progressiveEvents of [false, true]) {
    const data = {
      gatheringConfig: {
        systems: { s: { resolutionMode: 'progressive', rules: { progressiveEvents } } },
      },
      environments: [place('a', 's', { eventPolicy: 'failureWithEvent' })],
    };
    assert.deepEqual(rulesOf(settle(data), 's'), {
      ...normalizeGatheringRules({ eventPolicy: 'failureWithEvent' }),
      progressiveEvents,
    });
  }
});

test('most places decide the event rules, and each place that differs is named', () => {
  const data = {
    systems: [{ id: 's', name: 'Wildwood' }],
    gatheringConfig: { systems: { s: { resolutionMode: 'routed', tasks: [] } } },
    environments: [
      place('minority', 's', { eventSelectionMode: 'allDrops', eventPolicy: 'successWithEvent' }),
      place('b', 's', { eventSelectionMode: 'highestRankedDrop', eventPolicy: 'failureWithEvent' }),
      place('c', 's', { eventSelectionMode: 'highestRankedDrop', eventPolicy: 'failureWithEvent' }),
    ],
  };
  const result = settle(data);
  const rules = rulesOf(result, 's');
  assert.deepEqual(
    [rules.eventSelectionMode, rules.eventPolicy],
    ['highestRankedDrop', 'failureWithEvent']
  );
  assert.deepEqual(reportOf(result).systems, [
    {
      systemId: 's',
      systemName: 'Wildwood',
      rules: {
        eventSelectionMode: 'highestRankedDrop',
        eventPolicy: 'failureWithEvent',
        rewardSelectionMode: 'highestRankedDrop',
      },
    },
  ]);
  assert.deepEqual(
    reportOf(result).places.map((entry) => [entry.environmentName, entry.changes]),
    [
      [
        'Place minority',
        [
          { rule: 'eventSelectionMode', from: 'allDrops', to: 'highestRankedDrop' },
          { rule: 'eventPolicy', from: 'successWithEvent', to: 'failureWithEvent' },
        ],
      ],
    ]
  );
  assert.ok(result.environments.every((environment) => !holdsOwn(environment)));
});

test('a tie takes the default, and the place that held the other value is named', () => {
  const data = {
    gatheringConfig: { systems: { s: { tasks: [] } } },
    environments: [
      place('first', 's', { eventPolicy: 'failureWithEvent' }),
      place('b', 's', { eventPolicy: 'successWithEvent' }),
    ],
  };
  const result = settle(data);
  assert.equal(rulesOf(result, 's'), undefined, 'the default rules are not written');
  assert.deepEqual(
    reportOf(result).places.map((entry) => entry.environmentId),
    ['first']
  );
});

test('a place votes with the value 1.40.0 resolved: old names mapped, unknown ones the default', () => {
  const mapped = settle({
    gatheringConfig: { systems: { s: {} } },
    environments: [
      place('a', 's', { eventPolicy: 'failureWithHazard' }),
      place('b', 's', { hazardPolicy: 'failureWithHazard' }),
      place('c', 's', { eventPolicy: 'successWithEvent' }),
    ],
  });
  assert.equal(rulesOf(mapped, 's').eventPolicy, 'failureWithEvent');
  const unknown = settle({
    gatheringConfig: { systems: { s: {} } },
    environments: [
      place('a', 's', { eventPolicy: 'bogus' }),
      place('b', 's'),
      place('c', 's', { eventPolicy: 'failureWithEvent' }),
      place('d', 's', { eventPolicy: 'failureWithEvent' }),
      place('e', 's', { eventPolicy: 'successWithEvent' }),
    ],
  });
  assert.equal(rulesOf(unknown, 's'), undefined, 'three places resolved the default');
  assert.deepEqual(
    reportOf(unknown).places.map((entry) => entry.environmentId),
    ['c', 'd']
  );
});

test('the reward selection is what most d100 tasks used; other modes count no task', () => {
  const allDrops = { itemSelectionMode: 'allDrops' };
  const best = { itemSelectionMode: 'highestRankedDrop' };
  const offD100 = (own) => ({ ...own, modeSwitchOff: { mode: 'd100', reason: 'otherMode' } });
  const result = settle({
    gatheringConfig: {
      systems: {
        d100: {
          resolutionMode: 'd100',
          tasks: [task('x', best), task('y', allDrops), task('z', allDrops)],
        },
        unelected: {
          tasks: [task('u', allDrops), task('v', { ...best, resolutionMode: 'routed' })],
        },
        routed: {
          resolutionMode: 'routed',
          tasks: [task('r1', allDrops), task('r2', allDrops), task('r3', best)],
        },
        simple: {
          resolutionMode: 'simple',
          tasks: [
            task('s1', offD100(allDrops)),
            task('s2', offD100(best)),
            task('s3', offD100(best)),
            ...['s4', 's5', 's6'].map((id) => task(id, allDrops)),
          ],
        },
      },
    },
    environments: [],
  });
  assert.equal(rulesOf(result, 'd100').rewardSelectionMode, 'allDrops');
  assert.equal(
    rulesOf(result, 'unelected').rewardSelectionMode,
    'allDrops',
    'a routed task is not counted'
  );
  assert.equal(rulesOf(result, 'routed'), undefined, 'a Routed system counts no task');
  assert.equal(rulesOf(result, 'simple'), undefined, 'only its switched-off d100 tasks count');
  assert.deepEqual(
    reportOf(result).tasks.map((entry) => [entry.systemId, entry.taskId, entry.from, entry.to]),
    [
      ['d100', 'x', 'highestRankedDrop', 'allDrops'],
      ['simple', 's1', 'allDrops', 'highestRankedDrop'],
    ]
  );
  const tasks = Object.values(result.gatheringConfig.systems).flatMap((slice) => slice.tasks);
  assert.ok(tasks.every((entry) => !Object.hasOwn(entry, 'itemSelectionMode')));
});

test('a system with places but no slice gets no slice, and a place of no system votes nowhere', () => {
  const result = settle({
    systems: [{ id: 'bare', name: 'Bare' }],
    gatheringConfig: { systems: {} },
    environments: [
      place('a', 'bare', { eventPolicy: 'failureWithEvent' }),
      place('stray', 'gone', { eventPolicy: 'failureWithEvent' }),
    ],
  });
  assert.equal(result.gatheringConfig, undefined);
  assert.deepEqual(
    reportOf(result).places.map((entry) => entry.environmentId),
    ['a']
  );
  assert.ok(result.environments.every((environment) => !holdsOwn(environment)));
});

test('a second pass changes nothing, and a world with nothing different reports nothing', () => {
  const data = {
    gatheringConfig: {
      systems: {
        s: { resolutionMode: 'd100', tasks: [task('t', { itemSelectionMode: 'allDrops' })] },
      },
    },
    environments: [place('a', 's', { eventPolicy: 'failureWithEvent' })],
  };
  const first = settle(data);
  const again = settle({ ...data, ...first });
  assert.equal(again.gatheringConfig, undefined);
  assert.equal(again.environments, undefined);
  assert.deepEqual(reportOf(again), NOTHING);
  const same = settle({
    gatheringConfig: {
      systems: {
        s: {
          resolutionMode: 'd100',
          tasks: [task('t', { itemSelectionMode: 'highestRankedDrop' })],
        },
      },
    },
    environments: [
      place('a', 's', { eventSelectionMode: 'allDrops', eventPolicy: 'successWithEvent' }),
    ],
  });
  assert.deepEqual(reportOf(same), NOTHING);
  assert.equal(buildGatheringSystemRulesNotice(reportOf(same), () => undefined).message, '');
});

test('a pass that cannot finish is fatal and keeps the version below it', () => {
  const unreadable = {
    get systems() {
      throw new Error('probe: unreadable config');
    },
  };
  assert.throws(
    () => migrateGatheringSystemRules({ gatheringConfig: unreadable }),
    (error) => isFatalMigrationError(error) && error.downgradeTo === '1.40.0'
  );
});

test('the registry entry is the last, at its version, and states both caveats', () => {
  const entry = MIGRATIONS.at(-1);
  assert.equal(entry.version, GATHERING_SYSTEM_RULES_VERSION);
  assert.equal(entry.downgradeTo, '1.40.0');
  assert.equal(entry.downgradeLosesData, true);
  assert.deepEqual(
    [...entry.caveats],
    [
      MIGRATION_CAVEAT_CODES.CHANGED_PLACES_AND_TASKS_LISTED,
      MIGRATION_CAVEAT_CODES.REUPGRADE_DROPS_PLACE_EVENT_RULES,
    ]
  );
});

/** A world at 1.40.0 whose two places stored `failureWithEvent` and one the default. */
function storedWorld() {
  return new Map([
    ['migrationVersion', '1.40.0'],
    ['craftingSystems', [{ id: 's', name: 'Wildwood' }]],
    ['gatheringConfig', { systems: { s: { resolutionMode: 'd100', tasks: [] } } }],
    [
      'gatheringEnvironments',
      [
        place('fen', 's', { eventPolicy: 'failureWithEvent' }),
        place('moor', 's', { eventPolicy: 'failureWithEvent' }),
        place('glade', 's', { eventPolicy: 'successWithEvent' }),
      ],
    ],
  ]);
}
const runnerOver = (store, failing = new Set()) =>
  new MigrationRunner({
    getSetting: (key) => store.get(key),
    setSetting: async (key, value) => {
      if (failing.delete(key)) throw new Error(`probe: ${key} could not be saved`);
      store.set(key, structuredClone(value));
    },
  });

test('the runner settles once, keeps the report off the settings, and the GM is told', async () => {
  const store = storedWorld();
  const first = await runnerOver(store).run();
  assert.equal(first.ran, 1);
  assert.equal(store.get('migrationVersion'), GATHERING_SYSTEM_RULES_VERSION);
  assert.equal(store.get('gatheringConfig').systems.s.rules.eventPolicy, 'failureWithEvent');
  assert.ok(store.get('gatheringEnvironments').every((environment) => !holdsOwn(environment)));
  assert.ok(!(GATHERING_SYSTEM_RULES_REPORT_KEY in store.get('gatheringConfig')));
  const { posted, logged } = await dispatchMigrationSummary(first);
  assert.deepEqual(
    posted.map(([level]) => level),
    ['warn'],
    'one notice reaches the GM'
  );
  const detail = logged.map((entry) => entry.join(' ')).join('\n');
  assert.ok(detail.includes('Place glade') && !detail.includes('Place fen'), detail);
  assert.equal((await runnerOver(store).run()).ran, 0);
});

/** A d100 world at 1.40.0: three tasks, two of them `allDrops`, and places at the defaults, one
 * storing none, so the minority task and the place storing nothing change only with the rules. */
function minorityWorld(places) {
  return new Map([
    ['migrationVersion', '1.40.0'],
    ['craftingSystems', [{ id: 's', name: 'Wildwood' }]],
    [
      'gatheringConfig',
      {
        systems: {
          s: {
            resolutionMode: 'd100',
            tasks: [
              task('a1', { itemSelectionMode: 'allDrops' }),
              task('a2', { itemSelectionMode: 'allDrops' }),
              task('best', { itemSelectionMode: 'highestRankedDrop' }),
            ],
          },
        },
      },
    ],
    ['gatheringEnvironments', places],
  ]);
}
const toldGM = async (summary) => {
  const { posted, logged } = await dispatchMigrationSummary(summary);
  return {
    levels: posted.map(([level]) => level),
    detail: logged.map((entry) => entry.join(' ')).join('\n'),
  };
};

test('a pass whose rules were saved before a later write failed tells the GM on that pass', async () => {
  for (const failing of ['gatheringEnvironments', 'migrationVersion']) {
    const store = minorityWorld([place('glade', 's', { eventPolicy: 'successWithEvent' })]);
    const deferred = await runnerOver(store, new Set([failing])).run();
    assert.equal(deferred.deferred, true, failing);
    assert.equal(store.get('migrationVersion'), '1.40.0', 'the version waits');
    assert.equal(store.get('gatheringConfig').systems.s.rules.rewardSelectionMode, 'allDrops');
    const told = await toldGM(deferred);
    assert.deepEqual(told.levels, ['error', 'warn'], `${failing}: the deferral, then the notice`);
    assert.ok(told.detail.includes('Task best'), told.detail);
  }
});

test('a place storing no value of its own is named on the pass whose environments write failed', async () => {
  const store = minorityWorld([
    place('fen', 's', { eventPolicy: 'failureWithEvent' }),
    place('moor', 's', { eventPolicy: 'failureWithEvent' }),
    place('glade', 's'),
  ]);
  const deferred = await runnerOver(store, new Set(['gatheringEnvironments'])).run();
  assert.equal(store.get('gatheringConfig').systems.s.rules.eventPolicy, 'failureWithEvent');
  const told = await toldGM(deferred);
  assert.ok(told.detail.includes('Place glade') && !told.detail.includes('Place fen'), told.detail);
  const retried = await runnerOver(store).run();
  assert.equal(store.get('migrationVersion'), GATHERING_SYSTEM_RULES_VERSION);
  assert.equal(store.get('gatheringConfig').systems.s.rules.eventPolicy, 'failureWithEvent');
  assert.ok(store.get('gatheringEnvironments').every((environment) => !holdsOwn(environment)));
  assert.ok(retried.ran > 0);
});

test('a place of a system with no gathering slice is named when only the places were saved', async () => {
  const store = minorityWorld([place('glade', 's', { eventPolicy: 'failureWithEvent' })]);
  store.set('gatheringConfig', { systems: {} });
  const deferred = await runnerOver(store, new Set(['migrationVersion'])).run();
  assert.ok(!holdsOwn(store.get('gatheringEnvironments')[0]), 'the place was saved stripped');
  const told = await toldGM(deferred);
  assert.deepEqual(told.levels, ['error', 'warn']);
  assert.ok(told.detail.includes('Place glade'), told.detail);
});

test('a pass whose rules write itself failed tells the GM nothing of the rules', async () => {
  const store = minorityWorld([place('glade', 's', { eventPolicy: 'successWithEvent' })]);
  const deferred = await runnerOver(store, new Set(['gatheringConfig'])).run();
  assert.equal(store.get('gatheringConfig').systems.s.rules, undefined, 'nothing was saved');
  assert.deepEqual((await toldGM(deferred)).levels, ['error'], 'the deferral alone');
});

/** A world at 1.40.0 whose d100 system stored rules, and whose place and tasks hold `own`'s. */
function authoredWorld(placeOwn, taskOwn) {
  return new Map([
    ['migrationVersion', '1.40.0'],
    ['craftingSystems', [{ id: 's', name: 'Wildwood' }]],
    [
      'gatheringConfig',
      {
        systems: {
          s: {
            resolutionMode: 'd100',
            rules: {
              eventSelectionMode: 'highestRankedDrop',
              eventPolicy: 'failureWithEvent',
              rewardSelectionMode: 'allDrops',
            },
            tasks: [task('dig', taskOwn)],
          },
        },
      },
    ],
    ['gatheringEnvironments', [place('glade', 's', placeOwn)]],
  ]);
}

test('a system that stored rules, its places and tasks holding the defaults, tells the GM nothing', async () => {
  const store = authoredWorld(
    { eventSelectionMode: 'allDrops', eventPolicy: 'successWithEvent' },
    { itemSelectionMode: 'highestRankedDrop' }
  );
  const summary = await runnerOver(store).run();
  assert.deepEqual(summary.gatheringSystemRulesReport, NOTHING);
  assert.deepEqual(await toldGM(summary), { levels: [], detail: '' });
});

test('an own value a system’s stored rules overrode, not the default, goes to the console alone', async () => {
  const store = authoredWorld({ hazardPolicy: 'successWithHazard', eventLimit: 2 }, {});
  const told = await toldGM(await runnerOver(store).run());
  assert.deepEqual([told.levels, told.detail], [[], ''], 'the defaults are not named');
  const { gatheringConfig } = Object.fromEntries(store);
  assert.ok(!Object.hasOwn(gatheringConfig.systems.s.tasks[0], 'itemSelectionMode'));

  const overridden = authoredWorld(
    { eventSelectionMode: 'allDrops', eventPolicy: 'successWithEvent' },
    { itemSelectionMode: 'highestRankedDrop' }
  );
  overridden.set('gatheringConfig', {
    systems: {
      s: {
        resolutionMode: 'd100',
        rules: { eventPolicy: 'failureWithEvent' },
        tasks: [task('dig', { itemSelectionMode: 'allDrops' })],
      },
    },
  });
  overridden.set('gatheringEnvironments', [
    place('glade', 's', { eventSelectionMode: 'highestRankedDrop' }),
  ]);
  const consoleOnly = await toldGM(await runnerOver(overridden).run());
  assert.deepEqual(consoleOnly.levels, [], 'no toast');
  assert.ok(
    consoleOnly.detail.includes('Place glade') && consoleOnly.detail.includes('Task dig'),
    consoleOnly.detail
  );
});

test('the notice names each settled system, place and task, and its copy is the lang copy', async () => {
  const report = {
    systems: [
      {
        systemId: 's',
        systemName: 'Wildwood',
        rules: {
          eventSelectionMode: 'allDrops',
          eventPolicy: 'failureWithEvent',
          rewardSelectionMode: 'allDrops',
        },
      },
    ],
    places: [
      {
        systemId: 's',
        systemName: 'Wildwood',
        environmentId: 'g',
        environmentName: 'Glade',
        changes: [{ rule: 'eventPolicy', from: 'successWithEvent', to: 'failureWithEvent' }],
      },
    ],
    tasks: [
      {
        systemId: 's',
        systemName: 'Wildwood',
        taskId: 't',
        taskName: 'Dig',
        rule: 'rewardSelectionMode',
        from: 'highestRankedDrop',
        to: 'allDrops',
      },
    ],
  };
  const english = () => undefined;
  const notice = buildGatheringSystemRulesNotice(report, english);
  assert.equal(notice.severity, 'warn');
  const [systemLine] = notice.detail.split('\n');
  assert.ok(systemLine.includes('Wildwood'), systemLine);
  for (const [rule, value] of Object.entries(report.systems[0].rules)) {
    const words = `${gatheringRuleName(english, rule)}: ${gatheringRuleValueName(english, rule, value)}`;
    assert.ok(systemLine.includes(words), `${systemLine} names ${words}`);
  }
  assert.deepEqual(
    ['Wildwood', 'Glade', 'Dig'].map((name) => notice.detail.includes(name)),
    [true, true, true]
  );
  const lang = (await import('../lang/en.json', { with: { type: 'json' } })).default;
  for (const [key, copy] of Object.entries(gatheringSystemRulesNoticeCopy())) {
    assert.equal(
      key.split('.').reduce((node, part) => node?.[part], lang),
      copy,
      key
    );
  }
});

test('a weather change leaves a place under its system’s rules, never its own', async () => {
  const environment = place('raw', 's', { eventPolicy: 'failureWithEvent', conditions: {} });
  const { service } = makeRichState({ config: { systems: { s: { tasks: [] } } }, systemId: 's' });
  const policy = () =>
    resolveRulesForAttempt({}, service.composeEnvironment(environment, { id: 's' })).eventPolicy;
  const before = policy();
  await service.setConditions({ weather: 'rain' });
  assert.deepEqual([before, policy()], ['successWithEvent', 'successWithEvent']);
});

test('the startup election reads a slice the same after its tasks lose their own selection', () => {
  const straight = (own) =>
    task('dig', {
      resolutionMode: 'straight',
      ...own,
      resultGroups: [
        {
          id: 'g',
          name: 'Yield',
          results: [
            { id: 'r1', componentId: 'ore', quantity: 1 },
            { id: 'r2', componentId: 'ore', quantity: 2 },
          ],
        },
      ],
    });
  for (const value of ['allDrops', 'highestRankedDrop']) {
    const own = { itemSelectionMode: value };
    const data = {
      systems: [{ id: 's', name: 'S' }],
      gatheringConfig: {
        systems: { s: { tasks: [straight(own), task('a', own), task('b', own)] } },
      },
      environments: [],
    };
    const settled = settle(data);
    const after = { ...data, gatheringConfig: settled.gatheringConfig ?? data.gatheringConfig };
    const elect = (world) =>
      migrateGatheringSystemModes(structuredClone(world))._gatheringModeReport;
    const strip = ({ converted, switchedOff }) => ({
      converted: converted.length,
      switchedOff: switchedOff.map((entry) => entry.reason),
    });
    assert.deepEqual(strip(elect(after)), strip(elect(data)), value);
  }
});

test('a run started before the upgrade keeps its own reward and event rules', () => {
  const rows = ['first', 'second'].map((id) => ({
    id,
    componentId: 'ore',
    quantity: 1,
    dropRate: 100,
  }));
  const live = { id: 'env', rules: DEFAULTS, events: [], conditions: {} };
  const resolve = (snapshot) =>
    resolveRulesForAttempt(
      {},
      resolveRunSnapshotContext({
        run: { economyEvidence: { runtimeSnapshot: snapshot } },
        system: { id: 's' },
        environment: live,
      }).environment
    );
  const started = {
    task: task('t', { resolutionMode: 'd100', itemSelectionMode: 'allDrops', dropRows: rows }),
    events: [],
    rules: DEFAULTS,
    useLegacyTaskItemSelectionMode: true,
    eventSelectionMode: 'allDrops',
    eventLimit: 1,
    eventPolicy: 'successWithEvent',
    conditions: {},
  };
  assert.equal(resolve(started).rewardSelectionMode, 'allDrops', 'the task’s own selection');
  assert.equal(
    resolve({ ...started, useLegacyTaskItemSelectionMode: false }).rewardSelectionMode,
    'highestRankedDrop'
  );
  // Its recorded rules decide its events: the place's own fields beside them never override them.
  const beside = {
    eventSelectionMode: 'highestRankedDrop',
    eventLimit: 3,
    eventPolicy: 'failureWithEvent',
  };
  for (const useLegacyTaskItemSelectionMode of [true, false]) {
    const resolved = resolve({ ...started, ...beside, useLegacyTaskItemSelectionMode });
    assert.deepEqual(
      [resolved.eventSelectionMode, resolved.eventLimit, resolved.eventPolicy],
      [DEFAULTS.eventSelectionMode, DEFAULTS.eventLimit, DEFAULTS.eventPolicy]
    );
  }
  // An older snapshot recorded no rules, only the place's own event fields: they are kept.
  const { rules: _none, ...older } = {
    ...started,
    ...beside,
    useLegacyTaskItemSelectionMode: false,
  };
  const resolved = resolve(older);
  assert.deepEqual(
    [resolved.eventSelectionMode, resolved.eventLimit, resolved.eventPolicy],
    ['highestRankedDrop', 3, 'failureWithEvent'],
    'a snapshot with no rules keeps its own'
  );
});

test('a run started before the upgrade awards every hit it would have', async () => {
  const rows = ['first', 'second'].map((id) => ({
    id,
    componentId: 'ore',
    quantity: 1,
    dropRate: 100,
  }));
  const { service } = makeRichState({ rolls: [50, 50, 50] });
  const snapshot = {
    task: task('t', { resolutionMode: 'd100', itemSelectionMode: 'allDrops', dropRows: rows }),
    events: [],
    rules: DEFAULTS,
    useLegacyTaskItemSelectionMode: true,
    conditions: {},
  };
  const context = resolveRunSnapshotContext({
    run: { economyEvidence: { runtimeSnapshot: snapshot } },
    system: { id: 's' },
    environment: { id: 'env', rules: DEFAULTS, events: [], conditions: {} },
  });
  const result = await service.resolveD100Attempt({
    task: context.task,
    environment: context.environment,
  });
  assert.deepEqual(
    result.items.map((row) => row.id),
    ['first', 'second']
  );
});

// Frozen from 1.40.0: the rules a place and its task resolved under, over stored data.
const LEGACY_MODES = new Set(['highestRankedDrop', 'allDrops']);
function rulesAt140(storedRules, environment, runtimeTask) {
  const keys = storedRules && typeof storedRules === 'object' ? Object.keys(storedRules) : null;
  const hasSystemRules = !!keys && !(keys.length === 1 && keys[0] === 'progressiveEvents');
  const systemRules = normalizeGatheringRules(storedRules ?? {});
  if (hasSystemRules) return systemRules;
  const { eventSelectionMode, eventLimit, eventPolicy } = environment;
  const { progressiveEvents } = storedRules ?? {};
  const normalized = normalizeGatheringRules({
    eventSelectionMode,
    eventLimit,
    eventPolicy,
    progressiveEvents,
  });
  return {
    ...normalized,
    rewardSelectionMode: LEGACY_MODES.has(runtimeTask?.itemSelectionMode)
      ? runtimeTask.itemSelectionMode
      : normalized.rewardSelectionMode,
  };
}

test('downgraded to 1.40.0, every place and task resolves under the rules the upgrade left', () => {
  const minority = (id, systemId) => place(id, systemId, { eventPolicy: 'failureWithEvent' });
  const plain = (id, systemId) => place(id, systemId, { eventPolicy: 'successWithEvent' });
  const tasks = [
    task('a', { itemSelectionMode: 'allDrops' }),
    task('b', { itemSelectionMode: 'highestRankedDrop' }),
    task('c', { itemSelectionMode: 'highestRankedDrop' }),
  ];
  const result = settle({
    gatheringConfig: {
      systems: {
        defaults: { resolutionMode: 'd100', tasks },
        stub: { resolutionMode: 'd100', rules: { progressiveEvents: false }, tasks },
        settled: { resolutionMode: 'd100', tasks: tasks.slice(0, 1) },
      },
    },
    environments: [
      minority('d1', 'defaults'),
      plain('d2', 'defaults'),
      plain('d3', 'defaults'),
      minority('s1', 'stub'),
      plain('s2', 'stub'),
      plain('s3', 'stub'),
      minority('x1', 'settled'),
    ],
  });
  assert.equal(rulesOf(result, 'defaults'), undefined, 'the defaults are not written');
  assert.deepEqual(rulesOf(result, 'stub'), { progressiveEvents: false });
  const checked = [];
  for (const environment of result.environments) {
    const slice = result.gatheringConfig.systems[environment.craftingSystemId];
    for (const runtimeTask of slice.tasks) {
      const now = normalizeGatheringRules(slice.rules ?? {});
      assert.deepEqual(
        rulesAt140(slice.rules, environment, runtimeTask),
        now,
        `${environment.id} ${runtimeTask.id}`
      );
      checked.push(`${environment.id}:${runtimeTask.id}`);
    }
  }
  assert.equal(checked.length, 19);
});

test('the old spellings strip and vote: event and hazard limits, and the hazard selection', () => {
  const hazardBest = { hazardSelectionMode: 'highestRankedDrop' };
  const result = settle({
    gatheringConfig: { systems: { s: { resolutionMode: 'd100', tasks: [] } } },
    environments: [
      place('a', 's', { ...hazardBest, hazardLimit: 2 }),
      place('b', 's', { ...hazardBest, eventLimit: 3 }),
      place('c', 's', { eventSelectionMode: 'allDrops' }),
    ],
  });
  assert.equal(rulesOf(result, 's').eventSelectionMode, 'highestRankedDrop');
  assert.ok(result.environments.every((environment) => !holdsOwn(environment)));
  assert.deepEqual(
    reportOf(result).places.map((entry) => entry.environmentId),
    ['c']
  );
});
