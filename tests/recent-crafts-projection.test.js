import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { craftingFacade } from '../src/bootstrap/craftingFacade.js';
import { recentlyCrafted } from '../src/ui/model/workshopShelves.js';
import {
  RECENT_CRAFTS_LIMIT,
  projectRecentCrafts,
  projectRecentlyCraftedIds,
  recordedOutcomeIds,
  withRecentCrafts,
} from '../src/ui/presenters/recentCraftsProjection.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';

const made = (name, quantity, extra = {}) => ({ name, quantity, ...extra });
const run = (id, finishedAt, overrides = {}) => ({
  id,
  runType: 'crafting',
  recipeId: 'r1',
  status: 'succeeded',
  derivedStatus: 'succeeded',
  redacted: false,
  historyEntitled: true,
  finishedAt,
  createdResults: [made('Hatchet', 1, { componentId: 'c1' })],
  ...overrides,
});
const reading = (history, active = [], outcomeIds = {}) => ({
  history,
  active,
  now: 0,
  outcomeIds,
});
const ids = (entries) => entries.map((entry) => entry.runId);

describe('projectRecentCrafts', () => {
  it('lists the last three finished crafts of the recipe, newest first', () => {
    const history = [
      run('a', 10),
      run('b', 40),
      run('c', 20),
      run('d', 30),
      run('other', 99, { recipeId: 'r2' }),
    ];
    assert.equal(RECENT_CRAFTS_LIMIT, 3);
    assert.deepEqual(ids(projectRecentCrafts(history, 'r1')), ['b', 'd', 'c']);
  });

  it('leaves out runs of other kinds, redacted runs and runs still settling', () => {
    const history = [
      run('salvage', 5, { runType: 'salvage' }),
      run('gathering', 5, { runType: 'gathering', recipeId: null }),
      run('hidden', 6, { redacted: true }),
      run('settling', 9, { recoveryEvidence: { status: 'planned' } }),
      run('ok', 1),
    ];
    assert.deepEqual(ids(projectRecentCrafts(history, 'r1')), ['ok']);
  });

  it('reports failed and cancelled runs as finished, with what they made', () => {
    const history = [
      run('f', 3, { status: 'failed', derivedStatus: 'failed', createdResults: [] }),
      run('x', 2, { status: 'cancelled', derivedStatus: 'cancelled', createdResults: [] }),
    ];
    const [failed, cancelled] = projectRecentCrafts(history, 'r1');
    assert.equal(failed.outcome, 'failed');
    assert.equal(cancelled.outcome, 'cancelled');
    assert.equal(failed.made.length, 0);
  });

  it('sums equal results across steps and keeps an unrecorded amount unknown', () => {
    const [entry] = projectRecentCrafts(
      [
        run('m', 5, {
          createdResults: [
            made('Sheath', 1, { componentId: 'c2' }),
            made('Sheath', 2, { componentId: 'c2' }),
            made('Gone', null, { itemUuid: 'Item.gone' }),
            made('Nothing', 0, { componentId: 'c3' }),
            { quantity: 1 },
          ],
        }),
      ],
      'r1'
    );
    assert.deepEqual(entry.made, [
      { name: 'Sheath', quantity: 3 },
      { name: 'Gone', quantity: null },
      { name: '', quantity: 1 },
    ]);
  });

  it('tolerates old entries missing their fields', () => {
    const history = [
      null,
      { id: 'old', runType: 'crafting', recipeId: 'r1', status: 'succeeded' },
      run('dated', 4),
    ];
    const entries = projectRecentCrafts(history, 'r1');
    assert.deepEqual(ids(entries), ['dated', 'old']);
    assert.equal(entries[1].finishedAt, null);
    assert.deepEqual(entries[1].made, []);
    assert.deepEqual(projectRecentCrafts(undefined, 'r1'), []);
    assert.deepEqual(projectRecentCrafts(history, ''), []);
  });
});

