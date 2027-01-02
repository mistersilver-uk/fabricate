import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { craftingFacade } from '../src/bootstrap/craftingFacade.js';
import {
  RECENT_CRAFTS_LIMIT,
  projectRecentCrafts,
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
  finishedAt,
  createdResults: [made('Hatchet', 1, { componentId: 'c1' })],
  ...overrides,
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

  it('leaves out runs of other kinds, redacted runs and runs still going', () => {
    const history = [
      run('salvage', 5, { runType: 'salvage' }),
      run('gathering', 5, { runType: 'gathering', recipeId: null }),
      run('hidden', 6, { redacted: true }),
      run('going', 7, { status: 'inProgress', derivedStatus: 'inProgress' }),
      run('waiting', 8, { derivedStatus: 'waiting' }),
      run('pick', 9, { awardChoicePending: true }),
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
    const detail = withRecentCrafts({ id: 'r1' }, () => [run('a', 1)]);
    assert.deepEqual(ids(detail.recentCrafts), ['a']);
  });

  it('never reads history for a teaser, and gives it no list', () => {
    let reads = 0;
    const teaser = { id: 'r1', redaction: { redacted: true } };
    const result = withRecentCrafts(teaser, () => {
      reads += 1;
      return [run('a', 1)];
    });
    assert.equal(reads, 0);
    assert.ok(!('recentCrafts' in result));
    assert.equal(
      withRecentCrafts(null, () => []),
      null
    );
  });
});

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

function journalHistory({ visible, viewer, records }) {
  const builder = new RunJournalBuilder({
    craftingRunManager: { getActiveRuns: () => [], getRunHistory: () => records },
    recipeManager: { getRecipe: (id) => (id === RECIPE.id ? RECIPE : null) },
    resolutionModeService: { getMode: () => 'simple' },
    recipeVisibility: { evaluateRecipeAccess: () => ({ visible }) },
    getSystem: (id) => (id === SYSTEM.id ? SYSTEM : null),
  });
  return builder.buildListing({ actor: ACTOR, viewer }).history;
}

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

  function facadeWith({ detail, history, actor = ACTOR }) {
    Object.defineProperty(globalThis, 'game', {
      value: { user: { isGM: false } },
      configurable: true,
      writable: true,
    });
    const reads = { history: 0 };
    const facade = Object.assign(Object.create(craftingFacade), {
      _requireReady() {},
      recipeManager: {},
      _resolveCraftingSources: () => ({ craftingActor: actor, componentSourceActors: [] }),
      _getCraftingListingBuilder: () => ({ buildRecipeDetail: () => detail }),
      _getRunJournalBuilder: () => ({
        buildListing: () => {
          reads.history += 1;
          return { history };
        },
      }),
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

  it('answers an empty list with no crafting character, and survives a Journal failure', () => {
    const none = facadeWith({ detail: { id: 'r1' }, history: [], actor: null });
    assert.deepEqual(none.facade.hydrateCraftingRecipe({ recipeId: 'r1' }).recentCrafts, []);
    const broken = facadeWith({ detail: { id: 'r1' }, history: [] });
    broken.facade._getRunJournalBuilder = () => ({
      buildListing: () => {
        throw new Error('boom');
      },
    });
    assert.deepEqual(broken.facade.hydrateCraftingRecipe({ recipeId: 'r1' }).recentCrafts, []);
  });
});
