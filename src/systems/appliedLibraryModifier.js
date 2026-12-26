/**
 * The Applied Modifier fact: what the library modifiers a roll used moved it by, benefit-signed,
 * with Tools, the situational bonus and advantage left out. The flat part is the selection's own
 * scalar; a rolled part is read off the evaluated Roll, or off its settled pre-roll.
 */

import { resolvedLibraryContributions } from './checkModifierResolver.js';
import { preRollBenefit } from './checkModifierRouter.js';

/**
 * The evaluated totals of the rolled library terms, in append order, or null when the terms are
 * not exactly where the append put them. Invariant: only top-level terms count, each located by
 * index after the prefix and preceded by its own operator; nothing is found by searching for a
 * label, because an author may type `[Modifiers]` too, and that prefix fails closed.
 * Self-contained, with no imports, so the Foundry probe can install it in the page as it is.
 * `prefixTerms` are `new Roll(prefix, data).terms`; `appendTerms` the plan's library terms.
 */
export function libraryRollTermTotals({ terms, prefixTerms, appendTerms, label = 'Modifiers' }) {
  if (!Array.isArray(terms) || !Array.isArray(prefixTerms) || prefixTerms.length === 0) return null;
  if (prefixTerms.some((term) => term?.flavor === label)) return null;
  const totals = [];
  let index = prefixTerms.length;
  for (const planned of Array.isArray(appendTerms) ? appendTerms : []) {
    const scalar = planned?.form === 'scalar';
    const operator = terms[index];
    const term = terms[index + 1];
    const sign = scalar && planned.value < 0 ? '-' : '+';
    if (operator?.operator !== sign || term?.flavor !== label) return null;
    const total = Number(term.total);
    if (!Number.isFinite(total)) return null;
    if (scalar && total !== Math.abs(planned.value)) return null;
    if (!scalar) totals.push(total);
    index += 2;
  }
  return totals;
}

/** The library terms a sum/over plan appends, in append order. */
export function appendedLibraryTerms(placement) {
  const terms = Array.isArray(placement?.appendTerms) ? placement.appendTerms : [];
  return terms.filter((term) => term?.source === 'library');
}

/**
 * The Applied Modifier of an evaluated `roll`, its library terms appended to `prefix` (the
 * authored formula, Tools included). The prefix's own terms come from parsing it alone, as the
 * keep transform counts them; a prefix that does not parse leaves the fact absent.
 */
export function rollAppliedModifier({ roll, prefix, rollData, selected, placement, evaluation }) {
  let rollTermTotals = null;
  if (evaluation?.product === 'sum' && evaluation.direction === 'over') {
    try {
      const prefixTerms = new globalThis.Roll(prefix, rollData).terms;
      const appendTerms = appendedLibraryTerms(placement);
      rollTermTotals = libraryRollTermTotals({ terms: roll?.terms, prefixTerms, appendTerms });
    } catch {
      rollTermTotals = null;
    }
  }
  return appliedLibraryModifier({ selected, placement, rollTermTotals, evaluation });
}

/**
 * The benefit-signed Applied Modifier of one summed roll, or null when a part of it cannot
 * be established. `selected` is the selection the roll used, after any pick; `rollTermTotals` the
 * located totals (sum/over only). A count check has no Applied Modifier.
 */
export function appliedLibraryModifier({ selected, placement, rollTermTotals, evaluation }) {
  if (evaluation?.product !== 'sum') return null;
  const [flat] = resolvedLibraryContributions(Array.isArray(selected) ? selected : []);
  let rolled = 0;
  if (evaluation.direction === 'over') {
    if (!Array.isArray(rollTermTotals)) return null;
    rolled = rollTermTotals.reduce((sum, total) => sum + total, 0);
  } else {
    for (const entry of placement?.preRolls ?? []) {
      if (entry?.source !== 'library') continue;
      const benefit = preRollBenefit(entry);
      if (!Number.isFinite(benefit)) return null;
      rolled += benefit;
    }
  }
  return flat.value + rolled;
}