describe('withRecentCrafts', () => {
  it('adds the list to a recipe shown in full', () => {
    const detail = withRecentCrafts({ id: 'r1' }, () => reading([run('a', 1)]));
    assert.deepEqual(ids(detail.recentCrafts), ['a']);
  });

  it('never reads history for a teaser, and gives it no list', () => {
    let reads = 0;
    const teaser = { id: 'r1', redaction: { redacted: true } };
    const result = withRecentCrafts(teaser, () => {
      reads += 1;
      return reading([run('a', 1)]);
    });
    assert.equal(reads, 0);
    assert.ok(!('recentCrafts' in result));
    assert.equal(
      withRecentCrafts(null, () => reading([])),
      null
    );
  });

  it('names the tier a run reached from the recipe current tiers, and nothing once it is gone', () => {
    const tiers = [{ id: 't2', ids: ['t1', 't2'], names: ['Fine', 'Masterwork'] }];
    const read = () => reading([run('a', 1), run('b', 2)], [], { a: 't2', b: 'removed' });
    const { recentCrafts } = withRecentCrafts({ id: 'r1', outcomeTiers: tiers }, read);
    assert.equal(recentCrafts.find((entry) => entry.runId === 'a').tier, 'Masterwork');
    assert.ok(!('tier' in recentCrafts.find((entry) => entry.runId === 'b')));
    const plain = withRecentCrafts({ id: 'r1' }, read);
    assert.ok(plain.recentCrafts.every((entry) => !('tier' in entry)));
  });
});

describe('recordedOutcomeIds', () => {
  it('reads the tier from the last finished step check result', () => {
    const recorded = [
      {
        id: 'a',
        steps: [
          { status: 'succeeded', lastCheckResult: { data: { outcomeId: 'early' } } },
          { status: 'failed', lastCheckResult: { data: { outcomeId: 'late' } } },
        ],
      },
      { id: 'b', steps: [{ status: 'succeeded', lastCheckResult: { data: {} } }] },
      { id: 'c', steps: [{ status: 'inProgress', lastCheckResult: { data: { outcomeId: 'x' } } }] },
      { steps: [] },
    ];
    assert.deepEqual(recordedOutcomeIds(recorded), { a: 'late' });
    assert.deepEqual(recordedOutcomeIds(null), {});
  });
});

describe('crafts under way and rewards to choose', () => {
  const now = 1000;
  const underWay = (id, startedAt, overrides = {}) =>
    run(id, null, {
      status: 'inProgress',
      derivedStatus: 'inProgress',
      startedAt,
      createdResults: [],
      ...overrides,
    });
  const project = (history, active, options = {}) =>
    projectRecentCrafts(history, 'r1', { active, now, ...options });

  it('counts a craft under way among the last three, ordered by when each started', () => {
    const history = [run('old', 50, { startedAt: 10 }), run('mid', 60, { startedAt: 30 })];
    const entries = project(history, [underWay('going', 40), underWay('late', 5)]);
    assert.deepEqual(ids(entries), ['going', 'mid', 'old']);
    assert.equal(entries[0].outcome, 'underWay');
    assert.equal(entries[1].outcome, 'succeeded');
  });

  it('falls back to the finish time for a run that recorded no start', () => {
    const history = [run('a', 90, { startedAt: null }), run('b', 20, { startedAt: 10 })];
    assert.deepEqual(ids(project(history, [underWay('c', 50)])), ['a', 'c', 'b']);
  });

  it('describes what a craft under way waits on in the Journal terms', () => {
    const wait = (overrides) => project([], [underWay('u', 1, overrides)])[0].wait;
    assert.equal(wait({ timeGate: { availableAt: 1500 } }).kind, 'gate');
    assert.equal(wait({ timeGate: { availableAt: 1500 } }).availableAt, 1500);
    assert.equal(wait({ pauseState: { remainingSeconds: 60 } }).kind, 'paused');
    assert.equal(wait({ awaitingChoice: true }).kind, 'attention');
    assert.equal(wait({}).kind, 'none');
  });

  it('leaves out an under-way run another recipe owns, a redacted one and another kind', () => {
    const active = [
      underWay('other', 5, { recipeId: 'r2' }),
      underWay('hidden', 6, { redacted: true, recipeId: null }),
      underWay('salvage', 7, { runType: 'salvage' }),
      underWay('mine', 8),
    ];
    assert.deepEqual(ids(project([], active)), ['mine']);
  });

  it('reads a closed run with no known status as unknown, never a success', () => {
    const odd = run('odd', 5, { status: 'mystery', derivedStatus: 'mystery' });
    assert.equal(projectRecentCrafts([odd], 'r1')[0].outcome, 'unknown');
  });

  it('keeps a run awaiting a pick, whose results are withheld, marked as both', () => {
    const pick = run('pick', 30, { awardChoicePending: true, historyEntitled: false });
    const [entry] = project([], [pick]);
    assert.equal(entry.rewardPending, true);
    assert.equal(entry.withheld, true);
  });

  it('marks a finished craft that owes a reward pick', () => {
    const pick = run('pick', 30, { awardChoicePending: true });
    const [entry] = project([], [pick]);
    assert.equal(entry.rewardPending, true);
    assert.equal(entry.outcome, 'succeeded');
  });
});

