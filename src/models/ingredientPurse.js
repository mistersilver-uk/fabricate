/**
 * The purse one resolution charges currency against: the spends committed so far, judged together
 * by the caller's `affordSpendsTogether(spends)`. Without that predicate there is no purse, and the
 * resolver judges each spend on its own.
 */

/** The ledger of committed spends, or null when no predicate is supplied. */
export function createPurse(affordSpendsTogether) {
  if (typeof affordSpendsTogether !== 'function') return null;
  const committed = [];
  return {
    fits: (extra) => extra.length === 0 || affordSpendsTogether([...committed, ...extra]) === true,
    push: (spends) => {
      committed.push(...spends);
    },
    popTo: (mark) => {
      committed.length = mark;
    },
    mark: () => committed.length,
    claimed: () => [...committed],
  };
}

/** Equal signatures commit the same currency, so they leave the purse in the same state. */
function signatureOf(spends) {
  return JSON.stringify(spends.map((spend) => [spend.unit, Number(spend.amount)]));
}

/**
 * One search node's purse nogood. A choice whose subtree failed only on the purse, with no
 * candidate below dropped for lack of items, condemns every later sibling of the same signature:
 * those differ only in item plans, which cannot unlock a cheaper option below.
 */
export function createPurseNogood(purse) {
  const condemned = new Set();
  return {
    skips: (spends) =>
      purse !== null && (condemned.has(signatureOf(spends)) || !purse.fits(spends)),
    condemn: (spends) => condemned.add(signatureOf(spends)),
  };
}

/**
 * Reserve, in author order, the spends of every group with exactly one option, before any other
 * spend is charged. Each reserved row maps to null, or to the claimed spends when it did not fit;
 * a group that does not fit whole reserves nothing.
 */
export function reserveFixedSpends(groups, purse, spendsOf) {
  const reserved = new Map();
  if (!purse) return reserved;
  for (const group of groups) {
    const options = group?.options || [];
    const spends = options.length === 1 ? spendsOf(options[0]) : null;
    if (!spends?.length) continue;
    const mark = purse.mark();
    for (const spend of spends) {
      if (purse.fits([spend])) {
        purse.push([spend]);
        reserved.set(spend.ingredient, null);
        continue;
      }
      // Claimed before the rollback, so the group's own earlier parts are named beside it.
      reserved.set(spend.ingredient, purse.claimed());
      purse.popTo(mark);
      break;
    }
  }
  return reserved;
}

/**
 * Charge one greedy spend: a reserved row's verdict, else a fit against the purse, pushed when it
 * fits. Null when charged, else the spends already claimed.
 */
export function chargeGreedySpend(pass, spend) {
  if (!pass.purse) return null;
  if (pass.reserved.has(spend.ingredient)) return pass.reserved.get(spend.ingredient);
  if (!pass.purse.fits([spend])) return pass.purse.claimed();
  pass.purse.push([spend]);
  return null;
}
