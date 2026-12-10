/** A character's Session Supply, read and accrued from world time (`data-models` Session Supply Flag). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';

installFoundryEnv();

const { CraftingRunManager } = await import('../src/systems/CraftingRunManager.js');
const {
  accrue,
  adjustPatch,
  derivedSupplyAnchor,
  periodSeconds,
  readSupplyEntry,
  readSupplyPolicy,
  spendPatch,
  supplyEntryOf,
  supplyPolicyOf,
  supplyView,
} = await import('../src/systems/iterative/sessionSupply.js');
const { ITERATIVE_SUPPLY_REFUSALS } = await import('../src/systems/iterative/iterativeRefusals.js');

const { ITERATIVE_LIBRARY_VERSION } = await import('../src/systems/normalize/iterativeLibrary.js');

const runManager = new CraftingRunManager();
const toSeconds = (time) => runManager.durationToSeconds(time);
const HOUR = 3600;
const P = 8 * HOUR;

/** The live policy of a library at this version holding `sessionSupply`. */
const policyOf = (sessionSupply) =>
  readSupplyPolicy(
    { version: ITERATIVE_LIBRARY_VERSION, counters: [], actions: [], sessionSupply },
    toSeconds
  );
const timed = (fields = {}) =>
  policyOf({ mode: 'time', start: 3, every: 8, unit: 'hours', ...fields });
const gm = (fields = {}) => policyOf({ mode: 'gm', ...fields });
const entry = (available, accruedThrough = null) => ({ available, accruedThrough });
const run = (startedAt, fields = {}) => ({
  craftingSystemId: 'forge',
  startedAt,
  termsSnapshot: { iterative: { version: ITERATIVE_LIBRARY_VERSION } },
  ...fields,
});

describe('the policy', () => {
  it('converts the interval as a timed step converts its time', () => {
    assert.equal(timed().period, P);
    assert.equal(periodSeconds({ every: 1, unit: 'days' }, toSeconds), toSeconds({ days: 1 }));
    assert.equal(timed({ every: 2, unit: 'days' }).period, 2 * toSeconds({ days: 1 }));
  });

  it('reads an absent policy as no limit', () => {
    assert.equal(policyOf(undefined).mode, 'none');
    assert.equal(policyOf(undefined).readable, true);
  });

  it('needs no conversion to judge whether the policy is readable', () => {
    assert.deepEqual(supplyPolicyOf({ sessionSupply: { mode: 'gm' } }), {
      readable: true,
      mode: 'gm',
      start: 3,
      every: 8,
      unit: 'hours',
      bankLimited: true,
      bankLimit: 5,
    });
    assert.equal(supplyPolicyOf({ sessionSupply: { every: 0 } }).readable, false);
  });

  it('reads a policy kept as authored, or a newer library, as unreadable', () => {
    assert.equal(policyOf({ mode: 'time', every: 0 }).readable, false);
    assert.equal(policyOf('time').readable, false);
    const newer = readSupplyPolicy(
      { version: ITERATIVE_LIBRARY_VERSION + 1, sessionSupply: { mode: 'time' } },
      toSeconds
    );
    assert.equal(newer.readable, false);
    assert.equal(newer.mode, null, 'an unreadable policy names no mode, so no limit is lifted');
  });
});

describe('reading the actor entry', () => {
  it('reads an absent entry as the policy start with no anchor', () => {
    assert.deepEqual(readSupplyEntry(undefined, timed()), entry(3));
    assert.deepEqual(readSupplyEntry(supplyEntryOf(undefined, 'forge'), timed()), entry(3));
    assert.deepEqual(
      readSupplyEntry(supplyEntryOf({ other: entry(1) }, 'forge'), timed()),
      entry(3)
    );
  });

  it('never reads garbage as free sessions', () => {
    for (const available of ['x', '4', -1, 2.5, null, NaN, Infinity]) {
      assert.equal(readSupplyEntry({ available }, timed()).available, 0, String(available));
    }
    assert.equal(readSupplyEntry(null, timed()).available, 0, 'a null entry');
    assert.equal(readSupplyEntry('lots', timed()).available, 0, 'a string entry');
    assert.equal(supplyEntryOf('lots', 'forge'), null, 'a flag that is not a map');
    assert.equal(readSupplyEntry(supplyEntryOf('lots', 'forge'), timed()).available, 0);
  });

  it('reads an anchor that is nullish or not finite as null, and zero as an anchor', () => {
    for (const accruedThrough of [undefined, null, NaN, Infinity, '5']) {
      assert.equal(readSupplyEntry({ available: 1, accruedThrough }, timed()).accruedThrough, null);
    }
    assert.equal(readSupplyEntry(entry(1, 0), timed()).accruedThrough, 0);
  });
});