const TIERS = [{ id: 't1', ids: ['t1'], names: ['Masterwork'] }];
const ACTOR = { id: 'actor-1', uuid: 'Actor.actor-1', name: 'Akra' };
const SYSTEM = { id: 'sys-1', name: 'Smithing', resolutionMode: 'simple' };
const RECIPE = { id: 'r1', name: 'Camp Hatchet', getExecutionSteps: () => [{ id: 's0' }] };
const record = (id, finishedAt, results) => ({
  id,
  craftingSystemId: 'sys-1',
  recipeId: 'r1',
  status: 'succeeded',
  startedAt: 1,
  finishedAt,
  steps: [{ stepId: 's0', index: 0, status: 'succeeded', createdResults: results }],
});

function journalListing({
  visible,
  viewer,
  records,
  active = [],
  dismissed = [],
  recipeVisibility = { evaluateRecipeAccess: () => ({ visible }) },
  options = {},
  recipes = [RECIPE],
}) {
  const builder = new RunJournalBuilder({
    craftingRunManager: { getActiveRuns: () => active, getRunHistory: () => records },
    recipeManager: { getRecipe: (id) => recipes.find((recipe) => recipe.id === id) ?? null },
    resolutionModeService: { getMode: () => 'simple' },
    getDismissedRunKeys: () => dismissed,
    recipeVisibility,
    getSystem: (id) => (id === SYSTEM.id ? SYSTEM : null),
  });
  return builder.buildListing({ actor: ACTOR, viewer, ...options });
}

const journalHistory = (options) => journalListing(options).history;

