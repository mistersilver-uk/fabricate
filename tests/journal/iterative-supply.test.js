/**
 * What a character's Session Supply reads in the Journal: the top bar's sessions chips,
 * a card's note when no session is left, the actions caption and the run badges, over the lab's
 * `supply*` states, each read at a world time so a tick recomputes it with no actor write.
 */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import {
  actorSupplies,
  sessionChips,
  supplyCaption,
  readyCards,
  readyStatus,
  supplyViewOf,
  timeLeftText,
  withSupply,
} from '../../src/ui/presenters/iterative/iterativeSupply.js';
import { durationToSeconds } from '../../src/ui/presenters/runJournalActions.js';
import { runAttentionPresentation } from '../../src/ui/svelte/apps/journal/journalRunStatus.js';
import {
  WORKPIECE_NOW as NOW,
  installWorkpieceEnv,
  supplyListing as listingOf,
  workpieceContent,
  workpieceKeyedLocalize as localize,
} from '../helpers/iterativeJournalListing.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { GLASSWORKS } from '../view-lab/world/labIterativeSupply.js';

let restoreI18n = () => {};
before(() => {
  installWorkpieceEnv();
  restoreI18n = installKeyedI18n();
});
after(() => restoreI18n());

const HOUR = 3600;
const IRONWORKS = 'lab-ironworks';
const SUPPLY = 'FABRICATE.App.Journal.Iterative.Supply';
const CARD = 'FABRICATE.App.Journal.Iterative.Card';
const CAPTION = 'FABRICATE.App.Journal.Iterative.Workpiece';

/** The count a chip reads: `n` of `bankLimit` under a bank, else `n` alone, singular for one. */
const count = (n, bankLimit = null) => {
  if (bankLimit !== null) return localized(`${SUPPLY}.CountBanked`, { n, bankLimit });
  return localized(`${SUPPLY}.${n === 1 ? 'CountOne' : 'CountMany'}`, { n });
};
/** `n` of `unit` (`Day`, `Hour`, `Minute` or `Second`), singular for one. */
const span = (n, unit) => localized(`${SUPPLY}.${unit}${n === 1 ? 'One' : 'Many'}`, { n });
const nextIn = (n, unit) => localized(`${SUPPLY}.NextIn`, { span: span(n, unit) });
const UNREADABLE = localized(`${SUPPLY}.Unreadable`);
const named = (system, title) => localized(`${SUPPLY}.Named`, { system, title });

const runOf = (listing, id) => listing.activeRuns.find((run) => run.id === id);
const chipsOf = (listing, now = NOW) => sessionChips(listing.sessionSupplies, now, localize);
const hammerOf = (run) => run.iterative.cards.find((card) => card.actionId === 'hammer');