describe('accrual', () => {
  it('adds one session per elapsed interval from a stored anchor, keeping the remainder', () => {
    assert.deepEqual(accrue(entry(1, 0), timed(), 2.5 * P), entry(3, 2 * P));
  });

  it('accrues from the earliest active iterative run when nothing is stored', () => {
    const derived = derivedSupplyAnchor(
      [run(500), run(100), run(50, { craftingSystemId: 'other' }), run(10, { termsSnapshot: {} })],
      'forge'
    );
    assert.equal(derived, 100);
    const empty = timed({ start: 0 });
    const read = readSupplyEntry(undefined, empty);
    assert.deepEqual(accrue(read, empty, 100 + 2 * P, derived), entry(2, 100 + 2 * P));
  });

  it('with no anchor at all, starts accruing now with no backlog', () => {
    assert.equal(derivedSupplyAnchor([], 'forge'), null);
    assert.deepEqual(accrue(entry(3), timed(), 9 * P, null), entry(3, 9 * P));
  });

  it('freezes at or behind the anchor and never moves it backwards', () => {
    assert.deepEqual(accrue(entry(1, 10 * P), timed(), 5 * P), entry(1, 10 * P));
    assert.deepEqual(accrue(entry(1, 10 * P), timed(), 10 * P), entry(1, 10 * P));
    assert.deepEqual(accrue(entry(1), timed(), 5 * P, 10 * P), entry(1, 10 * P), 'derived too');
  });

  it('accrues nothing on a full bank', () => {
    assert.deepEqual(accrue(entry(5, 0), timed(), 3 * P), entry(5, 3 * P));
  });

  it('fills the bank mid-interval and never accrues past it', () => {
    assert.deepEqual(accrue(entry(3, 0), timed(), 2.5 * P), entry(5, 2.5 * P));
    assert.deepEqual(accrue(entry(4, 0), timed(), 3 * P), entry(5, 3 * P));
  });

  it('accrues without limit while the bank limit is off', () => {
    assert.deepEqual(accrue(entry(4, 0), timed({ bankLimited: false }), 3 * P), entry(7, 3 * P));
  });

  it('accrues nothing under gm or none, or on a clock that is not finite', () => {
    assert.deepEqual(accrue(entry(1, 0), gm(), 9 * P), entry(1, 0));
    assert.deepEqual(accrue(entry(1, 0), policyOf(undefined), 9 * P), entry(1, 0));
    assert.deepEqual(accrue(entry(1, 0), timed(), NaN), entry(1, 0));
  });

  it('accrues nothing under a policy that carries no period', () => {
    const { period, ...periodless } = timed();
    assert.equal(period, P, 'the premise: the policy had a period');
    assert.deepEqual(accrue(entry(1, 0), periodless, 3 * P), entry(1, 0));
  });

  it('accrues nothing on an infinite clock, and reads an infinite derived anchor as none', () => {
    assert.deepEqual(accrue(entry(1, 0), timed(), Infinity), entry(1, 0));
    assert.deepEqual(accrue(entry(3), timed(), 9 * P, Infinity), entry(3, 9 * P));
  });

  it('reads a stored anchor before the derived one', () => {
    assert.deepEqual(accrue(entry(1, 4 * P), timed(), 5 * P, 0), entry(2, 5 * P));
  });

  it('skips a run with no finite start when deriving the anchor', () => {
    assert.equal(derivedSupplyAnchor([run(null), run(NaN), run(300)], 'forge'), 300);
  });

  it('accrues past a stale bank limit while the bank limit is off', () => {
    const uncapped = timed({ bankLimited: false, bankLimit: 5 });
    assert.deepEqual(accrue(entry(6, 0), uncapped, 2 * P), entry(8, 2 * P));
  });
});

