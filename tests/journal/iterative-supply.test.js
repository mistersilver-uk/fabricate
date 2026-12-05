/**
 * What a character's Session Supply reads in the Journal (issue 3081, D-6): the pool chip's rows,
 * a card's note when no session is left, the actions caption and the run badges, over the lab's
 * `supply*` states, each read at a world time so a tick recomputes it with no actor write.
 */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import {
  supplyCaption,
  supplyRows,
  readyCards,
  readyStatus,
  supplyViewOf,
  withSupply,
} from '../../src/ui/presenters/iterative/iterativeSupply.js';
import { runAttentionPresentation } from '../../src/ui/svelte/apps/journal/journalRunStatus.js';
import {
  WORKPIECE_NOW as NOW,
  WORKPIECE_ACTOR,
  WORKPIECE_PLAYER,
  installWorkpieceEnv,
  workpieceActor,
  workpieceContent,
  workpieceListing,
  workpieceLocalize as localize,
} from '../helpers/iterativeJournalListing.js';
import { makeGetFlag, seedFabricateFlag } from '../view-lab/world/labFlags.js';
import { seedIterativeWorkpieces } from '../view-lab/world/labIterativeRuns.js';
import { seedSupplyEntries } from '../view-lab/world/labIterativeSupply.js';

before(installWorkpieceEnv);

const HOUR = 3600;
const IRONWORKS = 'lab-ironworks';

/** A character holding the entry the lab `iterative` state names, or `entry`, read by `getFlag`. */
function actorFor(iterative, entry = null) {
  const actor = workpieceActor();
  seedSupplyEntries([actor], iterative);
  if (entry) seedFabricateFlag(actor, ['fabricate', 'sessionSupply'], { [IRONWORKS]: entry });
  actor.getFlag = makeGetFlag(actor);
  return actor;
}

/** The Journal's listing of a `state` scenario's runs over the lab's `iterative` supply state. */
function listingOf(state, iterative, { entry = null, now = NOW, edit = () => {} } = {}) {
  const actor = actorFor(iterative, entry);
  const { content } = workpieceContent(iterative);
  const containers = seedIterativeWorkpieces(
    {
      actorUuid: WORKPIECE_ACTOR.uuid,
      userId: WORKPIECE_PLAYER.id,
      systems: content.systems,
      recipes: content.recipes,
    },
    state
  );
  const active = Object.values(containers.craftingRuns.active);
  edit(active);
  return { actor, listing: workpieceListing({ active, iterative, actor, now }) };
}

const runOf = (listing, id) => listing.activeRuns.find((run) => run.id === id);
const rowsOf = (listing, now = NOW) => supplyRows(listing.activeRuns, now, localize);
const hammerOf = (run) => run.iterative.cards.find((card) => card.actionId === 'hammer');

