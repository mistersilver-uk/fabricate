/**
 * One staged Checks Studio draft beside its saved baseline (#3847). `clone` detaches every copy
 * it takes and is the one read the three-way compare runs on, so the baseline, the draft and the
 * stored value always compare like with like.
 *
 * A clean slot follows a stored value that moved elsewhere. An edited slot compares as soon as
 * the change arrives: the keys the GM did not edit follow, an edit storage now agrees with goes
 * clean, and a key both sides moved to different values is a conflict, held in `clash` until the
 * GM chooses. A save writes the merged whole, built from the value stored at write time, and
 * baselines to what storage holds afterwards; a held key stays edited, so it stays unsaved.
 */
import { stagedChanges, WHOLE_VALUE, writesSomething } from '../../../../../utils/stagedChanges.js';

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** `base` with each key of `from` listed in `keys` laid over it; an absent value removes it. */
function overlay(base, from, keys) {
  if (keys.includes(WHOLE_VALUE)) return from;
  if (keys.length === 0 || !isRecord(base)) return base;
  const next = { ...base };
  for (const key of keys) {
    if (isRecord(from) && Object.hasOwn(from, key)) next[key] = from[key];
    else delete next[key];
  }
  return next;
}

/** `base` with each conflict's stored value laid over its key. */
function withStored(base, conflicts) {
  if (conflicts.length === 0) return base;
  if (conflicts.some((entry) => entry.key === WHOLE_VALUE)) return conflicts[0].stored;
  const next = { ...base };
  for (const { key, stored } of conflicts) {
    if (stored === undefined) delete next[key];
    else next[key] = stored;
  }
  return next;
}

/** The draft and baseline a stored value under an edited draft settles to, and what it holds. */
function rebased(mine, base, stored) {
  const { changed, removed, conflicts } = stagedChanges({ baseline: base, draft: mine, stored });
  const held = conflicts.map((entry) => entry.key);
  return [
    overlay(stored, mine, [...changed, ...removed, ...held]),
    overlay(stored, base, held),
    conflicts,
  ];
}

/**
 * The save of `mine` over `base` against `stored`, read at write time: `merged`, the whole value to
 * write, `writes` when it holds anything storage lacks, and the conflicts held back. `landing(now,
 * after)` is what the slot settles to once the write lands: what storage holds, normalized on
 * write, where a held key keeps both its sides and an edit made while the save was in flight
 * stays staged over it.
 */
function staging(clone, mine, base, stored) {
  const result = stagedChanges({ baseline: base, draft: mine, stored });
  const held = result.conflicts.map((entry) => entry.key);
  return {
    merged: clone(result.merged),
    writes: writesSomething(result),
    conflicts: result.conflicts,
    landing(now, after) {
      const flight = stagedChanges({ baseline: mine, draft: now, stored: mine }).changed;
      const nextBaseline = overlay(after, base, held);
      const nextDraft = overlay(after, now, [...held, ...flight]);
      const { conflicts } = stagedChanges({
        baseline: nextBaseline,
        draft: nextDraft,
        stored: after,
      });
      return [nextDraft, nextBaseline, conflicts, writesSomething(result)];
    },
  };
}

export function createDraftSlot(clone, source) {
  let draft = $state(clone(source));
  let baseline = $state(clone(source));
  let saving = $state(false);
  // Each conflict `{ key, baseline, draft, stored }` the last compare held back.
  let clash = $state([]);
  // Whether a save wrote the rest while `clash` was held back.
  let partial = $state(false);
  let seeds = 0;
  const dirty = $derived(JSON.stringify(draft) !== JSON.stringify(baseline));

  const settle = (nextDraft, nextBaseline, conflicts, wrote = false) => {
    draft = clone(nextDraft);
    baseline = clone(nextBaseline);
    clash = conflicts;
    partial = conflicts.length > 0 && (wrote || partial);
  };

  /** Move each held key's baseline to its stored value; `useTheirs` moves the draft too. */
  function resolve(useTheirs) {
    if (clash.length === 0) return;
    const nextBaseline = withStored($state.snapshot(baseline), clash);
    const nextDraft = useTheirs ? withStored($state.snapshot(draft), clash) : draft;
    seeds += 1;
    settle(nextDraft, nextBaseline, []);
  }

  return {
    get draft() {
      return draft;
    },
    set draft(next) {
      draft = next;
    },
    get saving() {
      return saving;
    },
    set saving(on) {
      saving = on;
    },
    get dirty() {
      return dirty;
    },
    get clash() {
      return clash;
    },
    get partial() {
      return partial;
    },
    reseed(next) {
      seeds += 1;
      settle(next, next, []);
      partial = false;
    },
    /** A stored value that moved elsewhere: a clean slot takes it, an edited one compares. */
    follow(next) {
      const stored = clone(next);
      if (!dirty) {
        if (!same(stored, baseline)) settle(stored, stored, []);
        partial = false;
        return;
      }
      settle(...rebased($state.snapshot(draft), $state.snapshot(baseline), stored));
    },
    /** The save against `storedNow` (see `staging`); a reseed before it lands makes it moot. */
    stage(storedNow) {
      const seed = seeds;
      const snap = (value) => $state.snapshot(value);
      const staged = staging(clone, snap(draft), snap(baseline), clone(storedNow));
      return {
        ...staged,
        landed(storedAfter) {
          if (seed === seeds) settle(...staged.landing(snap(draft), clone(storedAfter)));
        },
      };
    },
    /** The GM's choice for every held key: the stored value, or their own at the next save. */
    useTheirs: () => resolve(true),
    keepMine: () => resolve(false),
    discard() {
      const nextBaseline = withStored($state.snapshot(baseline), clash);
      settle(nextBaseline, nextBaseline, []);
      partial = false;
    },
  };
}