describe('the Journal decides what a viewer may see', () => {
  const records = [record('a', 20, [{ name: 'Camp Hatchet', quantity: 1, componentId: 'c1' }])];

  it('lists the run for a player who may see the recipe', () => {
    const history = journalHistory({ visible: true, viewer: { isGM: false }, records });
    const [entry] = projectRecentCrafts(history, 'r1');
    assert.deepEqual(entry.made, [{ name: 'Camp Hatchet', quantity: 1 }]);
  });

  it('hides a run the Journal redacts, and shows it to a GM', () => {
    const hidden = journalHistory({ visible: false, viewer: { isGM: false }, records });
    assert.equal(hidden[0].redacted, true);
    assert.deepEqual(projectRecentCrafts(hidden, 'r1'), []);
    const gm = journalHistory({ visible: false, viewer: { isGM: true }, records });
    assert.equal(projectRecentCrafts(gm, 'r1').length, 1);
  });

  it('hides an under-way run the Journal redacts, and shows it to a player who may see it', () => {
    const going = { ...record('going', null, []), status: 'inProgress', finishedAt: null };
    const listing = (visible, isGM) =>
      journalListing({ visible, viewer: { isGM }, records: [], active: [going] });
    const shown = listing(true, false);
    assert.deepEqual(ids(projectRecentCrafts([], 'r1', { active: shown.activeRuns })), ['going']);
    const hidden = listing(false, false);
    assert.equal(hidden.activeRuns[0].redacted, true);
    assert.deepEqual(projectRecentCrafts([], 'r1', { active: hidden.activeRuns }), []);
    const gm = listing(false, true);
    assert.equal(projectRecentCrafts([], 'r1', { active: gm.activeRuns }).length, 1);
  });

  it('keeps the run and withholds its results when the evaluator is missing or throws', () => {
    const gone = { evaluateRecipeAccess: undefined };
    const broken = {
      evaluateRecipeAccess: () => {
        throw new Error('no access');
      },
    };
    for (const recipeVisibility of [gone, broken]) {
      const player = journalHistory({ viewer: { isGM: false }, records, recipeVisibility });
      assert.equal(player[0].redacted, false);
      assert.equal(player[0].historyEntitled, false);
      const [entry] = projectRecentCrafts(player, 'r1', { outcomeIds: { a: 't1' }, tiers: TIERS });
      assert.equal(entry.withheld, true);
      assert.deepEqual(entry.made, []);
      assert.ok(!('tier' in entry), 'no tier for a viewer the Journal does not entitle');
      const gm = journalHistory({ viewer: { isGM: true }, records, recipeVisibility });
      assert.equal(gm[0].historyEntitled, true);
      const [seen] = projectRecentCrafts(gm, 'r1', { outcomeIds: { a: 't1' }, tiers: TIERS });
      assert.equal(seen.tier, 'Masterwork');
      assert.ok(!('withheld' in seen));
    }
  });

  it('lists a run the viewer dismissed in the Journal, and still hides a redacted one', () => {
    const dismissed = [JSON.stringify([ACTOR.uuid, 'crafting', 'a'])];
    const kept = (visible, options) =>
      journalListing({ visible, viewer: { isGM: false }, records, dismissed, options }).history;
    assert.equal(kept(true, {}).length, 0, 'the Journal itself hides it');
    const shown = kept(true, { includeDismissed: true });
    assert.deepEqual(ids(projectRecentCrafts(shown, 'r1')), ['a']);
    const hidden = kept(false, { includeDismissed: true });
    assert.equal(hidden[0].redacted, true);
    assert.deepEqual(projectRecentCrafts(hidden, 'r1'), []);
  });

  it('builds only the asked recipe and reads visibility once per run of it', () => {
    const other = { ...RECIPE, id: 'r2', name: 'Other' };
    const many = [
      record('a', 20, []),
      { ...record('b', 30, []), recipeId: 'r2' },
      { ...record('c', 40, []), recipeId: 'r2' },
    ];
    let asked = 0;
    const recipeVisibility = {
      evaluateRecipeAccess: () => {
        asked += 1;
        return { visible: true };
      },
    };
    const listing = (recipeId) =>
      journalListing({
        viewer: { isGM: false },
        records: many,
        recipeVisibility,
        recipes: [RECIPE, other],
        options: { recipeId },
      });
    assert.deepEqual(
      listing('r1').history.map((run) => run.recipeId),
      ['r1']
    );
    assert.equal(asked, 1);
    asked = 0;
    assert.equal(listing('r2').history.length, 2);
    assert.equal(asked, 2);
  });

  it('draws a multi-step run as one entry with every step made', () => {
    const multi = {
      ...record('m', 30, []),
      steps: [
        {
          stepId: 's0',
          index: 0,
          status: 'succeeded',
          createdResults: [{ name: 'Blade', quantity: 1, componentId: 'b' }],
        },
        {
          stepId: 's1',
          index: 1,
          status: 'succeeded',
          createdResults: [{ name: 'Grip', quantity: 2, componentId: 'g' }],
        },
      ],
    };
    const history = journalHistory({ visible: true, viewer: { isGM: false }, records: [multi] });
    const entries = projectRecentCrafts(history, 'r1');
    assert.equal(entries.length, 1);
    assert.equal(entries[0].made.length, 2);
  });
});