describe('the pool chip, state by state', () => {
  const CASES = [
    {
      state: 'supply',
      tone: 'accent',
      sub: 'next',
      bank: 5,
      title: '3 sessions to spend',
      text: 'Next in 6 hours of game time · banks up to 5. Your GM can also grant more.',
    },
    {
      state: 'supplyUncapped',
      tone: 'accent',
      sub: 'next',
      bank: null,
      title: '3 sessions to spend',
      text: 'Next in 6 hours of game time.',
    },
    {
      state: 'supplyEmpty',
      tone: 'warning',
      sub: 'granted',
      bank: null,
      title: 'No sessions to spend',
      text: 'Your GM grants more.',
    },
    {
      state: 'supplyFull',
      tone: 'accent',
      sub: 'full',
      bank: 5,
      title: '5 sessions to spend',
      text: 'Banked to the limit of 5. Complete one to keep building.',
    },
    {
      state: 'supplyInvalid',
      tone: 'warning',
      sub: 'unreadable',
      bank: null,
      title: 'Sessions can’t be counted',
      text: 'Ask your GM to review this system’s Sessions settings.',
    },
  ];
  for (const { state, ...expected } of CASES) {
    test(`${state} reads ${expected.title}`, () => {
      const { listing } = listingOf('iterative-list', state);
      const rows = rowsOf(listing);
      assert.equal(rows.length, 1, 'one chip for the one system');
      assert.deepEqual(
        { ...rows[0], systemId: undefined, named: undefined },
        { ...expected, systemId: undefined, named: undefined }
      );
      assert.equal(rows[0].systemId, IRONWORKS);
      assert.equal(rows[0].named, false);
    });
  }

  test('an unlimited system has no supply to state, so it draws no row', () => {
    const { listing } = listingOf('iterative-list', 'supplyUnlimited');
    assert.ok(listing.activeRuns.length > 0, 'NON-VACUITY: the system holds active runs');
    assert.deepEqual(rowsOf(listing), []);
  });

  test('a limited system beside an unlimited one is the only chip, and unnamed', () => {
    const unlimited = listingOf('iterative-list', 'supplyUnlimited').listing.activeRuns;
    const glassworks = listingOf('iterative-list', 'supplyTwoSystems').listing.activeRuns.filter(
      (run) => run.iterative?.supply?.systemId === 'lab-glassworks'
    );
    assert.ok(unlimited.length > 0 && glassworks.length > 0, 'NON-VACUITY: both systems hold runs');
    const rows = supplyRows([...unlimited, ...glassworks], NOW, localize);
    assert.deepEqual(
      rows.map((row) => [row.systemId, row.named, row.title]),
      [['lab-glassworks', false, '1 session to spend']]
    );
  });

  test('one session reads in the singular', () => {
    const { listing } = listingOf('iterative-list', 'supply', {
      entry: { available: 1, accruedThrough: NOW },
    });
    assert.equal(rowsOf(listing)[0].title, '1 session to spend');
  });

  test('two systems each get a chip, named only because two show', () => {
    const { listing } = listingOf('iterative-list', 'supplyTwoSystems');
    const rows = rowsOf(listing);
    assert.deepEqual(
      rows.map((row) => [row.systemId, row.named, row.title]),
      [
        [IRONWORKS, true, 'Ironworks · 3 sessions to spend'],
        ['lab-glassworks', true, 'Glassworks · 1 session to spend'],
      ]
    );
    assert.match(rows[1].text, /^Next in 18 hours of game time\./, 'its own policy');
  });

  test('rows come from the unfiltered active runs, one per system however many runs', () => {
    const { listing } = listingOf('iterative-list', 'supply');
    assert.ok(listing.activeRuns.length > 1, 'several runs of the system');
    assert.equal(rowsOf(listing).length, 1);
    assert.equal(supplyRows([], NOW, localize).length, 0, 'no run, no chip');
  });

  test('a world-time tick recomputes the chip with no actor write', () => {
    const { actor, listing } = listingOf('iterative-list', 'supply');
    const before = JSON.stringify(actor.flags);
    assert.equal(rowsOf(listing, NOW)[0].title, '3 sessions to spend');
    assert.equal(rowsOf(listing, NOW + 6 * HOUR)[0].title, '4 sessions to spend');
    assert.equal(rowsOf(listing, NOW + 6 * HOUR)[0].sub, 'next');
    assert.equal(JSON.stringify(actor.flags), before, 'nothing was written');
  });

  test('the bank stops a tick at its limit', () => {
    const { listing } = listingOf('iterative-list', 'supply');
    const later = rowsOf(listing, NOW + 100 * HOUR)[0];
    assert.deepEqual([later.title, later.sub], ['5 sessions to spend', 'full']);
  });
});