describe('live policy edits', () => {
  it('re-reads the elapsed time under a changed interval or unit', () => {
    const held = entry(0, 0);
    const now = 16 * HOUR;
    assert.equal(accrue(held, timed(), now).available, 2);
    assert.equal(accrue(held, timed({ every: 4 }), now).available, 4);
    assert.deepEqual(accrue(held, timed({ every: 1, unit: 'days' }), now), entry(0, 0));
  });

  it('keeps the remainder under a unit changed mid-accrual', () => {
    const day = toSeconds({ days: 1 });
    const daily = timed({ every: 1, unit: 'days' });
    assert.equal(daily.readable, true, 'the premise: one day is a readable interval');
    assert.deepEqual(accrue(entry(0, 0), daily, 2.5 * day), entry(2, 2 * day));
  });

  it('never reduces available when the bank limit is lowered or turned on above it', () => {
    const above = entry(7, 0);
    assert.deepEqual(accrue(above, timed({ bankLimit: 3 }), 2 * P), entry(7, 2 * P));
    const off = accrue(above, timed({ bankLimited: false }), 0);
    assert.equal(accrue(off, timed({ bankLimit: 5 }), P).available, 7);
  });

  it('moves only characters with no entry when start changes', () => {
    assert.equal(readSupplyEntry(undefined, timed({ start: 6 })).available, 6);
    assert.equal(readSupplyEntry(entry(2, 0), timed({ start: 6 })).available, 2);
  });

  it('credits exactly 10 when gm becomes uncapped time with a 10-period-old anchor', () => {
    const lastWrite = entry(1, 0);
    assert.deepEqual(accrue(lastWrite, gm(), 10 * P), lastWrite);
    const uncapped = timed({ bankLimited: false });
    assert.deepEqual(accrue(lastWrite, uncapped, 10 * P), entry(11, 10 * P));
  });
});

describe('the written anchor', () => {
  it('a gm spend writes the later of the stored anchor and now', () => {
    assert.equal(spendPatch(entry(2, 500), gm(), 1000, 'forge').entry.accruedThrough, 1000);
    assert.equal(spendPatch(entry(2, 2000), gm(), 1000, 'forge').entry.accruedThrough, 2000);
  });

  it('never reads a null anchor as the epoch', () => {
    assert.equal(spendPatch(entry(2), gm(), -100, 'forge').entry.accruedThrough, -100);
    assert.equal(spendPatch(entry(2), gm(), NaN, 'forge').entry.accruedThrough, null);
  });

  it('a timed spend writes the accrued anchor, keeping the remainder', () => {
    assert.deepEqual(spendPatch(entry(1, 0), timed(), 2.5 * P, 'forge').entry, entry(2, 2 * P));
  });
});

describe('spend and adjustment patches', () => {
  const { empty, unavailable, grantsOff, grantInvalid } = ITERATIVE_SUPPLY_REFUSALS;

  it('spends one session at the namespaced path', () => {
    assert.deepEqual(spendPatch(undefined, gm(), 10, 'forge'), {
      ok: true,
      path: 'flags.fabricate.fabricate.sessionSupply.forge',
      entry: entry(2, 10),
    });
  });

  it('spends the last session down to zero', () => {
    assert.deepEqual(spendPatch(entry(1, 0), gm(), 10, 'forge').entry, entry(0, 10));
  });

  it('a first spend or grant accrues from the derived anchor and persists it', () => {
    const now = 100 + 2.5 * P;
    const empty = timed({ start: 0 });
    assert.deepEqual(spendPatch(undefined, empty, now, 'forge', 100).entry, entry(1, 100 + 2 * P));
    const both = policyOf({ mode: 'both', start: 0 });
    const granted = adjustPatch(undefined, both, now, 'forge', 1, 100).entry;
    assert.deepEqual(granted, entry(3, 100 + 2 * P));
    assert.equal(supplyView(undefined, empty, now, 100).available, 2);
  });

  it('a spend reads the stored anchor before the derived one', () => {
    assert.deepEqual(
      spendPatch(entry(1, 4 * P), timed(), 5 * P, 'forge', 0).entry,
      entry(1, 5 * P)
    );
  });

  it('writes nothing under no limit', () => {
    assert.equal(spendPatch(entry(0), policyOf(undefined), 10, 'forge'), null);
  });

  it('refuses an empty supply, unless floored', () => {
    assert.equal(spendPatch(entry(0, 0), gm(), 10, 'forge').reason, empty);
    assert.deepEqual(
      spendPatch(entry(0, 0), gm(), 10, 'forge', null, { floor: true }).entry,
      entry(0, 10)
    );
  });

  it('refuses an unreadable policy, a newer library or an unsafe system id', () => {
    const newer = readSupplyPolicy(
      { version: ITERATIVE_LIBRARY_VERSION + 1, sessionSupply: { mode: 'gm' } },
      toSeconds
    );
    for (const [policy, systemId] of [
      [policyOf({ mode: 'gm', bankLimit: 0 }), 'forge'],
      [newer, 'forge'],
      [gm(), 'for.ge'],
      [gm(), ''],
    ]) {
      assert.equal(spendPatch(entry(3), policy, 10, systemId).reason, unavailable);
      assert.equal(adjustPatch(entry(3), policy, 10, systemId, 1).reason, unavailable);
    }
  });

  it('adds past the bank limit and floors a removal at zero', () => {
    const both = policyOf({ mode: 'both', bankLimit: 5 });
    assert.equal(adjustPatch(entry(5, 0), both, 0, 'forge', 3).entry.available, 8);
    assert.equal(adjustPatch(entry(2, 0), both, 0, 'forge', -5).entry.available, 0);
  });

  it('adjusts the accrued value', () => {
    assert.deepEqual(
      adjustPatch(entry(1, 0), policyOf({ mode: 'both' }), 2.5 * P, 'forge', 1).entry,
      entry(4, 2 * P)
    );
  });

  it('refuses a grant outside gm and both, and a delta out of range', () => {
    assert.equal(adjustPatch(entry(1), timed(), 0, 'forge', 1).reason, grantsOff);
    assert.equal(adjustPatch(entry(1), policyOf(undefined), 0, 'forge', 1).reason, grantsOff);
    for (const delta of [0, 1000, -1000, 1.5, '2', NaN]) {
      assert.equal(adjustPatch(entry(1), gm(), 0, 'forge', delta).reason, grantInvalid);
    }
    assert.equal(adjustPatch(entry(1), gm(), 0, 'forge', 999).entry.available, 1000);
    assert.equal(adjustPatch(entry(1), gm(), 0, 'forge', -999).entry.available, 0);
  });
});