describe('hydrateCraftingRecipe', () => {
  const originalGame = globalThis.game;
  afterEach(() => {
    Object.defineProperty(globalThis, 'game', {
      value: originalGame,
      configurable: true,
      writable: true,
    });
  });

  function facadeWith({ detail, history, active = [], recorded = [], actor = ACTOR }) {
    Object.defineProperty(globalThis, 'game', {
      value: { user: { isGM: false } },
      configurable: true,
      writable: true,
    });
    const reads = { history: 0, args: [] };
    const facade = Object.assign(Object.create(craftingFacade), {
      _requireReady() {},
      recipeManager: {},
      _resolveCraftingSources: () => ({ craftingActor: actor, componentSourceActors: [] }),
      _getCraftingListingBuilder: () => ({ buildRecipeDetail: () => detail }),
      _journalBuilderFor: () => ({
        buildListing: (args) => {
          reads.history += 1;
          reads.args.push(args);
          return { history, activeRuns: active, worldTime: 500 };
        },
      }),
      craftingRunManager: { getRunHistory: () => recorded },
    });
    return { facade, reads };
  }

  it('gives the hydrated recipe its recent crafts, and reads no history for a teaser', () => {
    const full = facadeWith({ detail: { id: 'r1' }, history: [run('a', 1)] });
    assert.deepEqual(ids(full.facade.hydrateCraftingRecipe({ recipeId: 'r1' }).recentCrafts), [
      'a',
    ]);
    const teaser = facadeWith({
      detail: { id: 'r1', redaction: { redacted: true } },
      history: [run('a', 1)],
    });
    assert.ok(!('recentCrafts' in teaser.facade.hydrateCraftingRecipe({ recipeId: 'r1' })));
    assert.equal(teaser.reads.history, 0);
  });

  it('hydrates the crafts under way and the tier a finished run reached', () => {
    const tiers = [{ id: 't1', ids: ['t1'], names: ['Masterwork'] }];
    const { facade } = facadeWith({
      detail: { id: 'r1', outcomeTiers: tiers },
      history: [run('done', 20, { startedAt: 10 })],
      active: [
        run('going', null, { status: 'inProgress', derivedStatus: 'inProgress', startedAt: 30 }),
      ],
      recorded: [
        {
          id: 'done',
          recipeId: 'r1',
          steps: [{ status: 'succeeded', lastCheckResult: { data: { outcomeId: 't1' } } }],
        },
      ],
    });
    const crafts = facade.hydrateCraftingRecipe({ recipeId: 'r1' }).recentCrafts;
    assert.deepEqual(ids(crafts), ['going', 'done']);
    assert.equal(crafts[1].tier, 'Masterwork');
  });

  it('answers an empty list with no crafting character', () => {
    const none = facadeWith({ detail: { id: 'r1' }, history: [], actor: null });
    assert.deepEqual(none.facade.hydrateCraftingRecipe({ recipeId: 'r1' }).recentCrafts, []);
  });

  it('draws no card, and warns once, when the Journal cannot be read', (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    const broken = facadeWith({ detail: { id: 'r1' }, history: [] });
    broken.facade._journalBuilderFor = () => ({
      buildListing: () => {
        throw new Error('boom');
      },
    });
    for (let read = 0; read < 2; read += 1) {
      const detail = broken.facade.hydrateCraftingRecipe({ recipeId: 'r1' });
      assert.ok(!('recentCrafts' in detail), 'not an empty list, which would say never crafted');
    }
    assert.ok(warn.mock.callCount() <= 1);
  });

  it('reads the Journal over the station presence view it is given', () => {
    const { facade } = facadeWith({ detail: { id: 'r1' }, history: [] });
    const seen = [];
    const builder = { buildListing: () => ({ history: [], activeRuns: [], worldTime: 1 }) };
    facade._journalBuilderFor = (presentTools) => {
      seen.push(presentTools);
      return builder;
    };
    const station = { systemId: 'smithing', componentIds: [], toolIds: ['anvil'] };
    facade._journalRunsFor(ACTOR, 'r1', station);
    assert.deepEqual(seen, [station]);
  });

  it('reads the Journal for the one recipe, dismissed runs included, each time', () => {
    const { facade, reads } = facadeWith({ detail: { id: 'r1' }, history: [] });
    facade.hydrateCraftingRecipe({ recipeId: 'r1' });
    facade._getCraftingListingBuilder = () => ({ buildRecipeDetail: () => ({ id: 'r2' }) });
    facade.hydrateCraftingRecipe({ recipeId: 'r2' });
    assert.deepEqual(
      reads.args.map(({ recipeId, includeDismissed }) => [recipeId, includeDismissed]),
      [
        ['r1', true],
        ['r2', true],
      ]
    );
  });
});

