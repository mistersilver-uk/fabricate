/**
 * The Journal asks each run's own settle which picks it would refuse: the facade routes a gathering
 * run to gathering's settle and any other to crafting's, an engine that cannot settle answers
 * nothing, and the face disables a member the settle refuses.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { setGatheringEngine } from '../src/bootstrap/gatheringRuntime.js';
import { journalFacade } from '../src/bootstrap/journalFacade.js';
import { gatheringAwardChoiceClaimability } from '../src/systems/gatheringAwardChoiceSettle.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';

const SYSTEM = Object.freeze({ id: 'sys-1', components: [{ id: 'herb', name: 'Herb' }] });
const KEPT = Object.freeze({ id: 'kept', kind: 'component', componentId: 'herb', quantity: 1 });
const GONE = Object.freeze({ id: 'gone', kind: 'component', componentId: 'deleted', quantity: 1 });
const RUN = Object.freeze({
  id: 'run-1',
  craftingSystemId: SYSTEM.id,
  environmentId: 'env-1',
  taskId: 'task-1',
  userId: 'user-1',
  status: 'succeeded',
  lifecycleVersion: 1,
  runRevision: 0,
  pendingAwardChoices: [
    { choiceId: 'cg', awardStrategy: 'anyOne', count: 1, alternatives: [KEPT, GONE] },
  ],
});
const ACTOR = { id: 'actor-1', uuid: 'Actor.actor-1', name: 'Akra', isOwner: true };

/** A gathering engine that can settle `SYSTEM`'s picks, its components named by `SYSTEM`. */
const settlingEngine = () => ({
  runManager: {},
  resultCreator: { currencyContext: () => ({ recipe: null, seams: {} }) },
  systemManager: { getItems: () => SYSTEM.components, getSystem: () => SYSTEM },
  _allSystems: () => new Map([[SYSTEM.id, SYSTEM]]),
});

test('the facade asks gathering for a gathering run and crafting for any other', () => {
  const asked = [];
  const craftingEngine = {
    awardChoiceClaimability: (run) => {
      asked.push(run.id);
      return () => 'crafting-says';
    },
  };
  setGatheringEngine(settlingEngine());
  try {
    const builder = { ...journalFacade, craftingEngine }._getRunJournalBuilder();
    const read = (runType) => builder._awardChoiceClaimability({ run: RUN, actor: ACTOR, runType });
    const gathering = read('gathering');
    assert.equal(gathering(KEPT), null, 'a member its system still holds is claimable');
    assert.equal(typeof gathering(GONE), 'string', 'a deleted component is refused');
    assert.deepEqual(asked, [], 'crafting is not asked of a gathering run');
    assert.equal(read(undefined)(KEPT), 'crafting-says');
    assert.deepEqual(asked, ['run-1']);
  } finally {
    setGatheringEngine(null);
  }
});

test('an engine that cannot settle a pick answers no claimability', () => {
  assert.equal(gatheringAwardChoiceClaimability(null, RUN, ACTOR), null);
  const { runManager: _none, ...engine } = settlingEngine();
  assert.equal(gatheringAwardChoiceClaimability(engine, RUN, ACTOR), null);
});

test("the face offers a member gathering's settle refuses as unclaimable", () => {
  const listing = new RunJournalBuilder({
    gatheringRunSource: { getActiveRuns: () => [], getRunHistory: () => [RUN] },
    getGatheringTask: () => ({ id: 'task-1', name: 'Forage' }),
    getAwardChoiceClaimability: () => (member) =>
      member.id === GONE.id ? 'componentMissing' : null,
    localize: (key) => key,
    nowWorldTime: () => 200,
  }).buildListing({ actor: ACTOR, viewer: { id: 'user-1', isGM: false } });
  const [choice] = listing.activeRuns[0].awardChoices;
  const reasons = choice.alternatives.map((entry) => [entry.id, entry.unclaimable ?? null]);
  assert.deepEqual(reasons, [
    ['kept', null],
    ['gone', 'componentMissing'],
  ]);
});