describe('a card with no session to spend', () => {
  const emptied = () => {
    const { listing } = listingOf('iterative-cards', 'supplyUncapped', {
      entry: { available: 0, accruedThrough: NOW },
    });
    return runOf(listing, 'iw-run-longsword');
  };
  const viewAt = (run, now) => supplyViewOf(run.iterative.supply, now);

  test('is disabled, "No sessions left to spend", in the warning ink', () => {
    const run = emptied();
    const hammer = withSupply(hammerOf(run), viewAt(run, NOW), localize);
    assert.deepEqual(
      [hammer.enabled, hammer.note, hammer.noteText, hammer.noteTone, hammer.reason],
      [false, 'noSessions', 'No sessions left to spend', 'warning', 'session-supply-empty']
    );
  });

  test('is enabled again once a world-time tick accrues a session, with no actor write', () => {
    const run = emptied();
    const view = viewAt(run, NOW + 8 * HOUR);
    assert.equal(view.available, 1);
    assert.equal(withSupply(hammerOf(run), view, localize).enabled, true);
  });

  test('a free action stays takeable', () => {
    const run = emptied();
    const free = run.iterative.cards.find((card) => card.free);
    assert.ok(Boolean(free), 'the library has a free action');
    assert.deepEqual(withSupply(free, viewAt(run, NOW), localize), free);
  });

  test('never overwrites a version-unsupported note', () => {
    const card = { free: false, enabled: false, note: 'setup', reason: 'version-unsupported' };
    const view = viewAt(emptied(), NOW);
    assert.deepEqual(withSupply(card, view, localize), card);
  });

  test('keeps an ended, waiting or resting note', () => {
    const view = viewAt(emptied(), NOW);
    for (const note of ['ended', 'waiting', 'resting']) {
      const card = { free: false, enabled: false, note, reason: 'step-ended' };
      assert.deepEqual(withSupply(card, view, localize), card, note);
    }
  });

  test('an unreadable policy reads "Sessions can’t be counted", and a free action stays', () => {
    const { listing } = listingOf('iterative-cards', 'supplyInvalid');
    const run = runOf(listing, 'iw-run-longsword');
    const view = viewAt(run, NOW);
    const hammer = withSupply(hammerOf(run), view, localize);
    assert.deepEqual(
      [hammer.enabled, hammer.note, hammer.noteText, hammer.reason],
      [false, 'supplyUnavailable', 'Sessions can’t be counted', 'session-supply-unavailable']
    );
    const free = run.iterative.cards.find((card) => card.free);
    assert.equal(withSupply(free, view, localize).enabled, free.enabled);
  });

  test('an unlimited supply leaves every card as it was', () => {
    const { listing } = listingOf('iterative-cards', 'supplyUnlimited');
    const run = runOf(listing, 'iw-run-longsword');
    const view = viewAt(run, NOW);
    for (const card of run.iterative.cards)
      assert.deepEqual(withSupply(card, view, localize), card);
  });
});

/** The free `stoke` is the one takeable free card; `fitHilt` is free but refused for its setup. */
const stokeFree = (active) => {
  for (const run of active) {
    for (const entry of run.termsSnapshot.iterative.actions) {
      entry.usesSession = entry.id !== 'stoke';
    }
  }
};

describe('readyCards', () => {
  const emptied = () => {
    const { listing } = listingOf('iterative-cards', 'supplyUncapped', {
      entry: { available: 0, accruedThrough: NOW },
      edit: stokeFree,
    });
    return runOf(listing, 'iw-run-longsword');
  };

  test('disables a non-free card on an emptied supply and keeps a free card', () => {
    const run = emptied();
    const cards = readyCards(run.iterative, supplyViewOf(run.iterative.supply, NOW), localize);
    assert.ok(cards.filter((card) => !card.free).every((card) => !card.enabled));
    assert.ok(
      cards.some((card) => card.free && card.enabled),
      'a free card stays enabled'
    );
  });

  test('reads [] for an iterative with no cards', () => {
    assert.deepEqual(readyCards(undefined, null, localize), []);
    assert.deepEqual(readyCards({}, null, localize), []);
  });

  test('is withSupply over each card', () => {
    const run = emptied();
    const view = supplyViewOf(run.iterative.supply, NOW);
    assert.deepEqual(
      readyCards(run.iterative, view, localize),
      run.iterative.cards.map((card) => withSupply(card, view, localize))
    );
  });
});

/** A run whose every action spends a session, so only the supply can leave a card takeable. */
const allSpendSessions = (active) => {
  for (const run of active) {
    for (const entry of run.termsSnapshot.iterative.actions) entry.usesSession = true;
  }
};