describe('recently crafted recipes', () => {
  const crafted = (id, recipeId, startedAt, extra = {}) =>
    run(id, startedAt + 5, { recipeId, startedAt, ...extra });

  it('lists each recipe once, the latest craft first, and counts every way a craft ends', () => {
    const history = [
      crafted('a1', 'a', 10),
      crafted('b1', 'b', 30, { status: 'failed', derivedStatus: 'failed' }),
      crafted('a2', 'a', 20),
      crafted('c1', 'c', 5, { status: 'cancelled', derivedStatus: 'cancelled' }),
    ];
    const active = [crafted('d1', 'd', 40, { status: 'inProgress', derivedStatus: 'inProgress' })];
    assert.deepEqual(projectRecentlyCraftedIds(history, active), ['d', 'b', 'a', 'c']);
  });

  it('leaves out salvage, gathering, redacted runs and runs still settling', () => {
    const history = [
      crafted('s', 'a', 9, { runType: 'salvage' }),
      crafted('g', 'b', 9, { runType: 'gathering', recipeId: null }),
      crafted('h', 'c', 9, { redacted: true }),
      crafted('p', 'd', 9, { recoveryEvidence: { status: 'planned' } }),
      crafted('ok', 'e', 1),
    ];
    assert.deepEqual(projectRecentlyCraftedIds(history, []), ['e']);
  });

  it('names no recipe the Journal redacts, and every one to a GM, dismissed runs included', () => {
    const records = [record('a', 20, [])];
    const dismissed = [JSON.stringify([ACTOR.uuid, 'crafting', 'a'])];
    const read = (visible, isGM) => {
      const listing = journalListing({
        visible,
        viewer: { isGM },
        records,
        dismissed,
        options: { includeDismissed: true },
      });
      return projectRecentlyCraftedIds(listing.history, listing.activeRuns);
    };
    assert.deepEqual(read(true, false), ['r1']);
    assert.deepEqual(read(false, false), []);
    assert.deepEqual(read(false, true), ['r1']);
  });

  it('drops a recipe the listing no longer shows and never names a redacted teaser', () => {
    const row = (id, redacted = false) => ({ id, redaction: { redacted } });
    const rows = [row('a'), row('teaser', true), row('b')];
    const held = recentlyCrafted(rows, ['gone', 'teaser', 'b', 'a']);
    assert.deepEqual(
      held.map((item) => item.id),
      ['b', 'a']
    );
    assert.ok(held[0].craftedRank > held[1].craftedRank);
  });

  it('reads the Journal once for a listing and names only the recipes it shows in full', () => {
    Object.defineProperty(globalThis, 'game', {
      value: { user: { isGM: false } },
      configurable: true,
      writable: true,
    });
    let reads = 0;
    const summaries = Array.from({ length: 500 }, (_, index) => ({
      id: `r${index}`,
      redaction: { redacted: index === 8 },
    }));
    const facade = Object.assign(Object.create(craftingFacade), {
      _requireReady() {},
      recipeManager: {},
      _resolveCraftingSources: () => ({ craftingActor: ACTOR, componentSourceActors: [] }),
      _getCraftingListingBuilder: () => ({ buildListing: () => ({ summaries }) }),
      _journalBuilderFor: () => ({
        buildListing: () => {
          reads += 1;
          return {
            history: [crafted('x', 'r7', 3), crafted('y', 'r8', 4), crafted('z', 'gone', 5)],
            activeRuns: [],
          };
        },
      }),
    });
    const listing = facade.listCraftingForActor();
    assert.equal(reads, 1);
    assert.deepEqual(listing.recentlyCraftedIds, ['r7']);
  });
});