describe('the sessions chip, state by state', () => {
  const CASES = [
    { state: 'supply', tone: 'info', bank: 5, label: count(3, 5), value: nextIn(6, 'Hour') },
    {
      state: 'supplyUncapped',
      tone: 'info',
      bank: null,
      label: count(3),
      value: nextIn(6, 'Hour'),
    },
    { state: 'supplyEmpty', tone: 'warning', bank: null, label: count(0), value: '' },
    { state: 'supplyFull', tone: 'info', bank: 5, label: count(5, 5), value: '' },
    { state: 'supplyInvalid', tone: 'warning', bank: null, label: UNREADABLE, value: '' },
  ];
  for (const { state, ...expected } of CASES) {
    test(`${state} reads its count, tone and next session`, () => {
      const { listing } = listingOf('iterative-list', state);
      const chips = chipsOf(listing);
      assert.equal(chips.length, 1, 'one chip for the one system');
      assert.deepEqual(chips[0], { systemId: IRONWORKS, named: false, ...expected });
    });
  }

  test('an unlimited system has no supply to state, so it draws no chip', () => {
    const { listing } = listingOf('iterative-list', 'supplyUnlimited');
    assert.ok(listing.activeRuns.length > 0, 'NON-VACUITY: the system holds active runs');
    assert.deepEqual(chipsOf(listing), []);
  });

  test('a limited system beside an unlimited one is the only chip, and unnamed', () => {
    const unlimited = listingOf('iterative-list', 'supplyUnlimited').listing.sessionSupplies;
    const glassworks = listingOf(
      'iterative-list',
      'supplyTwoSystems'
    ).listing.sessionSupplies.filter((supply) => supply.systemId === GLASSWORKS);
    assert.ok(unlimited.length > 0 && glassworks.length > 0, 'NON-VACUITY: both systems read');
    const chips = sessionChips([...unlimited, ...glassworks], NOW, localize);
    assert.deepEqual(
      chips.map((chip) => [chip.systemId, chip.named, chip.label]),
      [[GLASSWORKS, false, count(1)]]
    );
  });

  test('one session reads in the singular only when no bank limit is shown', () => {
    const one = { entry: { available: 1, accruedThrough: NOW } };
    assert.equal(
      chipsOf(listingOf('iterative-list', 'supplyUncapped', one).listing)[0].label,
      count(1)
    );
    assert.equal(chipsOf(listingOf('iterative-list', 'supply', one).listing)[0].label, count(1, 5));
  });

  test('a bank under GM grants alone is no limit the count shows, and no next session is coming', () => {
    const { listing } = listingOf('iterative-list', 'supplyEmpty', {
      entry: { available: 2, accruedThrough: NOW },
    });
    assert.deepEqual(
      [chipsOf(listing)[0].label, chipsOf(listing)[0].value, chipsOf(listing)[0].bank],
      [count(2), '', null]
    );
  });

  test('two systems each get a chip, named only because two show', () => {
    const { listing } = listingOf('iterative-list', 'supplyTwoSystems');
    const nameOf = (id) =>
      listing.sessionSupplies.find((supply) => supply.systemId === id).systemName;
    assert.deepEqual(
      chipsOf(listing).map((chip) => [chip.systemId, chip.named, chip.label, chip.value]),
      [
        [IRONWORKS, true, named(nameOf(IRONWORKS), count(3, 5)), nextIn(6, 'Hour')],
        [GLASSWORKS, true, named(nameOf(GLASSWORKS), count(1)), nextIn(18, 'Hour')],
      ]
    );
  });

  test('one chip per iterative system, however many runs it holds, or none', () => {
    const { listing } = listingOf('iterative-list', 'supply');
    assert.ok(listing.activeRuns.length > 1, 'several runs of the system');
    assert.equal(chipsOf(listing).length, 1);
    const idle = listingOf('iterative-list', 'supply', {
      edit: (active) => {
        active.length = 0;
      },
    });
    assert.equal(idle.listing.activeRuns.length, 0, 'NON-VACUITY: no active workpiece');
    assert.equal(chipsOf(idle.listing)[0].label, count(3, 5));
    assert.equal(sessionChips([], NOW, localize).length, 0, 'no iterative system, no chip');
  });

  test('a world-time tick recomputes the chip with no actor write', () => {
    const { actor, listing } = listingOf('iterative-list', 'supply');
    const before = JSON.stringify(actor.flags);
    assert.equal(chipsOf(listing, NOW)[0].label, count(3, 5));
    const later = chipsOf(listing, NOW + 6 * HOUR)[0];
    assert.deepEqual([later.label, later.value], [count(4, 5), nextIn(8, 'Hour')]);
    assert.equal(chipsOf(listing, NOW + 5 * HOUR + 59 * 60)[0].value, nextIn(1, 'Minute'));
    assert.equal(JSON.stringify(actor.flags), before, 'nothing was written');
  });

  test('the bank stops a tick at its limit, and a full bank names no next session', () => {
    const { listing } = listingOf('iterative-list', 'supply');
    const later = chipsOf(listing, NOW + 100 * HOUR)[0];
    assert.deepEqual([later.label, later.value, later.tone], [count(5, 5), '', 'info']);
  });
});