describe('a run reads Ready only while the supply leaves a card enabled', () => {
  const statusOf = (iterative, options) => {
    const { listing } = listingOf('iterative-cards', iterative, options);
    return runOf(listing, 'iw-run-longsword');
  };
  const EMPTY = { available: 0, accruedThrough: NOW };

  test('an emptied supply with no takeable free card reads In progress', () => {
    const run = statusOf('supplyUncapped', { entry: EMPTY, edit: allSpendSessions });
    assert.equal(run.derivedStatus, 'inProgress');
    assert.equal(readyStatus(run, NOW, localize), 'inProgress');
  });

  test('an unreadable policy with no takeable free card reads In progress', () => {
    const run = statusOf('supplyInvalid', { edit: allSpendSessions });
    assert.equal(run.derivedStatus, 'inProgress');
  });

  test('a takeable free card keeps an emptied supply Ready', () => {
    const run = statusOf('supplyUncapped', { entry: EMPTY, edit: stokeFree });
    assert.equal(run.derivedStatus, 'ready');
  });

  test('an unlimited supply reads Ready', () => {
    const run = statusOf('supplyUnlimited', { edit: allSpendSessions });
    assert.equal(run.derivedStatus, 'ready');
  });

  test('a run carrying no supply reads Ready', () => {
    const run = statusOf('supplyUncapped', { entry: EMPTY, edit: allSpendSessions });
    const bare = { ...run, iterative: { ...run.iterative, supply: undefined } };
    assert.equal(readyStatus(bare, NOW, localize), 'ready');
  });

  test('a refill returns it to Ready, in the listing and at a later live read', () => {
    const run = statusOf('supplyUncapped', { entry: EMPTY, edit: allSpendSessions });
    assert.equal(readyStatus(run, NOW + 8 * HOUR, localize), 'ready');
    const later = statusOf('supplyUncapped', {
      entry: EMPTY,
      edit: allSpendSessions,
      now: NOW + 8 * HOUR,
    });
    assert.equal(later.derivedStatus, 'ready');
  });

  test('a run that cannot take an attempt stays In progress after a refill', () => {
    const run = statusOf('supplyUncapped', { entry: EMPTY, edit: allSpendSessions });
    const stopped = { ...run, actions: { ...run.actions, takeAction: false } };
    assert.equal(readyStatus(stopped, NOW + 8 * HOUR, localize), 'inProgress');
  });
});

describe('the actions caption', () => {
  const caption = (entry, iterative = 'supplyUncapped', now = NOW) => {
    const { listing } = listingOf('iterative-cards', iterative, { entry });
    const run = runOf(listing, 'iw-run-longsword');
    return supplyCaption(supplyViewOf(run.iterative.supply, now), localize);
  };

  test('counts the sessions left, with a singular for one', () => {
    assert.deepEqual(caption({ available: 3, accruedThrough: NOW }), {
      kind: 'limited',
      text: 'Each action completes one of your 3 sessions. Costs are paid even if the check fails.',
    });
    assert.match(
      caption({ available: 1, accruedThrough: NOW }).text,
      /^Each action completes your one remaining session\./
    );
  });

  test('turns into the warning line at none left', () => {
    assert.deepEqual(caption({ available: 0, accruedThrough: NOW }), {
      kind: 'empty',
      text: 'You have no sessions left to spend. Costs are paid even if the check fails.',
    });
  });

  test('keeps the shipped caption for an unlimited or unreadable supply', () => {
    assert.equal(caption(null, 'supplyUnlimited'), null);
    assert.equal(caption(null, 'supplyInvalid'), null);
  });
});

describe('the run badges', () => {
  const runAt = (iterative, entry = null) =>
    runOf(listingOf('iterative-cards', iterative, { entry }).listing, 'iw-run-longsword');

  test('"No sessions" when the worked step has none left', () => {
    const run = runAt('supplyUncapped', { available: 0, accruedThrough: NOW });
    const badge = runAttentionPresentation(run, NOW);
    assert.deepEqual([badge.kind, badge.tone], ['noSessions', 'warning']);
    assert.equal(runAttentionPresentation(run, NOW + 8 * HOUR), null, 'a tick accrues one');
  });

  test('never on an unlimited system', () => {
    assert.equal(runAttentionPresentation(runAt('supplyUnlimited'), NOW), null);
  });

  test('never when the policy cannot be read', () => {
    assert.equal(runAttentionPresentation(runAt('supplyInvalid'), NOW), null);
  });
});