describe('the supply view', () => {
  it('reads the accrued count and the seconds to the next session', () => {
    assert.deepEqual(supplyView(entry(1, 0), timed(), 2.5 * P), {
      limited: true,
      readable: true,
      available: 3,
      bankLimited: true,
      bankLimit: 5,
      nextIn: 0.5 * P,
      anchored: true,
    });
  });

  it('answers the time to the anchor plus one interval after a rewind', () => {
    assert.equal(supplyView(entry(1, 10 * P), timed(), 7.5 * P).nextIn, 3.5 * P);
    assert.equal(supplyView(entry(1, 10 * P), timed(), 9.5 * P).nextIn, 1.5 * P);
  });

  it('has nothing coming on a full bank, under gm, or with no anchor', () => {
    assert.equal(supplyView(entry(5, 0), timed(), P).nextIn, null);
    assert.equal(supplyView(entry(1, 0), gm(), P).nextIn, null);
    const unanchored = supplyView(undefined, timed(), P);
    assert.equal(unanchored.anchored, false);
    assert.equal(unanchored.nextIn, null);
    assert.equal(supplyView(undefined, timed(), P, 0).anchored, true, 'a derived anchor');
  });

  it('reads no limit and an unreadable policy', () => {
    assert.deepEqual(supplyView(entry(0), policyOf(undefined), 0), {
      limited: false,
      readable: true,
      available: null,
      bankLimited: true,
      bankLimit: 5,
      nextIn: null,
      anchored: false,
    });
    const unreadable = supplyView(undefined, policyOf({ mode: 'time', unit: 'weeks' }), 0);
    assert.equal(unreadable.readable, false);
    assert.equal(unreadable.available, 0);
  });

  it('reads an unreadable policy as limited, empty and with nothing coming', () => {
    assert.deepEqual(supplyView(entry(4, 0), policyOf({ mode: 'time', every: 0 }), P, 0), {
      limited: true,
      readable: false,
      available: 0,
      bankLimited: false,
      bankLimit: null,
      nextIn: null,
      anchored: false,
    });
  });

  it('counts down past a stale bank limit while the bank limit is off', () => {
    const view = supplyView(entry(6, 0), timed({ bankLimited: false, bankLimit: 5 }), 2.5 * P);
    assert.equal(view.available, 8);
    assert.equal(view.nextIn, 0.5 * P);
    assert.equal(view.bankLimited, false);
    assert.equal(view.bankLimit, null);
  });

  it('has nothing coming on a clock that is not finite', () => {
    for (const now of [NaN, Infinity]) {
      assert.equal(supplyView(entry(1, 0), timed(), now).nextIn, null, String(now));
    }
  });
});