describe('actorSupplies, the character’s supply per iterative system', () => {
  const iron = { id: 'iron', name: 'Iron', resolutionMode: 'iterative', iterative: {} };
  const read = (systems, actor = { flags: {} }) =>
    actorSupplies({ actor, systems, toSeconds: () => 8 * HOUR }).map((supply) => supply.systemId);

  test('reads each enabled iterative-mode system in order, and no other', () => {
    const glass = { ...iron, id: 'glass' };
    const simple = { ...iron, id: 'simple', resolutionMode: 'simple' };
    const off = { ...iron, id: 'off', enabled: false };
    assert.deepEqual(read([iron, simple, off, glass]), ['iron', 'glass']);
  });

  test('the Journal facade’s listing carries each one beside the runs', () => {
    const { actor, listing } = listingOf('iterative-list', 'supplyTwoSystems');
    assert.ok(listing.activeRuns.length > 0, 'NON-VACUITY: the runs are listed');
    const { systems } = workpieceContent('supplyTwoSystems').content;
    assert.deepEqual(
      listing.sessionSupplies.map((supply) => supply.systemId),
      [IRONWORKS, GLASSWORKS]
    );
    assert.deepEqual(
      listing.sessionSupplies,
      actorSupplies({ actor, systems, toSeconds: durationToSeconds })
    );
  });

  test('reads nothing with no actor or no system', () => {
    assert.deepEqual(read([iron], null), []);
    assert.deepEqual(read(undefined), []);
  });

  test('hands out a copy of the stored entry, never the flag’s own object', () => {
    const stored = { available: 2, accruedThrough: 100 };
    const actor = {
      getFlag: (_scope, key) => (key.endsWith('sessionSupply') ? { iron: stored } : null),
    };
    const [supply] = actorSupplies({ actor, systems: [iron], toSeconds: () => 8 * HOUR });
    assert.deepEqual(supply.entry, stored);
    assert.notEqual(supply.entry, stored);
    supply.entry.available = 99;
    assert.equal(stored.available, 2, 'a caller’s edit never reaches the document');
  });
});

describe('timeLeftText, to the nearest whole unit the span’s size picks', () => {
  const MINUTE = 60;
  const DAY = 24 * HOUR;
  const CASES = [
    [1, 1, 'Second'],
    [0.2, 1, 'Second'],
    [45, 45, 'Second'],
    [59, 59, 'Second'],
    [59.5, 1, 'Minute'],
    [90, 2, 'Minute'],
    [59 * MINUTE + 29, 59, 'Minute'],
    [59 * MINUTE + 30, 1, 'Hour'],
    [HOUR, 1, 'Hour'],
    [90 * MINUTE, 2, 'Hour'],
    [22 * HOUR + 29 * MINUTE, 22, 'Hour'],
    [23 * HOUR, 23, 'Hour'],
    [23 * HOUR + 1, 1, 'Day'],
    [DAY, 1, 'Day'],
    [36 * HOUR - 1, 1, 'Day'],
    [36 * HOUR, 2, 'Day'],
    [100 * HOUR, 4, 'Day'],
  ];
  for (const [seconds, n, unit] of CASES) {
    test(`${seconds}s reads ${n} ${unit}`, () => {
      assert.equal(timeLeftText(seconds, localize), span(n, unit));
    });
  }

  test('reads at least one second for no time or a past moment', () => {
    assert.equal(timeLeftText(0, localize), span(1, 'Second'));
    assert.equal(timeLeftText(-30, localize), span(1, 'Second'));
  });

  test('a day is the calendar’s own when one is given', () => {
    assert.equal(timeLeftText(10 * HOUR, localize, 10 * HOUR), span(1, 'Day'));
    assert.equal(timeLeftText(9 * HOUR, localize, 10 * HOUR), span(9, 'Hour'));
    assert.equal(timeLeftText(9 * HOUR + 1, localize, 10 * HOUR), span(1, 'Day'));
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

  test('is disabled with the no-sessions note, in the warning ink', () => {
    const run = emptied();
    const hammer = withSupply(hammerOf(run), viewAt(run, NOW), localize);
    assert.deepEqual(
      [hammer.enabled, hammer.note, hammer.noteText, hammer.noteTone, hammer.reason],
      [false, 'noSessions', localized(`${CARD}.NoSessions`), 'warning', 'session-supply-empty']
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

  test('an unreadable policy reads its unavailable note, and a free action stays', () => {
    const { listing } = listingOf('iterative-cards', 'supplyInvalid');
    const run = runOf(listing, 'iw-run-longsword');
    const view = viewAt(run, NOW);
    const hammer = withSupply(hammerOf(run), view, localize);
    assert.deepEqual(
      [hammer.enabled, hammer.note, hammer.noteText, hammer.reason],
      [
        false,
        'supplyUnavailable',
        localized(`${CARD}.SupplyUnavailable`),
        'session-supply-unavailable',
      ]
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
      text: localized(`${CAPTION}.CaptionLimitedMany`, { n: 3 }),
    });
    assert.deepEqual(caption({ available: 1, accruedThrough: NOW }), {
      kind: 'limited',
      text: localized(`${CAPTION}.CaptionLimitedOne`, { n: 1 }),
    });
  });

  test('turns into the warning line at none left', () => {
    assert.deepEqual(caption({ available: 0, accruedThrough: NOW }), {
      kind: 'empty',
      text: localized(`${CAPTION}.CaptionEmpty`),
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
